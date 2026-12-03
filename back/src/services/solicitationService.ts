import { Prisma, SolicitationStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import {
  Action,
  AUTHORIZED_STATUSES,
  can,
  eligibleAgentsWhere,
  ownsCourse,
  solicitationScope,
  solicitationTransition,
} from "../lib/permissions";
import { userPaymentSelect, userSummarySelect } from "../lib/selects";
import { AuthUser } from "../middlewares/auth";
import { dateString, optionalString, requiredId } from "../schemas/common";
import { AppError } from "../utils/AppError";
import { assertErrorTypes, errorsInclude } from "./errorTypes";

export const MAX_DIARIAS = 3.5;

// Regra 3: até 3,5 diárias por viagem, em múltiplos de 0,5
const qtdDiariasSchema = z.coerce
  .number()
  .min(0, "Quantidade de diárias inválida")
  .max(MAX_DIARIAS, `Máximo de ${MAX_DIARIAS} diárias`)
  .refine((n) => Number.isInteger(n * 2), "Use múltiplos de 0,5");

const DAY = 86_400_000;

// Dias de calendário entre a saída e o retorno (horário local do servidor)
const calendarDays = (ida: Date, volta: Date) =>
  Math.round(
    (Date.UTC(volta.getFullYear(), volta.getMonth(), volta.getDate()) -
      Date.UTC(ida.getFullYear(), ida.getMonth(), ida.getDate())) /
      DAY,
  );

/**
 * Diárias de um agente: dias de calendário + 0,5 (limitado a 3,5).
 * Ex.: sexta → domingo = 2,5; sexta → sexta = 0,5; sexta → sábado = 1,5.
 * A coordenação pode lançar menos (ex.: hospedagem fornecida), nunca mais.
 */
export const maxDiarias = (ida: Date, volta: Date) => Math.min(MAX_DIARIAS, calendarDays(ida, volta) + 0.5);

const brDate = (d: Date) => d.toLocaleDateString("pt-BR");

// Saída, retorno e diárias de cada agente
const agentTripSchema = z
  .object({
    agentId: requiredId,
    dataIda: dateString,
    dataVolta: dateString,
    qtdDiarias: qtdDiariasSchema,
  })
  .superRefine((t, ctx) => {
    if (t.dataVolta < t.dataIda) {
      ctx.addIssue({ code: "custom", path: ["dataVolta"], message: "O retorno deve ser igual ou posterior à saída" });
    } else if (t.qtdDiarias > maxDiarias(t.dataIda, t.dataVolta)) {
      ctx.addIssue({
        code: "custom",
        path: ["qtdDiarias"],
        message: `Máximo de ${maxDiarias(t.dataIda, t.dataVolta).toLocaleString("pt-BR")} diária(s) para a viagem de ${brDate(t.dataIda)} a ${brDate(t.dataVolta)}`,
      });
    }
  });

export const createSolicitationSchema = z
  .object({
    motivo: z.string().trim().min(1, "Informe o motivo").max(2000),
    origem: z.string().trim().min(1, "Informe a origem").max(120),
    destino: z.string().trim().min(1, "Informe o destino").max(120),
    agentes: z
      .array(agentTripSchema)
      .min(1, "Selecione ao menos um agente")
      .max(50)
      .refine((list) => new Set(list.map((a) => a.agentId)).size === list.length, "Agente repetido na solicitação"),
    projetoId: requiredId,
    tipoDiariaId: requiredId,
    objectiveId: requiredId,
    bilhete: optionalString,
    meioTransporte: z.enum(["AEREO", "TERRESTRE", "FLUVIAL"]),
    tipoVeiculo: z.enum(["OFICIAL", "PROPRIO", "ALUGADO", "PUBLICO"]).nullish(),
    condutor: optionalString,
    placaVeiculo: optionalString,
    tipoViagem: z.enum(["NACIONAL", "INTERNACIONAL"]),
    // Só o Admin informa o curso; a Coordenação usa sempre o seu
    courseId: requiredId.optional(),
    // Na correção: o que foi corrigido (vai para o histórico)
    observacao: z.string().trim().max(2000).nullish(),
  });

export type CreateSolicitationInput = z.infer<typeof createSolicitationSchema>;
type AgentTrip = CreateSolicitationInput["agentes"][number];

// Período total da solicitação: primeira saída e último retorno
const periodOf = (agentes: AgentTrip[]) => ({
  dataIda: new Date(Math.min(...agentes.map((a) => a.dataIda.getTime()))),
  dataVolta: new Date(Math.max(...agentes.map((a) => a.dataVolta.getTime()))),
});

const historyUser = { select: { id: true, firstName: true, lastName: true, nomeSocial: true } };

export const solicitationInclude = (user: AuthUser) => {
  const agentSelect = can.seePaymentData(user) ? userPaymentSelect : userSummarySelect;
  return {
    requester: { select: userSummarySelect },
    course: true,
    details: {
      include: {
        agent: { select: agentSelect },
        // Sem saldo: ele aparece só no cadastro de projetos
        project: { select: { id: true, nomeDoProjeto: true, numTed: true, courseId: true, course: true } },
        dailyRateType: true,
        objective: true,
        origin: true,
        destiny: true,
        report: true,
      },
      orderBy: { id: "asc" },
    },
    history: {
      include: { user: historyUser, erros: errorsInclude },
      orderBy: [{ data: "asc" }, { id: "asc" }],
    },
  } satisfies Prisma.SolicitationInclude;
};

// Coordenação altera quando devolvida, ou enquanto ninguém analisou
const isUntouched = (status: SolicitationStatus, history: { acao: string }[]) =>
  status === "AGUARDANDO_DIRECAO" && history.every((h) => h.acao === "CRIADA");

const findVisible = (id: number, user: AuthUser) =>
  prisma.solicitation.findFirst({
    where: { AND: [{ id }, solicitationScope(user)] },
    include: solicitationInclude(user),
  });

type Change = { campo: string; de: string; para: string };

const fmtDate = (d: Date) => d.toISOString().slice(0, 16).replace("T", " ");

export class SolicitationService {
  // Regra 5: agente com relatório vencido de viagem aprovada não pode viajar de novo
  static async checkBlocklist(agentIds: number[], ignoreSolicitationId?: number) {
    const overdue = await prisma.travelReport.findMany({
      where: {
        detail: {
          agentId: { in: agentIds },
          solicitation: {
            status: { in: AUTHORIZED_STATUSES },
            ...(ignoreSolicitationId && { id: { not: ignoreSolicitationId } }),
          },
        },
        status: { in: ["ABERTO", "EM_CORRECAO", "EM_CORRECAO_FADEX"] },
        prazoLimite: { lt: new Date() },
      },
      include: { detail: { include: { agent: { select: userSummarySelect } } } },
    });

    if (overdue.length > 0) {
      const names = [
        ...new Set(
          overdue.map(
            (r) => r.detail.agent.nomeSocial || r.detail.agent.firstName || r.detail.agent.email,
          ),
        ),
      ].join(", ");
      throw new AppError(
        `Bloqueado! Há relatórios de viagem em atraso para: ${names}. Regularize antes de solicitar nova viagem.`,
        422,
      );
    }
  }

  // Confere projeto, tipo de diária, objetivo e agentes. Devolve o valor da diária (congelado).
  static async validateReferences(input: CreateSolicitationInput, courseId: number) {
    const agentIds = input.agentes.map((a) => a.agentId);
    const period = periodOf(input.agentes);
    const [project, rate, objective, agents, eligible] = await Promise.all([
      prisma.project.findUnique({ where: { id: input.projetoId } }),
      prisma.dailyRateType.findUnique({ where: { id: input.tipoDiariaId } }),
      prisma.solicitationObjective.findUnique({ where: { id: input.objectiveId } }),
      prisma.user.findMany({
        where: { id: { in: agentIds } },
        select: { id: true, firstName: true, email: true },
      }),
      prisma.user.findMany({
        where: { id: { in: agentIds }, ...eligibleAgentsWhere(courseId) },
        select: { id: true },
      }),
    ]);

    if (!project) throw new AppError("Projeto não encontrado.", 422);
    if (!rate) throw new AppError("Tipo de diária não encontrado.", 422);
    if (!objective) throw new AppError("Objetivo não encontrado.", 422);
    if (project.courseId && project.courseId !== courseId) {
      throw new AppError("O projeto selecionado pertence a outro curso.", 422);
    }
    if (period.dataIda < project.dtInicial || period.dataVolta > project.dtFinal) {
      throw new AppError("As datas da viagem estão fora da vigência do projeto selecionado.", 422);
    }
    if (agents.length !== agentIds.length) {
      throw new AppError("Um ou mais agentes selecionados não existem.", 422);
    }
    const eligibleIds = new Set(eligible.map((e) => e.id));
    const blocked = agents.filter((a) => !eligibleIds.has(a.id));
    if (blocked.length) {
      throw new AppError(
        `Estes agentes não podem ser incluídos (inativos, ou de outro curso sem cargo liberado para qualquer curso): ${blocked.map((a) => a.firstName || a.email).join(", ")}.`,
        422,
      );
    }

    return { agentIds, period, valorDiaria: rate.valor };
  }

  private static resolveCourse(input: CreateSolicitationInput, user: AuthUser) {
    if (user.role === "ADMIN") {
      if (!input.courseId) throw new AppError("Informe o curso da solicitação.", 400);
      return input.courseId;
    }
    if (!user.coordCourseId) throw new AppError("Sua coordenação não está vinculada a um curso.", 403);
    return user.coordCourseId;
  }

  static async create(input: CreateSolicitationInput, user: AuthUser) {
    if (!can.createSolicitation(user)) {
      throw new AppError("Apenas a Coordenação do curso lança solicitações.", 403);
    }
    const courseId = this.resolveCourse(input, user);
    const { agentIds, period, valorDiaria } = await this.validateReferences(input, courseId);
    await this.checkBlocklist(agentIds);

    const created = await prisma.solicitation.create({
      data: {
        requesterId: user.id,
        courseId,
        motivoSolicitacao: input.motivo,
        origem: input.origem,
        destino: input.destino,
        ...period,
        status: "AGUARDANDO_DIRECAO",
        details: { create: input.agentes.map((trip) => this.detailData(trip, input, valorDiaria)) },
        history: { create: { acao: "CRIADA", paraStatus: "AGUARDANDO_DIRECAO", userId: user.id } },
      },
    });
    return findVisible(created.id, user);
  }

  // Coordenação corrige uma devolvida (segue ao Financeiro) ou altera antes de qualquer análise
  static async update(id: number, input: CreateSolicitationInput, user: AuthUser) {
    const sol = await prisma.solicitation.findUnique({
      where: { id },
      include: {
        history: { select: { acao: true } },
        details: {
          include: {
            agent: { select: { firstName: true, lastName: true, nomeSocial: true } },
            project: { select: { nomeDoProjeto: true } },
            dailyRateType: { select: { nome: true } },
            objective: { select: { objetivo: true } },
          },
          orderBy: { id: "asc" },
        },
      },
    });
    if (!sol) throw new AppError("Solicitação não encontrada", 404);
    if (!ownsCourse(user, sol.courseId)) {
      throw new AppError("Apenas a Coordenação do curso pode alterar esta solicitação.", 403);
    }

    const correcting = sol.status === "PENDENTE_CORRECAO";
    if (!correcting && !isUntouched(sol.status, sol.history)) {
      throw new AppError(
        "Só é possível alterar solicitações devolvidas para correção ou ainda não analisadas.",
        409,
      );
    }

    const courseId = sol.courseId ?? this.resolveCourse(input, user);
    const { agentIds, period, valorDiaria } = await this.validateReferences(input, courseId);
    await this.checkBlocklist(agentIds, id);

    const alteracoes = await this.diff(sol, input, agentIds);
    if (correcting && alteracoes.length === 0 && !input.observacao) {
      throw new AppError("Nenhuma alteração foi feita. Corrija a solicitação ou explique a correção.", 400);
    }
    // Depois de uma devolução, a correção vai ao Financeiro (ciclo Coordenação ↔ Financeiro)
    const next: SolicitationStatus = correcting ? "AGUARDANDO_FINANCEIRO" : sol.status;

    // Detalhes são recriados; o trigger gera novos relatórios com o prazo atualizado.
    // Antes da aprovação nenhum comprovante pode ter sido enviado, então nada se perde.
    await prisma.$transaction([
      prisma.solicitationDetail.deleteMany({ where: { solicitationId: id } }),
      prisma.solicitation.update({
        where: { id },
        data: {
          motivoSolicitacao: input.motivo,
          origem: input.origem,
          destino: input.destino,
          ...period,
          status: next,
          observacaoDevolucao: correcting ? null : undefined,
          details: { create: input.agentes.map((trip) => this.detailData(trip, input, valorDiaria)) },
          history: {
            create: {
              acao: correcting ? "CORRIGIDA" : "ALTERADA",
              deStatus: sol.status,
              paraStatus: next,
              observacao: input.observacao || null,
              alteracoes: alteracoes as Prisma.InputJsonValue,
              userId: user.id,
            },
          },
        },
      }),
    ]);

    return findVisible(id, user);
  }

  // O que mudou entre a versão gravada e a corrigida (para o histórico)
  private static async diff(
    sol: Prisma.SolicitationGetPayload<{
      include: {
        details: {
          include: {
            agent: { select: { firstName: true; lastName: true; nomeSocial: true } };
            project: { select: { nomeDoProjeto: true } };
            dailyRateType: { select: { nome: true } };
            objective: { select: { objetivo: true } };
          };
        };
      };
    }>,
    input: CreateSolicitationInput,
    agentIds: number[],
  ): Promise<Change[]> {
    const d = sol.details[0];
    const [project, rate, objective, newAgents] = await Promise.all([
      prisma.project.findUnique({ where: { id: input.projetoId }, select: { nomeDoProjeto: true } }),
      prisma.dailyRateType.findUnique({ where: { id: input.tipoDiariaId }, select: { nome: true } }),
      prisma.solicitationObjective.findUnique({ where: { id: input.objectiveId }, select: { objetivo: true } }),
      prisma.user.findMany({
        where: { id: { in: agentIds } },
        select: { id: true, firstName: true, lastName: true, nomeSocial: true },
      }),
    ]);
    const name = (a: { firstName: string | null; lastName: string | null; nomeSocial: string | null }) =>
      a.nomeSocial || `${a.firstName ?? ""} ${a.lastName ?? ""}`.trim();
    // Cada agente: período e diárias (mudanças aparecem linha a linha no histórico)
    const tripText = (t: { dataIda: Date; dataVolta: Date; qtdDiarias: Prisma.Decimal | number }) =>
      `${fmtDate(t.dataIda)} → ${fmtDate(t.dataVolta)} · ${Number(t.qtdDiarias).toLocaleString("pt-BR")} diária(s)`;
    const names = new Map<number, string>([
      ...sol.details.map((x) => [x.agentId, name(x.agent)] as const),
      ...newAgents.map((a) => [a.id, name(a)] as const),
    ]);
    const before = new Map(sol.details.map((x) => [x.agentId, tripText(x)]));
    const after = new Map(input.agentes.map((a) => [a.agentId, tripText(a)]));
    const agentPairs: [string, unknown, unknown][] = [...new Set([...before.keys(), ...after.keys()])].map((agentId) => [
      `Agente: ${names.get(agentId) ?? agentId}`,
      before.get(agentId) ?? "Não incluído",
      after.get(agentId) ?? "Removido",
    ]);

    const pairs: [string, unknown, unknown][] = [
      ["Motivo", sol.motivoSolicitacao, input.motivo],
      ["Origem", sol.origem, input.origem],
      ["Destino", sol.destino, input.destino],
      ...agentPairs,
      ["Projeto", d?.project.nomeDoProjeto, project?.nomeDoProjeto],
      ["Tipo de diária", d?.dailyRateType.nome, rate?.nome],
      ["Objetivo", d?.objective.objetivo, objective?.objetivo],
      ["Transporte", d?.meioTransporte, input.meioTransporte],
      ["Veículo", d?.tipoVeiculo, input.tipoVeiculo ?? null],
      ["Condutor", d?.condutor, input.condutor],
      ["Placa", d?.placaVeiculo, input.placaVeiculo],
      ["Tipo de viagem", d?.tipoViagem, input.tipoViagem],
      ["Bilhete", d?.bilhete, input.bilhete],
    ];
    const str = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
    return pairs
      .filter(([, a, b]) => str(a) !== str(b))
      .map(([campo, a, b]) => ({ campo, de: str(a), para: str(b) }));
  }

  private static detailData(trip: AgentTrip, input: CreateSolicitationInput, valorDiaria: Prisma.Decimal) {
    return {
      agentId: trip.agentId,
      dataIda: trip.dataIda,
      dataVolta: trip.dataVolta,
      qtdDiarias: trip.qtdDiarias,
      projectId: input.projetoId,
      dailyRateTypeId: input.tipoDiariaId,
      objectiveId: input.objectiveId,
      valorDiaria,
      bilhete: input.bilhete,
      autorizada: false,
      meioTransporte: input.meioTransporte,
      tipoVeiculo: input.tipoVeiculo ?? null,
      condutor: input.condutor,
      placaVeiculo: input.placaVeiculo,
      tipoViagem: input.tipoViagem,
    };
  }

  // Aval da Direção ou do Financeiro (conforme o perfil ativo)
  static async decide(
    id: number,
    user: AuthUser,
    action: Action,
    reason?: string | null,
    tipoErroIds: number[] = [],
  ) {
    const sol = await prisma.solicitation.findFirst({
      where: { AND: [{ id }, solicitationScope(user)] },
      include: { details: { select: { agentId: true } } },
    });
    if (!sol) throw new AppError("Solicitação não encontrada", 404);

    // Segregação de funções: quem pede ou viaja não analisa a própria solicitação
    if (sol.requesterId === user.id || sol.details.some((d) => d.agentId === user.id)) {
      throw new AppError("Você não pode analisar uma solicitação criada por você ou da qual participa.", 403);
    }

    const next = solicitationTransition(user, sol.status, action);
    if (!next) {
      throw new AppError(`Esta ação não está disponível no seu perfil para a etapa atual (${sol.status}).`, 409);
    }
    if (action === "REJECT") await assertErrorTypes(tipoErroIds, "SOLICITACAO");

    await prisma.$transaction(async (tx) => {
      // Condicionada ao status lido: dois cliques simultâneos não valem duas vezes
      const { count } = await tx.solicitation.updateMany({
        where: { id, status: sol.status },
        data: { status: next.to, observacaoDevolucao: action === "REJECT" ? reason || null : null },
      });
      if (count === 0) {
        throw new AppError("A solicitação foi alterada por outra pessoa. Recarregue a página.", 409);
      }
      await tx.solicitationHistory.create({
        data: {
          solicitationId: id,
          acao: next.acao,
          deStatus: sol.status,
          paraStatus: next.to,
          observacao: reason || null,
          userId: user.id,
          // Classificação da devolução (indicadores de erros)
          ...(action === "REJECT" && {
            erros: { create: tipoErroIds.map((tipoErroId) => ({ tipoErroId })) },
          }),
        },
      });
      if (next.to === "APROVADA") {
        await tx.solicitationDetail.updateMany({ where: { solicitationId: id }, data: { autorizada: true } });
      }
    });

    return findVisible(id, user);
  }

  // Exclusão lógica pela Coordenação, antes da viagem: preserva registro e histórico
  static async remove(id: number, user: AuthUser, motivo: string) {
    const sol = await prisma.solicitation.findUnique({
      where: { id },
      include: { details: { select: { report: { select: { status: true } } } } },
    });
    if (!sol) throw new AppError("Solicitação não encontrada", 404);
    if (!ownsCourse(user, sol.courseId)) {
      throw new AppError("Apenas a Coordenação do curso pode excluir esta solicitação.", 403);
    }
    if (sol.status === "EXCLUIDA" || sol.status === "CONCLUIDA") {
      throw new AppError("Esta solicitação não pode mais ser excluída.", 409);
    }
    if (sol.dataIda <= new Date()) {
      throw new AppError("A viagem já começou: a solicitação não pode mais ser excluída.", 409);
    }
    if (sol.details.some((d) => d.report && d.report.status !== "ABERTO")) {
      throw new AppError("Já há relatório de viagem enviado: a solicitação não pode ser excluída.", 409);
    }

    await prisma.$transaction(async (tx) => {
      const { count } = await tx.solicitation.updateMany({
        where: { id, status: sol.status },
        data: { status: "EXCLUIDA" },
      });
      if (count === 0) throw new AppError("A solicitação foi alterada por outra pessoa. Recarregue a página.", 409);
      await tx.solicitationHistory.create({
        data: {
          solicitationId: id,
          acao: "EXCLUIDA",
          deStatus: sol.status,
          paraStatus: "EXCLUIDA",
          observacao: motivo,
          userId: user.id,
        },
      });
      await tx.travelReport.updateMany({
        where: { detail: { solicitationId: id } },
        data: { status: "ARQUIVADO" },
      });
    });

    return findVisible(id, user);
  }
}
