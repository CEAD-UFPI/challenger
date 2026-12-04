import { User } from "@prisma/client";
import crypto from "crypto";
import { Request, Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { can, eligibleAgentsWhere, userScope } from "../lib/permissions";
import { userDetailSelect, userSummarySelect } from "../lib/selects";
import { AuthUser, requireRoles, Role } from "../middlewares/auth";
import { onlyDigits, optionalId, optionalString } from "../schemas/common";
import { hashPassword, signOneTimeToken, uniqueUsername } from "../services/authService";
import {
  sendAccessReleasedEmail,
  sendConfirmationEmail,
  sendSignupRefusedEmail,
} from "../services/emailService";
import { AppError } from "../utils/AppError";
import { parseId } from "../utils/params";

export const usersRouter = Router();

const ROLES = ["ADMIN", "FINANCEIRO", "COORDENACAO", "DIRECAO", "FADEX", "AGENTE"] as const;

const userSchema = z.object({
  firstName: z.string().trim().min(1, "Informe o nome").max(80),
  lastName: optionalString,
  nomeSocial: optionalString,
  email: z.string().trim().toLowerCase().email("E-mail inválido").max(254),
  cpf: z
    .string()
    .transform(onlyDigits)
    .refine((v) => v.length === 11, "CPF deve ter 11 dígitos"),
  roles: z.array(z.enum(ROLES)).optional(),
  courseId: optionalId,
  cargoId: optionalId,
  bankId: optionalId,
  agencia: optionalString,
  conta: optionalString,
});

// --- Quem gerencia quem -------------------------------------------------------
// ADMIN (controle total): qualquer usuário, perfis de acesso, bloqueio e exclusão.
// FINANCEIRO: cadastra agentes e altera seus dados (não altera administradores,
// perfis de acesso, bloqueio nem e-mail de conta já ativada).
// Ninguém altera a si mesmo por aqui (use "Meu perfil").

export const canManageUser = (user: AuthUser, target: Pick<User, "id" | "roles">) => {
  if (target.id === user.id || !can.manageUsers(user)) return false;
  return can.manageAccess(user) || !target.roles.includes("ADMIN");
};

const loadManageable = async (req: Request, id: number) => {
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw new AppError("Usuário não encontrado", 404);
  if (target.id === req.user!.id) {
    throw new AppError('Use a tela "Meu perfil" para alterar os seus próprios dados.', 403);
  }
  if (!canManageUser(req.user!, target)) {
    throw new AppError("Você não tem permissão para gerenciar este usuário.", 403);
  }
  return target;
};

// Todo usuário é AGENTE; os demais perfis só o Admin concede
const resolveRoles = (user: AuthUser, roles: Role[] | undefined): Role[] | undefined => {
  if (roles === undefined) return undefined;
  if (!can.manageAccess(user)) {
    throw new AppError("Apenas o administrador define os perfis de acesso.", 403);
  }
  return [...new Set<Role>(["AGENTE", ...roles])];
};

const sendInvite = async (user: User) => {
  const token = signOneTimeToken(user, "invite", "48h");
  // O cadastro não se perde se o e-mail falhar; o link fica no log do servidor
  return sendConfirmationEmail(user.email, user.nomeSocial || user.firstName || "Agente", token).catch(
    () => false,
  );
};

// --- Consulta de agentes --------------------------------------------------------
// Admin, Financeiro e Direção: todos. Coordenação: agentes do seu curso. Demais: nenhum.
usersRouter.get("/users", async (req, res) => {
  const user = req.user!;
  const where = userScope(user);
  if (!where) return res.json([]);

  const users = await prisma.user.findMany({
    where,
    select: userDetailSelect,
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
  });
  res.json(
    users.map((u) => ({
      ...u,
      canManage: canManageUser(user, u),
      canApprove: u.status === "AGUARDANDO_LIBERACAO" && can.approveSignup(user, u),
    })),
  );
});

// Agentes que a Coordenação pode incluir numa solicitação do seu curso:
// do próprio curso ou com cargo liberado para qualquer curso
usersRouter.get("/agentes-elegiveis", requireRoles(["COORDENACAO", "ADMIN"]), async (req, res) => {
  const user = req.user!;
  const courseId =
    user.role === "ADMIN" ? Number(req.query.courseId) || null : user.coordCourseId;
  if (!courseId) return res.json([]);

  const agents = await prisma.user.findMany({
    where: eligibleAgentsWhere(courseId),
    select: userSummarySelect,
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
  });
  res.json(agents);
});

const manageGuard = requireRoles(["ADMIN", "FINANCEIRO"]);
const accessGuard = requireRoles(["ADMIN"]);

// Cria o usuário com senha aleatória e envia convite para ele definir a própria senha
usersRouter.post("/users", manageGuard, async (req, res) => {
  const data = userSchema.parse(req.body);
  const roles = resolveRoles(req.user!, data.roles) ?? ["AGENTE"];

  const created = await prisma.user.create({
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      nomeSocial: data.nomeSocial,
      email: data.email,
      cpf: data.cpf,
      username: await uniqueUsername(data.email.split("@")[0]),
      passwordHash: await hashPassword(crypto.randomBytes(24).toString("hex")),
      roles,
      courseId: data.courseId,
      cargoId: data.cargoId,
      bankId: data.bankId,
      agencia: data.agencia,
      conta: data.conta,
      status: "PENDENTE",
    },
  });

  const sent = await sendInvite(created);
  const user = await prisma.user.findUnique({ where: { id: created.id }, select: userDetailSelect });
  res.status(201).json({
    message: sent
      ? "Usuário criado e convite enviado por e-mail!"
      : 'Usuário criado, mas o convite não pôde ser enviado. Use "Reenviar convite" mais tarde.',
    inviteSent: sent,
    user,
  });
});

