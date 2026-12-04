import { Prisma, ReportStatus, SolicitationStatus } from "@prisma/client";
import { AuthUser, hasAnyRole, Role } from "../middlewares/auth";

/*
 * PERFIS — regras definidas pelo CEAD (dez/2026)
 *
 * Todo usuário é AGENTE. Os demais papéis são perfis que ele ativa trocando de
 * perfil; cada requisição é avaliada SOMENTE com o perfil ativo.
 *
 *  AGENTE       Altera o próprio perfil, envia/altera os documentos dos seus
 *               relatórios de viagem e acompanha o andamento deles. Só é incluído
 *               em solicitações do seu curso, salvo se o cargo permitir qualquer curso.
 *  COORDENACAO  Ligada a um curso. Consulta os agentes do curso (perfil e relatórios).
 *               Lança, altera (quando devolvida) e exclui (antes da viagem) as
 *               solicitações do curso. Confere os relatórios de viagem do curso.
 *  DIRECAO      Consulta agentes, relatórios e solicitações. Dá o aval às solicitações.
 *  FINANCEIRO   Cadastros (cursos, polos, projetos, cargos...) e dados dos agentes.
 *               Não altera solicitações nem relatórios. Dá o aval final à solicitação.
 *  FADEX        Confere relatórios e solicitações; não altera nem exclui nada.
 *               O Ok da FADEX no relatório desconta o valor do projeto.
 *  ADMIN        Controle total.
 *
 * AUTOCADASTRO: qualquer pessoa se cadastra (sempre só como AGENTE) e aguarda a
 *   chancela: Admin, Financeiro ou Direção liberam qualquer cadastro; a Coordenação,
 *   apenas os do seu curso.
 *
 * SOLICITAÇÃO: Coordenação cria → Direção (aval | devolve com justificativa)
 *   → correção vai ao Financeiro → Financeiro (Ok | devolve) ↔ Coordenação até o Ok
 *   → APROVADA: relatórios liberados aos agentes.
 * RELATÓRIO: Agente envia → Coordenação (Ok | devolve ao agente, reenvio volta a ela)
 *   → FADEX (Ok | devolve ao agente, reenvio volta direto à FADEX)
 *   → Ok da FADEX: desconto no projeto; todos conferidos → solicitação CONCLUIDA.
 */

const is = (u: AuthUser, ...roles: Role[]) => hasAnyRole(u, roles);

export const can = {
  manageCatalogs: (u: AuthUser) => is(u, "ADMIN", "FINANCEIRO"),
  manageCoordinations: (u: AuthUser) => is(u, "ADMIN"),
  // Cadastro e dados dos agentes
  manageUsers: (u: AuthUser) => is(u, "ADMIN", "FINANCEIRO"),
  // Perfis de acesso, bloqueio, exclusão e e-mail de conta ativa
  manageAccess: (u: AuthUser) => is(u, "ADMIN"),
  viewAgents: (u: AuthUser) => is(u, "ADMIN", "FINANCEIRO", "DIRECAO", "COORDENACAO"),
  createSolicitation: (u: AuthUser) => is(u, "ADMIN") || (is(u, "COORDENACAO") && !!u.coordCourseId),
  // CPF e dados bancários: todos os perfis de gestão (cada um dentro do que enxerga)
  seePaymentData: (u: AuthUser) => !is(u, "AGENTE"),
  // Saldo e extrato dos projetos: só no cadastro de projetos, nunca para agentes.
  // Coordenação vê os projetos do seu curso e os gerais (sem curso).
  viewProjectBalance: (u: AuthUser, project: { courseId: number | null }) =>
    is(u, "ADMIN", "FINANCEIRO", "DIRECAO", "FADEX") ||
    (is(u, "COORDENACAO") && (project.courseId === null || project.courseId === u.coordCourseId)),
  // Chancela do autocadastro: gestão libera qualquer um; Coordenação, só quem é do seu curso
  approveSignup: (u: AuthUser, target: { id: number; courseId: number | null }) =>
    target.id !== u.id &&
    (is(u, "ADMIN", "FINANCEIRO", "DIRECAO") ||
      (is(u, "COORDENACAO") && !!target.courseId && target.courseId === u.coordCourseId)),
};

// A Coordenação age sobre as solicitações do seu curso; o Admin, sobre todas
export const ownsCourse = (u: AuthUser, courseId: number | null) =>
  is(u, "ADMIN") || (is(u, "COORDENACAO") && !!courseId && courseId === u.coordCourseId);

// ---------------------------------------------------------------------------
// Fluxo da solicitação

export type Action = "APPROVE" | "REJECT";

interface Transition {
  to: SolicitationStatus;
  acao: string;
}

