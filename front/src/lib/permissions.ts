// Perfis e fluxo — espelho de back/src/lib/permissions.ts. O backend decide; aqui só se escolhe o que mostrar.
//
// Todo usuário é Agente; os demais perfis são ativados pela troca de perfil e só as
// funções do perfil ativo ficam disponíveis.
//
// Solicitação: Coordenação cria → Direção (aval | devolve) → correção vai ao Financeiro
//   → Financeiro (Ok | devolve) ↔ Coordenação até o Ok → APROVADA (relatórios liberados).
// Relatório: Agente envia → Coordenação (Ok | devolve; reenvio volta a ela)
//   → FADEX (Ok | devolve; reenvio volta direto à FADEX) → Ok da FADEX desconta do projeto.
import type { AuthUser, ReportStatus, Role, Solicitation, SolicitationStatus, TravelReport } from "../types";

export type FlowAction = "APPROVE" | "REJECT";

export interface StepAction {
  action: FlowAction;
  label: string;
  done: string;
  variant: "success" | "danger-soft";
}

interface Step {
  roles: Role[];
  stage: string;
  actions: StepAction[];
}

export const SOLICITATION_FLOW: Partial<Record<SolicitationStatus, Step>> = {
  AGUARDANDO_DIRECAO: {
    roles: ["DIRECAO", "ADMIN"],
    stage: "Aval da Direção",
    actions: [
      { action: "REJECT", label: "Devolver à coordenação", done: "Solicitação devolvida à coordenação.", variant: "danger-soft" },
      { action: "APPROVE", label: "Dar o aval", done: "Aval dado. A solicitação seguiu para o Financeiro.", variant: "success" },
    ],
  },
  AGUARDANDO_FINANCEIRO: {
    roles: ["FINANCEIRO", "ADMIN"],
    stage: "Aval final do Financeiro",
    actions: [
      { action: "REJECT", label: "Devolver à coordenação", done: "Solicitação devolvida à coordenação.", variant: "danger-soft" },
      { action: "APPROVE", label: "Aprovar", done: "Solicitação aprovada. Os relatórios foram liberados aos agentes.", variant: "success" },
    ],
  },
  PENDENTE_CORRECAO: { roles: ["COORDENACAO", "ADMIN"], stage: "Correção pela coordenação", actions: [] },
};

export const REPORT_FLOW: Partial<Record<ReportStatus, Step>> = {
  ENVIADO: {
    roles: ["COORDENACAO", "ADMIN"],
    stage: "Conferência da coordenação",
    actions: [
      { action: "REJECT", label: "Devolver ao agente", done: "Relatório devolvido ao agente.", variant: "danger-soft" },
      { action: "APPROVE", label: "Dar o Ok", done: "Relatório conferido. Seguiu para a FADEX.", variant: "success" },
    ],
  },
  CONFERIDO_COORDENACAO: {
    roles: ["FADEX", "ADMIN"],
    stage: "Conferência da FADEX",
    actions: [
      { action: "REJECT", label: "Devolver ao agente", done: "Relatório devolvido ao agente.", variant: "danger-soft" },
      { action: "APPROVE", label: "Dar o Ok final", done: "Relatório conferido. Valor descontado do projeto.", variant: "success" },
    ],
  },
};

const participates = (sol: Solicitation, user: AuthUser) =>
  sol.requesterId === user.id || !!sol.details?.some((d) => d.agentId === user.id);

export const solicitationActions = (sol: Solicitation, user: AuthUser | null | undefined, role: Role): StepAction[] => {
  const step = SOLICITATION_FLOW[sol.status];
  if (!user || !step || !step.roles.includes(role) || participates(sol, user)) return [];
  return step.actions;
};

export const reportActions = (r: TravelReport, user: AuthUser | null | undefined, role: Role): StepAction[] => {
  const step = REPORT_FLOW[r.status];
  if (!user || !step || !step.roles.includes(role) || r.detail.agentId === user.id) return [];
  return step.actions;
};

// O agente envia/troca documentos nestes status (EM_CORRECAO_FADEX volta direto à FADEX)
const AGENT_CAN_SUBMIT: ReportStatus[] = ["ABERTO", "ENVIADO", "EM_CORRECAO", "EM_CORRECAO_FADEX"];

export const isTripAuthorized = (status: SolicitationStatus) => status === "APROVADA" || status === "CONCLUIDA";

const ownsCourse = (u: AuthUser | null | undefined, role: Role, courseId?: number | null) =>
  role === "ADMIN" || (role === "COORDENACAO" && !!courseId && courseId === u?.coordCourseId);

const isUntouched = (s: Solicitation) =>
  s.status === "AGUARDANDO_DIRECAO" && (s.history ?? []).every((h) => h.acao === "CRIADA");

export const can = {
  createSolicitation: (u: AuthUser | null | undefined, role: Role) =>
    role === "ADMIN" || (role === "COORDENACAO" && !!u?.coordCourseId),
  editSolicitation: (s: Solicitation, u: AuthUser | null | undefined, role: Role) =>
    ownsCourse(u, role, s.courseId) && (s.status === "PENDENTE_CORRECAO" || isUntouched(s)),
  deleteSolicitation: (s: Solicitation, u: AuthUser | null | undefined, role: Role) =>
    ownsCourse(u, role, s.courseId) &&
    !["EXCLUIDA", "CONCLUIDA"].includes(s.status) &&
    new Date(s.dataIda) > new Date() &&
    !(s.details ?? []).some((d) => d.report && d.report.status !== "ABERTO"),
  submitReport: (r: TravelReport, u: AuthUser | null | undefined, role: Role) =>
    role === "AGENTE" &&
    r.detail.agentId === u?.id &&
    isTripAuthorized(r.detail.solicitation.status) &&
    AGENT_CAN_SUBMIT.includes(r.status),
  manageCatalogs: (role: Role) => role === "ADMIN" || role === "FINANCEIRO",
  manageUsers: (role: Role) => role === "ADMIN" || role === "FINANCEIRO",
  manageAccess: (role: Role) => role === "ADMIN",
  viewAgents: (role: Role) => ["ADMIN", "FINANCEIRO", "DIRECAO", "COORDENACAO"].includes(role),
  viewIndicators: (role: Role) => ["ADMIN", "FINANCEIRO", "DIRECAO", "COORDENACAO"].includes(role),
  // Saldo e extrato: só no cadastro de projetos; nunca para agentes
  viewProjectStatement: (role: Role) => ["ADMIN", "FINANCEIRO", "DIRECAO", "FADEX", "COORDENACAO"].includes(role),
};