usersRouter.put("/users/:id", manageGuard, async (req, res) => {
  const id = parseId(req.params.id);
  const target = await loadManageable(req, id);
  const data = userSchema.partial().parse(req.body);

  const emailChanged = data.email !== undefined && data.email !== target.email.toLowerCase();
  // Trocar o e-mail de uma conta ativa permitiria tomá-la via "esqueci minha senha"
  if (emailChanged && target.status !== "PENDENTE" && !can.manageAccess(req.user!)) {
    throw new AppError("O e-mail de uma conta já ativada só pode ser alterado pelo administrador.", 403);
  }
  const roles = resolveRoles(req.user!, data.roles);

  const updated = await prisma.user.update({
    where: { id },
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      nomeSocial: data.nomeSocial,
      email: data.email,
      cpf: data.cpf,
      roles,
      courseId: data.courseId,
      cargoId: data.cargoId,
      bankId: data.bankId,
      agencia: data.agencia,
      conta: data.conta,
      // E-mail ou perfis alterados: encerra as sessões abertas do usuário
      ...((emailChanged || roles) && { sessionVersion: { increment: 1 } }),
    },
  });

  // Convite pendente segue para o novo endereço
  if (emailChanged && updated.status === "PENDENTE") await sendInvite(updated);

  const user = await prisma.user.findUnique({ where: { id }, select: userDetailSelect });
  res.json({ message: "Usuário atualizado com sucesso.", user });
});

// Bloqueia ou reativa o acesso (Admin). Bloquear encerra as sessões na hora.
usersRouter.patch("/users/:id/status", accessGuard, async (req, res) => {
  const id = parseId(req.params.id);
  const target = await loadManageable(req, id);
  const { status } = z.object({ status: z.enum(["ATIVO", "BLOQUEADO"]) }).parse(req.body);

  if (status === "ATIVO" && target.status === "PENDENTE") {
    throw new AppError("Este usuário ainda não aceitou o convite. Reenvie o convite.", 409);
  }
  if (target.status === "AGUARDANDO_LIBERACAO") {
    throw new AppError('Cadastro aguardando liberação: use "Liberar" ou "Recusar".', 409);
  }

  const user = await prisma.user.update({
    where: { id },
    data: { status, sessionVersion: { increment: 1 } },
    select: userDetailSelect,
  });
  res.json({ message: status === "BLOQUEADO" ? "Acesso bloqueado." : "Acesso reativado.", user });
});

