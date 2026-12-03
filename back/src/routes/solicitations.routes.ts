import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { solicitationScope } from "../lib/permissions";
import { createSolicitationSchema, SolicitationService, solicitationInclude } from "../services/solicitationService";
import { tipoErroIdsSchema } from "../services/errorTypes";
import { AppError } from "../utils/AppError";
import { parseId } from "../utils/params";

export const solicitationsRouter = Router();

// Visões e ações por perfil ativo: ver lib/permissions.ts

solicitationsRouter.get("/solicitacoes", async (req, res) => {
  const items = await prisma.solicitation.findMany({
    where: solicitationScope(req.user!),
    include: solicitationInclude(req.user!),
    orderBy: { createdAt: "desc" },
  });
  res.json(items);
});

solicitationsRouter.get("/solicitacoes/:id", async (req, res) => {
  const item = await prisma.solicitation.findFirst({
    where: { AND: [{ id: parseId(req.params.id) }, solicitationScope(req.user!)] },
    include: solicitationInclude(req.user!),
  });
  if (!item) throw new AppError("Solicitação não encontrada.", 404);
  res.json(item);
});

solicitationsRouter.post("/solicitacoes", async (req, res) => {
  const input = createSolicitationSchema.parse(req.body);
  res.status(201).json(await SolicitationService.create(input, req.user!));
});

// Alterar (antes de qualquer análise) ou corrigir uma devolvida
solicitationsRouter.put("/solicitacoes/:id", async (req, res) => {
  const input = createSolicitationSchema.parse(req.body);
  res.json(await SolicitationService.update(parseId(req.params.id), input, req.user!));
});

// Devolução: classificar (tipos de erro) e descrever o erro são obrigatórios
const decisionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("APPROVE"), reason: z.string().trim().max(2000).nullish() }),
  z.object({
    action: z.literal("REJECT"),
    reason: z.string().trim().min(5, "Descreva o erro encontrado").max(2000),
    tipoErroIds: tipoErroIdsSchema,
  }),
]);

// Aval da Direção / do Financeiro: a etapa e o perfil ativo definem o efeito
solicitationsRouter.patch("/solicitacoes/:id/status", async (req, res) => {
  const body = decisionSchema.parse(req.body);
  const errors = body.action === "REJECT" ? body.tipoErroIds : [];
  res.json(await SolicitationService.decide(parseId(req.params.id), req.user!, body.action, body.reason, errors));
});

// Exclusão lógica (antes da viagem), com motivo
solicitationsRouter.delete("/solicitacoes/:id", async (req, res) => {
  const { motivo } = z
    .object({ motivo: z.string().trim().min(5, "Informe o motivo da exclusão").max(2000) })
    .parse(req.body ?? {});
  res.json(await SolicitationService.remove(parseId(req.params.id), req.user!, motivo));
});
