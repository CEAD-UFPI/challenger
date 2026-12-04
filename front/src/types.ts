// Tipos das entidades consumidas da API (espelham o schema Prisma do backend).
// Campos Decimal chegam serializados como string; datas como ISO string.

export type Role = "AGENTE" | "COORDENACAO" | "DIRECAO" | "FINANCEIRO" | "FADEX" | "ADMIN";

export type Decimalish = string | number;

export type SolicitationStatus =
  | "RASCUNHO"
  | "AGUARDANDO_DIRECAO"
  | "PENDENTE_CORRECAO"
  | "AGUARDANDO_FINANCEIRO"
  | "APROVADA"
  | "CONCLUIDA"
  | "EXCLUIDA";

export type ReportStatus =
  | "ABERTO"
  | "ENVIADO"
  | "EM_CORRECAO"
  | "CONFERIDO_COORDENACAO"
  | "EM_CORRECAO_FADEX"
  | "APROVADO"
  | "ARQUIVADO";

export type TransportType = "AEREO" | "TERRESTRE" | "FLUVIAL";
export type VehicleType = "OFICIAL" | "PROPRIO" | "ALUGADO" | "PUBLICO";
export type TravelType = "NACIONAL" | "INTERNACIONAL";
export type ErroAplicaA = "SOLICITACAO" | "RELATORIO" | "AMBOS";

/** Sessão: todo usuário é AGENTE; os demais perfis são ativados pela troca de perfil */
export interface AuthUser {
  id: number;
  name: string;
  username: string;
  email: string;
  /** Perfis disponíveis (sempre inclui AGENTE) */
  roles: Role[];
  /** Curso como agente */
  courseId?: number | null;
  /** Curso que coordena (perfil COORDENACAO) */
  coordCourseId?: number | null;
}

export interface Course {
  id: number;
  nome: string;
}

export interface Bank {
  id: number;
  nome: string;
}

/** Cargo do agente: define se ele pode ser incluído em solicitações de qualquer curso */
export interface Cargo {
  id: number;
  nome: string;
  qualquerCurso: boolean;
}

/** Polo: origem ou destino das viagens (API: /destinos) */
export interface Destination {
  id: number;
  nome: string;
  estado?: string | null;
}

export interface Objective {
  id: number;
  objetivo: string;
}

export interface DailyRateType {
  id: number;
  nome: string;
  valor: Decimalish;
}

export interface TipoErro {
  id: number;
  nome: string;
  aplicaA: ErroAplicaA;
  orientacao?: string | null;
  ativo: boolean;
}

export interface Project {
  id: number;
  nomeDoProjeto: string;
  numTed: string;
  contaCorrente: string;
  /** Só vem para Admin, Financeiro, Direção e Coordenação (projetos do curso e gerais) */
  saldo?: Decimalish;
  dtInicial: string;
  dtFinal: string;
  courseId?: number | null;
  course?: Course | null;
}

export interface ProjectMovement {
  id: number;
  data: string;
  valor: Decimalish;
  saldoApos: Decimalish;
  descricao: string;
  reportId?: number | null;
  user?: HistoryAuthor;
}

export interface UserRecord {
  id: number;
  email: string;
  username?: string;
  firstName?: string | null;
  lastName?: string | null;
  nomeSocial?: string | null;
  cpf?: string | null;
  roles?: Role[];
  status?: "PENDENTE" | "AGUARDANDO_LIBERACAO" | "ATIVO" | "BLOQUEADO";
  createdAt?: string;
  liberadoEm?: string | null;
  liberadoPor?: { id: number; firstName?: string | null; lastName?: string | null; nomeSocial?: string | null } | null;
  courseId?: number | null;
  course?: Course | null;
  cargoId?: number | null;
  cargo?: Cargo | null;
  bankId?: number | null;
  banco?: Bank | null;
  agencia?: string | null;
  conta?: string | null;
  telefone?: string | null;
  celular?: string | null;
  cidade?: string | null;
  estado?: string | null;
  /** Presente em GET /users: se o perfil ativo pode editar este registro */
  canManage?: boolean;
  /** Presente em GET /users: se o perfil ativo pode liberar este autocadastro */
  canApprove?: boolean;
}

