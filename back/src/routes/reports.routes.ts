import { Prisma } from "@prisma/client";
import { Router } from "express";
import fs from "fs";
import path from "path";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { AGENT_SUBMIT, AUTHORIZED_STATUSES, reportScope, reportTransition } from "../lib/permissions";
import { userSummarySelect } from "../lib/selects";
import { AuthUser, requireRoles } from "../middlewares/auth";
import { assertFileSignature, receiptUpload, removeUpload, uploadPath } from "../services/uploadService";
import { assertErrorTypes, errorsInclude, tipoErroIdsSchema } from "../services/errorTypes";
import { AppError } from "../utils/AppError";
import { parseId } from "../utils/params";

export const reportsRouter = Router();

const historyUser = { select: { id: true, firstName: true, lastName: true, nomeSocial: true } };

const reportInclude = {
  detail: {
    include: {
      agent: { select: userSummarySelect },
      project: { select: { id: true, nomeDoProjeto: true, numTed: true } },
      solicitation: {
        select: {
          id: true,
          status: true,
          requesterId: true,
          courseId: true,
          course: { select: { id: true, nome: true } },
          motivoSolicitacao: true,
          origem: true,
          destino: true,
          dataIda: true,
          dataVolta: true,
        },
      },
    },
  },
  history: {
    include: { user: historyUser, erros: errorsInclude },
    orderBy: [{ data: "desc" }, { id: "desc" }],
  },
} satisfies Prisma.TravelReportInclude;

// Visões por perfil ativo: ver lib/permissions.ts
const findVisibleReport = async (user: AuthUser, id: number) => {
  const report = await prisma.travelReport.findFirst({
    where: { AND: [{ id }, reportScope(user)] },
    include: reportInclude,
  });
  if (!report) throw new AppError("Relatório não encontrado", 404);
  return report;
};

reportsRouter.get("/relatorios", async (req, res) => {
  const reports = await prisma.travelReport.findMany({
    where: { AND: [reportScope(req.user!), { status: { not: "ARQUIVADO" } }] },
    include: reportInclude,
    orderBy: { prazoLimite: "asc" },
  });
  res.json(reports);
});

// O agente (perfil Agente) envia ou troca os documentos do seu relatório de viagem
reportsRouter.post(
  "/relatorios/:id/comprovante",
  requireRoles(["AGENTE"]),
  receiptUpload.single("file"),
  async (req, res) => {
    const user = req.user!;
    const id = parseId(req.params.id);

    try {
      if (!req.file) throw new AppError("Selecione o arquivo do comprovante.", 400);
      await assertFileSignature(req.file);
      const { atividadesRealizadas } = z
        .object({
          atividadesRealizadas: z
            .string()
            .trim()
            .min(10, "Descreva as atividades realizadas (mín. 10 caracteres)")
            .max(5000),
        })
        .parse(req.body);

      const report = await findVisibleReport(user, id);
      if (report.detail.agentId !== user.id) {
        throw new AppError("Apenas o agente da viagem pode enviar os documentos.", 403);
      }
      if (!AUTHORIZED_STATUSES.includes(report.detail.solicitation.status)) {
        throw new AppError("O relatório fica disponível após o aval final do Financeiro.", 409);
      }
      const next = AGENT_SUBMIT[report.status];
      if (!next) {
        throw new AppError("Este relatório está em análise ou já foi finalizado.", 409);
      }

      const updated = await prisma.$transaction(async (tx) => {
        const { count } = await tx.travelReport.updateMany({
          where: { id, status: report.status },
          data: { atividadesRealizadas, comprovanteUrl: req.file!.filename, status: next },
        });
        if (count === 0) throw new AppError("O relatório mudou de etapa. Recarregue a página.", 409);
        await tx.reportHistory.create({
          data: { reportId: id, userId: user.id, acao: report.status === "ABERTO" ? "ENVIADO" : "REENVIADO" },
        });
        return tx.travelReport.findUniqueOrThrow({ where: { id }, include: reportInclude });
      });

      removeUpload(report.comprovanteUrl);
      res.json(updated);
    } catch (err) {
      // Requisição recusada: o arquivo recém-gravado não deve ficar órfão
      removeUpload(req.file?.filename);
      throw err;
    }
  },
);