usersRouter.post("/users/:id/convite", manageGuard, async (req, res) => {
  const target = await loadManageable(req, parseId(req.params.id));
  if (target.status !== "PENDENTE") throw new AppError("Este usuário não tem convite pendente.", 409);
  const sent = await sendInvite(target);
  if (!sent) throw new AppError("Não foi possível enviar o e-mail. Verifique o SMTP.", 502);
  res.json({ message: "Convite reenviado." });
});

// --- Chancela do autocadastro ------------------------------------------------
// LIBERAR ativa a conta e registra quem liberou; RECUSAR exclui o cadastro pendente
// (ainda sem viagens), o que permite à pessoa refazê-lo com os dados corretos.
const signupDecisionSchema = z.discriminatedUnion("decisao", [
  z.object({ decisao: z.literal("LIBERAR") }),
  z.object({ decisao: z.literal("RECUSAR"), motivo: z.string().trim().max(500).optional() }),
]);

usersRouter.patch(
  "/users/:id/liberacao",
  requireRoles(["ADMIN", "FINANCEIRO", "DIRECAO", "COORDENACAO"]),
  async (req, res) => {
    const user = req.user!;
    const id = parseId(req.params.id);
    const body = signupDecisionSchema.parse(req.body);

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) throw new AppError("Usuário não encontrado", 404);
    if (target.status !== "AGUARDANDO_LIBERACAO") {
      throw new AppError("Este cadastro não está aguardando liberação.", 409);
    }
    if (!can.approveSignup(user, target)) {
      throw new AppError(
        user.role === "COORDENACAO"
          ? "A coordenação só libera cadastros do seu curso."
          : "Você não pode liberar este cadastro.",
        403,
      );
    }
    const name = target.nomeSocial || target.firstName || "Agente";

    if (body.decisao === "LIBERAR") {
      // Condicional no status: duas liberações simultâneas não se sobrepõem
      const { count } = await prisma.user.updateMany({
        where: { id, status: "AGUARDANDO_LIBERACAO" },
        data: { status: "ATIVO", liberadoPorId: user.id, liberadoEm: new Date() },
      });
      if (!count) throw new AppError("Este cadastro já foi analisado.", 409);
      await sendAccessReleasedEmail(target.email, name).catch(() => false);
      const updated = await prisma.user.findUnique({ where: { id }, select: userDetailSelect });
      return res.json({ message: "Acesso liberado.", user: updated });
    }

    const { count } = await prisma.user.deleteMany({ where: { id, status: "AGUARDANDO_LIBERACAO" } });
    if (!count) throw new AppError("Este cadastro já foi analisado.", 409);
    await sendSignupRefusedEmail(target.email, name, body.motivo).catch(() => false);
    res.json({ message: "Cadastro recusado e removido." });
  },
);

usersRouter.delete("/users/:id", accessGuard, async (req, res) => {
  const id = parseId(req.params.id);
  await loadManageable(req, id);

  const [asRequester, asAgent] = await Promise.all([
    prisma.solicitation.count({ where: { requesterId: id } }),
    prisma.solicitationDetail.count({ where: { agentId: id } }),
  ]);
  if (asRequester + asAgent > 0) {
    throw new AppError(
      "Usuário possui viagens registradas e não pode ser excluído. Bloqueie o acesso em vez disso.",
      409,
    );
  }

  await prisma.$transaction([
    prisma.solicitant.deleteMany({ where: { userId: id } }),
    prisma.user.delete({ where: { id } }),
  ]);
  res.json({ success: true });
});
