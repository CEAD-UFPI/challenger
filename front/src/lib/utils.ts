import { isAxiosError } from "axios";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ApiErrorBody, Decimalish, UserRecord } from "../types";

/** Combina classes condicionais e resolve conflitos do Tailwind. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Extrai a mensagem de erro devolvida pela API, com um texto padrão. */
export function apiError(err: unknown, fallback: string): string {
  if (isAxiosError<ApiErrorBody>(err)) return err.response?.data?.error || fallback;
  return fallback;
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const formatCurrency = (value: Decimalish | null | undefined) => brl.format(Number(value ?? 0));

/** Data e hora local (ex.: datas de viagem). */
export const formatDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

/** Datas "puras" (salvas como meia-noite UTC) não devem sofrer ajuste de fuso. */
export const formatDateOnly = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" }) : "—";

export const formatDateTime = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

export const formatCPF = (cpf: string | null | undefined) =>
  cpf ? cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4") : "—";

/** Nome de exibição: nome social tem prioridade sobre o civil. */
export const personName = (u: Pick<UserRecord, "firstName" | "lastName" | "nomeSocial"> | null | undefined) => {
  if (!u) return "—";
  return u.nomeSocial || [u.firstName, u.lastName].filter(Boolean).join(" ") || "—";
};

export const initials = (name: string | null | undefined) =>
  (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "?";

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administração",
  FINANCEIRO: "Financeiro",
  COORDENACAO: "Coordenação",
  DIRECAO: "Direção",
  FADEX: "FADEX",
  AGENTE: "Agente",
};

export const roleLabel = (role: string | null | undefined) => (role ? (ROLE_LABELS[role] ?? role) : "—");

/** Rola a área de conteúdo (o <main> do Layout tem rolagem própria) para o topo. */
// Mesma política do backend: 8+ caracteres, com letras e números
export const PASSWORD_HINT = "Use ao menos 8 caracteres, com letras e números.";
export const passwordProblem = (pw: string): string | null => {
  if (pw.length < 8) return "A senha deve ter ao menos 8 caracteres.";
  if (pw.length > 72) return "A senha deve ter no máximo 72 caracteres.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "A senha deve conter letras e números.";
  return null;
};

export const scrollToTop = () => {
  document.getElementById("conteudo")?.scrollTo({ top: 0, behavior: "smooth" });
  window.scrollTo({ top: 0, behavior: "smooth" });
};

// Dígitos verificadores do CPF
export const validateCPF = (raw: string) => {
  const cpf = raw.replace(/[^\d]+/g, "");
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  let add = 0;
  for (let i = 0; i < 9; i++) add += parseInt(cpf.charAt(i)) * (10 - i);
  let rev = 11 - (add % 11);
  if (rev === 10 || rev === 11) rev = 0;
  if (rev !== parseInt(cpf.charAt(9))) return false;
  add = 0;
  for (let i = 0; i < 10; i++) add += parseInt(cpf.charAt(i)) * (11 - i);
  rev = 11 - (add % 11);
  if (rev === 10 || rev === 11) rev = 0;
  return rev === parseInt(cpf.charAt(10));
};

export const maskCPF = (raw: string) => {
  const v = raw.replace(/\D/g, "").slice(0, 11);
  if (v.length > 9) return v.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, "$1.$2.$3-$4");
  if (v.length > 6) return v.replace(/(\d{3})(\d{3})(\d{1,3})/, "$1.$2.$3");
  if (v.length > 3) return v.replace(/(\d{3})(\d{1,3})/, "$1.$2");
  return v;
};