reportsRouter.get("/relatorios/:id/comprovante", async (req, res) => {
  const report = await findVisibleReport(req.user!, parseId(req.params.id));
  if (!report.comprovanteUrl) throw new AppError("Nenhum comprovante enviado.", 404);

  const file = uploadPath(report.comprovanteUrl);
  if (!fs.existsSync(file)) throw new AppError("Arquivo do comprovante não encontrado.", 404);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.download(file, `comprovante-relatorio-${report.id}${path.extname(file)}`);
});

const reviewSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("APPROVE"), observacao: z.string().trim().max(2000).nullish() }),
  // Devolução: classificar (tipos de erro) e descrever o erro são obrigatórios
  z.object({
    action: z.literal("REJECT"),
    tipoErroIds: tipoErroIdsSchema,
    observacao: z.string().trim().min(5, "Descreva o erro encontrado").max(2000),
  }),
]);

const money = (v: Prisma.Decimal) =>
  Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Conferência: Coordenação do curso (ENVIADO) ou FADEX (CONFERIDO_COORDENACAO)
reportsRouter.patch("/relatorios/:id/status", async (req, res) => {
  const user = req.user!;
  const id = parseId(req.params.id);
  const body = reviewSchema.parse(req.body);
  const report = await findVisibleReport(user, id);

  if (report.detail.agentId === user.id) {
    throw new AppError("Você não pode conferir o relatório da sua própria viagem.", 403);
  }
  const next = reportTransition(user, report.status, body.action);
  if (!next) {
    throw new AppError("Esta conferência não está disponível no seu perfil para a etapa atual.", 409);
  }
  if (body.action === "REJECT") await assertErrorTypes(body.tipoErroIds, "RELATORIO");

  const updated = await prisma.$transaction(async (tx) => {
    const { count } = await tx.travelReport.updateMany({
      where: { id, status: report.status },
      data: { status: next.to },
    });
    if (count === 0) throw new AppError("O relatório mudou de etapa. Recarregue a página.", 409);

    let observacao = body.observacao || null;

    // Ok da FADEX: desconta o valor das diárias do projeto (o saldo pode ficar negativo)
    if (next.to === "APROVADO") {
      const detail = await tx.solicitationDetail.findUniqueOrThrow({
        where: { id: report.detailId },
        include: { agent: { select: { firstName: true, lastName: true, nomeSocial: true } } },
      });
      const valor = detail.valorDiaria.mul(detail.qtdDiarias);
      const project = await tx.project.update({
        where: { id: detail.projectId },
        data: { saldo: { decrement: valor } },
      });
      const agente =
        detail.agent.nomeSocial || `${detail.agent.firstName ?? ""} ${detail.agent.lastName ?? ""}`.trim();
      await tx.projectMovement.create({
        data: {
          projectId: project.id,
          reportId: id,
          userId: user.id,
          valor: valor.neg(),
          saldoApos: project.saldo,
          descricao: `Diárias de ${agente} — solicitação #${report.detail.solicitation.id}`,
        },
      });
      // O saldo do projeto não vai para o histórico do relatório (fica no extrato do projeto)
      observacao = [`Valor das diárias (${money(valor)}) lançado no extrato do projeto.`, observacao]
        .filter(Boolean)
        .join("\n");

      // Todos os relatórios conferidos pela FADEX: solicitação concluída
      const pending = await tx.travelReport.count({
        where: { detail: { solicitationId: report.detail.solicitation.id }, status: { notIn: ["APROVADO", "ARQUIVADO"] } },
      });
      if (pending === 0) {
        await tx.solicitation.update({
          where: { id: report.detail.solicitation.id },
          data: {
            status: "CONCLUIDA",
            history: {
              create: {
                acao: "CONCLUIDA",
                deStatus: report.detail.solicitation.status,
                paraStatus: "CONCLUIDA",
                observacao: "Todos os relatórios de viagem foram conferidos pela FADEX.",
              },
            },
          },
        });
      }
    }

    await tx.reportHistory.create({
      data: {
        reportId: id,
        userId: user.id,
        acao: next.acao,
        observacao,
        ...(body.action === "REJECT" && {
          erros: { create: body.tipoErroIds.map((tipoErroId) => ({ tipoErroId })) },
        }),
      },
    });
    return tx.travelReport.findUniqueOrThrow({ where: { id }, include: reportInclude });
  });

  res.json(updated);
});