const SOLICITATION_FLOW: Partial<
  Record<SolicitationStatus, { roles: Role[]; actions: Record<Action, Transition> }>
> = {
  AGUARDANDO_DIRECAO: {
    roles: ["DIRECAO", "ADMIN"],
    actions: {
      APPROVE: { to: "AGUARDANDO_FINANCEIRO", acao: "AUTORIZADA_DIRECAO" },
      REJECT: { to: "PENDENTE_CORRECAO", acao: "DEVOLVIDA_DIRECAO" },
    },
  },
  AGUARDANDO_FINANCEIRO: {
    roles: ["FINANCEIRO", "ADMIN"],
    actions: {
      APPROVE: { to: "APROVADA", acao: "APROVADA_FINANCEIRO" },
      REJECT: { to: "PENDENTE_CORRECAO", acao: "DEVOLVIDA_FINANCEIRO" },
    },
  },
};

export const solicitationTransition = (u: AuthUser, from: SolicitationStatus, action: Action) => {
  const step = SOLICITATION_FLOW[from];
  return step && step.roles.includes(u.role) ? step.actions[action] : undefined;
};

// Liberam a prestação de contas e fazem o prazo do relatório valer
export const AUTHORIZED_STATUSES: SolicitationStatus[] = ["APROVADA", "CONCLUIDA"];

// ---------------------------------------------------------------------------
// Fluxo do relatório de viagem

const REPORT_FLOW: Partial<
  Record<ReportStatus, { roles: Role[]; actions: Record<Action, { to: ReportStatus; acao: string }> }>
> = {
  ENVIADO: {
    roles: ["COORDENACAO", "ADMIN"],
    actions: {
      APPROVE: { to: "CONFERIDO_COORDENACAO", acao: "CONFERIDO_COORDENACAO" },
      REJECT: { to: "EM_CORRECAO", acao: "DEVOLVIDO_COORDENACAO" },
    },
  },
  CONFERIDO_COORDENACAO: {
    roles: ["FADEX", "ADMIN"],
    actions: {
      APPROVE: { to: "APROVADO", acao: "APROVADO_FADEX" },
      REJECT: { to: "EM_CORRECAO_FADEX", acao: "DEVOLVIDO_FADEX" },
    },
  },
};

export const reportTransition = (u: AuthUser, from: ReportStatus, action: Action) => {
  const step = REPORT_FLOW[from];
  return step && step.roles.includes(u.role) ? step.actions[action] : undefined;
};

// Envio pelo agente: de onde pode enviar e para onde vai
export const AGENT_SUBMIT: Partial<Record<ReportStatus, ReportStatus>> = {
  ABERTO: "ENVIADO",
  ENVIADO: "ENVIADO", // ainda não analisado: pode trocar os documentos
  EM_CORRECAO: "ENVIADO", // devolvido pela Coordenação: volta a ela
  EM_CORRECAO_FADEX: "CONFERIDO_COORDENACAO", // devolvido pela FADEX: volta direto à FADEX
};

// ---------------------------------------------------------------------------
// Visões: o que cada perfil ativo enxerga

const FULL_VIEW: Role[] = ["ADMIN", "DIRECAO", "FINANCEIRO", "FADEX"];

export const solicitationScope = (u: AuthUser): Prisma.SolicitationWhereInput => {
  if (is(u, ...FULL_VIEW)) return {};
  if (is(u, "COORDENACAO")) return { courseId: u.coordCourseId ?? -1 };
  return { details: { some: { agentId: u.id } } };
};

// A FADEX recebe os relatórios a partir do Ok da Coordenação
const FADEX_REPORTS: ReportStatus[] = ["CONFERIDO_COORDENACAO", "EM_CORRECAO_FADEX", "APROVADO"];

export const reportScope = (u: AuthUser): Prisma.TravelReportWhereInput => {
  if (is(u, "ADMIN", "DIRECAO", "FINANCEIRO")) return {};
  if (is(u, "FADEX")) return { status: { in: FADEX_REPORTS } };
  if (is(u, "COORDENACAO")) return { detail: { solicitation: { courseId: u.coordCourseId ?? -1 } } };
  return { detail: { agentId: u.id } };
};

export const userScope = (u: AuthUser): Prisma.UserWhereInput | null => {
  if (is(u, "ADMIN", "FINANCEIRO", "DIRECAO")) return {};
  if (is(u, "COORDENACAO")) return { courseId: u.coordCourseId ?? -1 };
  return null;
};

// Agente pode viajar por este curso? (próprio curso ou cargo liberado para qualquer curso)
export const eligibleAgentsWhere = (courseId: number): Prisma.UserWhereInput => ({
  status: "ATIVO",
  OR: [{ courseId }, { cargo: { qualquerCurso: true } }],
});
