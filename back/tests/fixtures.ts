import { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";

type Opts = {
  courseId?: number | null;
  status?: "ATIVO" | "PENDENTE" | "AGUARDANDO_LIBERACAO" | "BLOQUEADO";
  cargo?: "TUTOR" | "PROFESSOR";
  /** Curso que coordena (habilita o perfil COORDENACAO) */
  coordena?: number;
};

// Cria (ou reaproveita) um usuário ativo; senha "123456"
export const ensureUser = async (email: string, roles: Role[], cpf: string, opts: Opts = {}) => {
  const passwordHash = await bcrypt.hash("123456", 4);
  const status = opts.status ?? "ATIVO";
  const courseId = opts.courseId ?? null;
  const cargoId = opts.cargo
    ? (await prisma.cargo.findUniqueOrThrow({ where: { nome: opts.cargo } })).id
    : null;
  const user = await prisma.user.upsert({
    where: { email },
    update: { passwordHash, status, roles, courseId, cargoId },
    create: {
      email,
      username: email.split("@")[0],
      firstName: email.split("@")[0],
      passwordHash,
      roles,
      cpf,
      status,
      courseId,
      cargoId,
    },
  });
  if (opts.coordena) {
    await prisma.solicitant.upsert({
      where: { userId: user.id },
      update: { courseId: opts.coordena },
      create: { userId: user.id, courseId: opts.coordena },
    });
  }
  return user;
};

// Curso do professor de demonstração (HISTÓRIA)
export const historiaId = async () =>
  (await prisma.course.findUniqueOrThrow({ where: { nome: "HISTÓRIA" } })).id;

export const computacaoId = async () =>
  (await prisma.course.findUniqueOrThrow({ where: { nome: "COMPUTAÇÃO" } })).id;