export interface Profile extends UserRecord {
  cep?: string | null;
  endereco?: string | null;
  numero?: string | null;
  bairro?: string | null;
}

/** Vínculo de coordenação: usuário ↔ curso (API: /solicitantes) */
export interface Solicitant {
  id: number;
  userId: number;
  courseId: number;
  user?: UserRecord | null;
  course?: Course | null;
}

export interface ReportSummary {
  id: number;
  status: ReportStatus;
  prazoLimite: string;
}

export interface SolicitationDetail {
  id: number;
  agentId: number;
  /** Saída e retorno deste agente (cada um pode ter datas e diárias diferentes) */
  dataIda?: string;
  dataVolta?: string;
  agent?: UserRecord | null;
  projectId: number;
  project?: Project | null;
  dailyRateTypeId: number;
  dailyRateType?: DailyRateType | null;
  objectiveId: number;
  objective?: Objective | null;
  meioTransporte?: TransportType | null;
  tipoViagem?: TravelType | null;
  tipoVeiculo?: VehicleType | null;
  condutor?: string | null;
  placaVeiculo?: string | null;
  qtdDiarias: Decimalish;
  bilhete?: string | null;
  valorDiaria?: Decimalish;
  report?: ReportSummary | null;
}

/** Autor de uma ação registrada na trilha de auditoria */
export type HistoryAuthor = Pick<UserRecord, "id" | "firstName" | "lastName" | "nomeSocial"> | null;

/** Tipos de erro marcados numa devolução */
export interface HistoryError {
  tipoErro: Pick<TipoErro, "id" | "nome" | "orientacao">;
}

export interface FieldChange {
  campo: string;
  de: string;
  para: string;
}

export interface SolicitationHistoryEntry {
  id: number;
  data: string;
  acao: string;
  deStatus?: SolicitationStatus | null;
  paraStatus: SolicitationStatus;
  observacao?: string | null;
  alteracoes?: FieldChange[] | null;
  erros?: HistoryError[];
  user?: HistoryAuthor;
}

export interface Solicitation {
  id: number;
  createdAt?: string;
  status: SolicitationStatus;
  motivoSolicitacao: string;
  origem: string;
  destino: string;
  dataIda: string;
  dataVolta: string;
  observacaoDevolucao?: string | null;
  requesterId: number;
  courseId?: number | null;
  course?: Course | null;
  requester?: UserRecord | null;
  details?: SolicitationDetail[];
  history?: SolicitationHistoryEntry[];
}

export interface ReportHistoryEntry {
  id: number;
  acao: string;
  data: string;
  observacao?: string | null;
  erros?: HistoryError[];
  user?: HistoryAuthor;
}

export interface TravelReport {
  id: number;
  status: ReportStatus;
  prazoLimite: string;
  atividadesRealizadas?: string | null;
  comprovanteUrl?: string | null;
  history: ReportHistoryEntry[];
  detail: {
    agentId: number;
    dataIda: string;
    dataVolta: string;
    qtdDiarias: Decimalish;
    valorDiaria: Decimalish;
    agent: Pick<UserRecord, "id" | "firstName" | "lastName" | "nomeSocial" | "email">;
    project?: Pick<Project, "id" | "nomeDoProjeto" | "numTed"> | null;
    solicitation: Pick<
      Solicitation,
      "id" | "status" | "destino" | "origem" | "dataIda" | "dataVolta" | "requesterId" | "courseId" | "course"
    >;
  };
}

/** GET /indicadores/erros */
export interface ErrorIndicators {
  totalDevolucoes: number;
  porEtapa: { etapa: string; total: number }[];
  porTipo: (Pick<TipoErro, "id" | "nome" | "aplicaA"> & { solicitacoes: number; relatorios: number; total: number })[];
}

/** GET /erros-frequentes */
export type FrequentError = Pick<TipoErro, "id" | "nome" | "aplicaA" | "orientacao"> & { ocorrencias: number };

/** Formato de erro devolvido pela API ({ error: "mensagem" }). */
export interface ApiErrorBody {
  error?: string;
}
