import type { Role } from "@prisma/client";
import { NextFunction, Request, Response } from "express";
import { resolveSession } from "../services/authService";
import { AppError } from "../utils/AppError";

// Fonte única dos perfis: o enum do schema Prisma
export type { Role };

export interface AuthUser {
  id: number;
  /** Perfil ativo nesta requisição — o único considerado nas permissões */
  role: Role;
  /** Perfis que o usuário pode ativar (todo usuário é AGENTE) */
  roles: Role[];
  /** Curso do usuário como agente */
  courseId: number | null;
  /** Curso que coordena (perfil COORDENACAO) */
  coordCourseId: number | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// Express 5 encaminha erros de middlewares assíncronos ao errorHandler.
// O perfil ativo vem no cabeçalho X-Perfil e só vale se o usuário o possuir.
export const authenticate = async (req: Request, _res: Response, next: NextFunction) => {
  const [scheme, token] = req.headers.authorization?.split(" ") ?? [];
  if (scheme !== "Bearer" || !token) throw new AppError("Não autorizado", 401);
  req.user = await resolveSession(token, req.header("x-perfil"));
  next();
};

/** O perfil ativo é um dos informados? */
export const hasAnyRole = (user: AuthUser | undefined, roles: Role[]) =>
  !!user && roles.includes(user.role);

export const requireRoles =
  (roles: Role[]) => (req: Request, _res: Response, next: NextFunction) => {
    if (hasAnyRole(req.user, roles)) return next();
    throw new AppError("Esta função não está disponível no seu perfil ativo.", 403);
  };
