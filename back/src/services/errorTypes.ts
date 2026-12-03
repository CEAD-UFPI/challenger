import { ErroAplicaA, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requiredId } from "../schemas/common";
import { AppError } from "../utils/AppError";

// Toda devolução precisa ser classificada (um ou mais tipos) e descrita
export const tipoErroIdsSchema = z
  .array(requiredId)
  .min(1, "Selecione ao menos um tipo de erro")
  .max(10)
  .transform((ids) => [...new Set(ids)]);

// Confere se os tipos existem, estão ativos e valem para este documento
export const assertErrorTypes = async (ids: number[], alvo: Exclude<ErroAplicaA, "AMBOS">) => {
  const found = await prisma.tipoErro.findMany({
    where: { id: { in: ids }, ativo: true, aplicaA: { in: [alvo, "AMBOS"] } },
    select: { id: true },
  });
  if (found.length !== ids.length) {
    throw new AppError("Um ou mais tipos de erro são inválidos para esta devolução.", 422);
  }
  return ids;
};

export const errorsInclude = {
  include: { tipoErro: { select: { id: true, nome: true, orientacao: true } } },
} satisfies Prisma.ErroSolicitacaoDefaultArgs;
