import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { can } from "../lib/permissions";
import { requireRoles } from "../middlewares/auth";
import { dateString, optionalId } from "../schemas/common";
import { AppError } from "../utils/AppError";
import { parseId } from "../utils/params";

export const projectsRouter = Router();

const projectSchema = z
  .object({
    nomeDoProjeto: z.string().trim().min(1, "Informe o nome do projeto"),
    numTed: z.string().trim().min(1, "Informe o número do TED"),
    dtInicial: dateString,
    dtFinal: dateString,
    contaCorrente: z.string().trim().min(1, "Informe a conta corrente"),
    saldo: z.coerce.number().min(0, "Saldo não pode ser negativo").default(0),
    courseId: optionalId,
  })
  .refine((p) => p.dtFinal >= p.dtInicial, {
    message: "A data final deve ser posterior à inicial",
    path: ["dtFinal"],
  });

// Projetos (TED, conta, saldo): cadastro do Admin e do Financeiro
const manageGuard = requireRoles(["ADMIN", "FINANCEIRO"]);

// Lista de projetos (usada também para escolher o projeto na solicitação).
// O saldo só vai para quem pode vê-lo; agentes nunca recebem.
projectsRouter.get("/projetos", async (req, res) => {
  const items = await prisma.project.findMany({
    include: { course: true },
    orderBy: { nomeDoProjeto: "asc" },
  });
  res.json(items.map(({ saldo, ...p }) => (can.viewProjectBalance(req.user!, p) ? { ...p, saldo } : p)));
});

projectsRouter.post("/projetos", manageGuard, async (req, res) => {
  const data = projectSchema.parse(req.body);
  const item = await prisma.project.create({
    data,
  });
  res.status(201).json(item);
});

projectsRouter.put("/projetos/:id", manageGuard, async (req, res) => {
  const id = parseId(req.params.id);
  const data = projectSchema.parse(req.body);

  const item = await prisma.project.update({
    where: { id },
    data,
  });
  res.json(item);
});

// Extrato: descontos feitos no Ok da FADEX aos relatórios de viagem
projectsRouter.get("/projetos/:id/movimentacoes", async (req, res) => {
  const project = await prisma.project.findUnique({ where: { id: parseId(req.params.id) } });
  if (!project) throw new AppError("Projeto não encontrado", 404);
  if (!can.viewProjectBalance(req.user!, project)) {
    throw new AppError("O extrato não está disponível no seu perfil ativo.", 403);
  }
  const items = await prisma.projectMovement.findMany({
    where: { projectId: project.id },
    include: { user: { select: { id: true, firstName: true, lastName: true, nomeSocial: true } } },
    orderBy: [{ data: "desc" }, { id: "desc" }],
  });
  res.json(items);
});

projectsRouter.delete("/projetos/:id", manageGuard, async (req, res) => {
  const id = parseId(req.params.id);
  if (await prisma.solicitationDetail.count({ where: { projectId: id } })) {
    throw new AppError("Projeto possui viagens vinculadas e não pode ser excluído.", 409);
  }
  await prisma.project.delete({ where: { id } });
  res.json({ success: true });
});
