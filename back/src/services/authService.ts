import { User } from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { prisma } from "../lib/prisma";
import type { AuthUser, Role } from "../middlewares/auth";
import { AppError } from "../utils/AppError";

type OneTimeTokenType = "invite" | "reset";

export const BCRYPT_ROUNDS = 12;
export const hashPassword = (plain: string) => bcrypt.hash(plain, BCRYPT_ROUNDS);

// Payload mínimo da sessão: perfis e curso são sempre relidos do banco
interface SessionClaims {
  id: number;
  sv: number;
}

type SessionSource = Pick<
  User,
  "id" | "roles" | "courseId" | "sessionVersion" | "nomeSocial" | "firstName" | "lastName" | "username" | "email"
> & { solicitantProfile?: { courseId: number } | null };

const ALL_ROLES: Role[] = ["AGENTE", "COORDENACAO", "DIRECAO", "FINANCEIRO", "FADEX", "ADMIN"];

// Perfis disponíveis: todo usuário é AGENTE; o vínculo de coordenação habilita COORDENACAO
export const availableRoles = (user: SessionSource): Role[] => {
  const set = new Set<Role>(["AGENTE", ...(user.roles as Role[])]);
  if (user.solicitantProfile) set.add("COORDENACAO");
  return ALL_ROLES.filter((r) => set.has(r));
};

export const toAuthUser = (user: SessionSource, requested?: string | null): AuthUser => {
  const roles = availableRoles(user);
  const role = roles.find((r) => r === requested) ?? "AGENTE";
  return {
    id: user.id,
    role,
    roles,
    courseId: user.courseId ?? null,
    // Coordenação é ligada a um único curso (vínculo de coordenação; senão, o curso do usuário)
    coordCourseId: roles.includes("COORDENACAO")
      ? (user.solicitantProfile?.courseId ?? user.courseId ?? null)
      : null,
  };
};

export const displayName = (u: Pick<User, "nomeSocial" | "firstName" | "lastName" | "username">) =>
  u.nomeSocial || `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || u.username;

export const buildSession = (user: SessionSource) => {
  const auth = toAuthUser(user);
  const claims: SessionClaims = { id: user.id, sv: user.sessionVersion };
  const token = jwt.sign(claims, env.JWT_SECRET, { expiresIn: "8h" });

  return {
    token,
    user: { ...auth, name: displayName(user), username: user.username, email: user.email },
  };
};

// Valida o token e confere no banco: usuário ativo e sessão não revogada
export const resolveSession = async (token: string, requestedRole?: string | null): Promise<AuthUser> => {
  let claims: SessionClaims & { type?: string };
  try {
    claims = jwt.verify(token, env.JWT_SECRET) as typeof claims;
  } catch {
    throw new AppError("Sessão inválida ou expirada", 401);
  }
  // Tokens de convite/reset de senha não servem como sessão
  if (claims.type || typeof claims.id !== "number") {
    throw new AppError("Sessão inválida ou expirada", 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: claims.id },
    include: { solicitantProfile: { select: { courseId: true } } },
  });
  if (!user || user.status !== "ATIVO" || user.sessionVersion !== claims.sv) {
    throw new AppError("Sessão encerrada. Faça login novamente.", 401);
  }
  if (requestedRole && !availableRoles(user).includes(requestedRole as Role)) {
    throw new AppError("Você não possui este perfil.", 403);
  }
  return toAuthUser(user, requestedRole);
};

// Tokens de convite/reset são assinados com o hash atual da senha:
// assim que a senha muda, o link deixa de valer (uso único).
const oneTimeSecret = (user: Pick<User, "passwordHash">) => env.JWT_SECRET + user.passwordHash;

export const signOneTimeToken = (
  user: Pick<User, "id" | "passwordHash">,
  type: OneTimeTokenType,
  expiresIn: "1h" | "48h",
) => jwt.sign({ id: user.id, type }, oneTimeSecret(user), { expiresIn });

export const verifyOneTimeToken = async (token: string, type: OneTimeTokenType) => {
  const invalid = new AppError("Link inválido ou expirado.", 401);

  const decoded = jwt.decode(token) as { id?: number; type?: string } | null;
  if (!decoded?.id || decoded.type !== type) throw invalid;

  const user = await prisma.user.findUnique({ where: { id: decoded.id } });
  if (!user || user.status === "BLOQUEADO") throw invalid;

  try {
    jwt.verify(token, oneTimeSecret(user));
  } catch {
    throw invalid;
  }
  return user;
};

export const uniqueUsername = async (base: string) => {
  const clean = base.toLowerCase().replace(/[^a-z0-9._-]/g, "") || "usuario";
  let candidate = clean;
  for (let i = 1; await prisma.user.findUnique({ where: { username: candidate } }); i++) {
    candidate = `${clean}${i}`;
  }
  return candidate;
};
