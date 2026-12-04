import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { userDetailSelect } from "../lib/selects";
import { authenticate } from "../middlewares/auth";
import { authRateLimit, emailRateLimit } from "../middlewares/rateLimit";
import { onlyDigits, optionalId, optionalString, password } from "../schemas/common";
import { sendResetPasswordEmail } from "../services/emailService";
import {
  buildSession,
  displayName,
  hashPassword,
  signOneTimeToken,
  uniqueUsername,
  verifyOneTimeToken,
} from "../services/authService";
import { AppError } from "../utils/AppError";

export const authRouter = Router();

// Hash fictício: a resposta leva o mesmo tempo exista ou não o e-mail (evita enumeração)
const DUMMY_HASH = bcrypt.hashSync("senha-inexistente", 12);

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1).max(254),
  password: z.string().min(1).max(200),
});

authRouter.post("/login", authRateLimit, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    include: { solicitantProfile: { select: { courseId: true } } },
  });

  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) throw new AppError("E-mail ou senha incorretos.", 401);

  if (user.status === "PENDENTE") {
    throw new AppError(
      "Sua conta ainda não foi ativada. Use o link do convite enviado por e-mail.",
      403,
    );
  }
  if (user.status === "AGUARDANDO_LIBERACAO") {
    throw new AppError(
      "Seu cadastro aguarda liberação pela coordenação do seu curso ou pela gestão do CEAD.",
      403,
    );
  }
  if (user.status === "BLOQUEADO") {
    throw new AppError("Sua conta está bloqueada. Procure a administração do sistema.", 403);
  }

  res.json(buildSession(user));
});

// --- Autocadastro --------------------------------------------------------------
// Qualquer pessoa se cadastra; entra SEMPRE só como AGENTE e aguarda a chancela
// (Admin, Financeiro, Direção ou a Coordenação do curso escolhido).

// Listas do formulário público: só id e nome
authRouter.get("/auth/cadastro/opcoes", async (_req, res) => {
  const [cursos, cargos] = await Promise.all([
    prisma.course.findMany({ select: { id: true, nome: true }, orderBy: { nome: "asc" } }),
    prisma.cargo.findMany({ select: { id: true, nome: true }, orderBy: { nome: "asc" } }),
  ]);
  res.json({ cursos, cargos });
});

// Campos aceitos (qualquer outro, como roles ou status, é descartado pelo zod)
const signupSchema = z.object({
  firstName: z.string().trim().min(1, "Informe o nome").max(80),
  lastName: z.string().trim().min(1, "Informe o sobrenome").max(120),
  nomeSocial: optionalString,
  email: z.string().trim().toLowerCase().email("E-mail inválido").max(254),
  cpf: z
    .string()
    .transform(onlyDigits)
    .refine((v) => v.length === 11, "CPF deve ter 11 dígitos"),
  courseId: optionalId,
  cargoId: optionalId,
  password,
});

authRouter.post("/auth/cadastro", emailRateLimit, async (req, res) => {
  const data = signupSchema.parse(req.body);

  const [course, cargo] = await Promise.all([
    data.courseId ? prisma.course.findUnique({ where: { id: data.courseId } }) : null,
    data.cargoId ? prisma.cargo.findUnique({ where: { id: data.cargoId } }) : null,
  ]);
  if (data.courseId && !course) throw new AppError("Curso inválido.", 400);
  if (data.cargoId && !cargo) throw new AppError("Cargo inválido.", 400);

  // E-mail ou CPF repetido cai no P2002 (409) do errorHandler
  await prisma.user.create({
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      nomeSocial: data.nomeSocial,
      email: data.email,
      cpf: data.cpf,
      username: await uniqueUsername(data.email.split("@")[0]),
      passwordHash: await hashPassword(data.password),
      roles: ["AGENTE"],
      status: "AGUARDANDO_LIBERACAO",
      courseId: data.courseId,
      cargoId: data.cargoId,
    },
  });

  res.status(201).json({
    message: course
      ? `Cadastro enviado! A coordenação de ${course.nome} ou a gestão do CEAD vai analisar e liberar o seu acesso.`
      : "Cadastro enviado! A gestão do CEAD vai analisar e liberar o seu acesso.",
  });
});

// Dados do usuário logado (também usado para restaurar a sessão no frontend)
authRouter.get("/me", authenticate, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: { ...userDetailSelect, solicitantProfile: { select: { courseId: true } } },
  });
  if (!user) throw new AppError("Usuário não encontrado", 404);

  res.json({ ...user, ...req.user!, name: displayName(user) });
});

