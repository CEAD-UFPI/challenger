import { Prisma } from "@prisma/client";

// Projeções de usuário: cada tela recebe só os dados de que precisa (LGPD).

// Identificação básica — visível para quem compartilha um fluxo com o usuário
export const userSummarySelect = {
  id: true,
  firstName: true,
  lastName: true,
  nomeSocial: true,
  username: true,
  email: true,
  roles: true,
  status: true,
  courseId: true,
  course: { select: { id: true, nome: true } },
  cargoId: true,
  cargo: { select: { id: true, nome: true, qualquerCurso: true } },
} satisfies Prisma.UserSelect;

// Dados para pagamento — apenas para quem processa a viagem (Direção, Financeiro, FADEX, Admin)
export const userPaymentSelect = {
  ...userSummarySelect,
  cpf: true,
  bankId: true,
  banco: true,
  agencia: true,
  conta: true,
  tipoConta: true,
} satisfies Prisma.UserSelect;

// Cadastro completo (sem hash de senha nem versão de sessão) — o próprio usuário e quem o gerencia
export const userDetailSelect = {
  ...userPaymentSelect,
  liberadoEm: true,
  liberadoPor: { select: { id: true, firstName: true, lastName: true, nomeSocial: true } },
  rg: true,
  orgaoExpeditor: true,
  dataNascimento: true,
  genero: true,
  mae: true,
  pai: true,
  telefone: true,
  celular: true,
  cep: true,
  endereco: true,
  numero: true,
  bairro: true,
  cidade: true,
  estado: true,
  titulacao: true,
  funcao: true,
  xUsername: true,
  linkedinUsername: true,
  profileImage: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type UserSummary = Prisma.UserGetPayload<{ select: typeof userSummarySelect }>;