const optionalText = (max = 120) => z.string().trim().max(max).nullish();

const updateMeSchema = z.object({
  telefone: optionalText(20),
  celular: optionalText(20),
  cep: optionalText(9),
  endereco: optionalText(),
  numero: optionalText(10),
  bairro: optionalText(),
  cidade: optionalText(),
  estado: z
    .enum([
      "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
      "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
    ])
    .or(z.literal(""))
    .nullish(),
  bancoId: z.union([z.coerce.number().int(), z.literal(""), z.null()]).optional(),
  bankId: z.union([z.coerce.number().int(), z.literal(""), z.null()]).optional(),
  agencia: optionalText(20),
  conta: optionalText(20),
});

// O usuário só altera contato, endereço e dados bancários.
// Demais campos enviados (id, roles, cpf, e-mail...) são ignorados.
authRouter.put("/me", authenticate, async (req, res) => {
  const body = updateMeSchema.parse(req.body);
  const rawBank = body.bancoId !== undefined ? body.bancoId : body.bankId;
  const empty = (v: string | null | undefined) => (v === undefined ? undefined : v || null);

  const user = await prisma.user.update({
    where: { id: req.user!.id },
    data: {
      telefone: empty(body.telefone),
      celular: empty(body.celular),
      cep: empty(body.cep),
      endereco: empty(body.endereco),
      numero: empty(body.numero),
      bairro: empty(body.bairro),
      cidade: empty(body.cidade),
      estado: body.estado === undefined ? undefined : body.estado || null,
      bankId: rawBank === undefined ? undefined : rawBank || null,
      agencia: empty(body.agencia),
      conta: empty(body.conta),
    },
    select: userDetailSelect,
  });

  res.json({ message: "Perfil atualizado com sucesso!", user });
});

const changePasswordSchema = z
  .object({
    senhaAtual: z.string().min(1, "Informe a senha atual"),
    novaSenha: password,
  })
  .refine((d) => d.senhaAtual !== d.novaSenha, {
    message: "A nova senha deve ser diferente da atual",
    path: ["novaSenha"],
  });

// Troca de senha: encerra as outras sessões e devolve um token novo para esta
authRouter.put("/me/senha", authenticate, authRateLimit, async (req, res) => {
  const { senhaAtual, novaSenha } = changePasswordSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user || !(await bcrypt.compare(senhaAtual, user.passwordHash))) {
    throw new AppError("Senha atual incorreta.", 400);
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(novaSenha), sessionVersion: { increment: 1 } },
    include: { solicitantProfile: { select: { courseId: true } } },
  });
  const { token } = buildSession(updated);
  res.json({ message: "Senha alterada com sucesso!", token });
});

authRouter.post("/auth/forgot-password", emailRateLimit, async (req, res) => {
  const { email } = z
    .object({ email: z.string().trim().toLowerCase().email("E-mail inválido") })
    .parse(req.body);

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
  });

  // Resposta idêntica exista ou não o e-mail (evita enumeração de usuários)
  if (user && user.status !== "BLOQUEADO") {
    const token = signOneTimeToken(user, "reset", "1h");
    await sendResetPasswordEmail(user.email, user.nomeSocial || user.firstName || "Usuário", token);
  }

  res.json({
    message: "Se o e-mail estiver cadastrado, você receberá um link de recuperação.",
  });
});

const tokenPasswordSchema = z.object({
  token: z.string().min(1, "Token ausente"),
  password,
});

authRouter.post("/auth/reset-password", emailRateLimit, async (req, res) => {
  const { token, password } = tokenPasswordSchema.parse(req.body);
  const user = await verifyOneTimeToken(token, "reset");

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(password),
      sessionVersion: { increment: 1 },
      // Quem ainda não concluiu o convite é ativado (a posse do e-mail foi comprovada)
      ...(user.status === "PENDENTE" && { status: "ATIVO" }),
    },
  });

  res.json({ message: "Senha alterada com sucesso!" });
});

// Agente define a senha pelo link do convite e ativa a conta
authRouter.post("/users/completar-cadastro", emailRateLimit, async (req, res) => {
  const { token, password } = tokenPasswordSchema.parse(req.body);
  const user = await verifyOneTimeToken(token, "invite");

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(password),
      sessionVersion: { increment: 1 },
      status: "ATIVO",
    },
  });

  res.json({ message: "Senha criada! Você já pode fazer login." });
});
