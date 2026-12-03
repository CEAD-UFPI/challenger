import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";
import type { ReportStatus, SolicitationStatus } from "../../types";

export type BadgeTone = "neutral" | "brand" | "info" | "warning" | "attention" | "danger" | "success" | "muted";

const tones: Record<BadgeTone, { box: string; dot: string }> = {
  neutral: { box: "bg-ink-100 text-ink-700 ring-ink-200", dot: "bg-ink-500" },
  muted: { box: "bg-ink-50 text-ink-600 ring-ink-200", dot: "bg-ink-400" },
  brand: { box: "bg-brand-50 text-brand-800 ring-brand-200", dot: "bg-brand-600" },
  info: { box: "bg-sky-50 text-sky-800 ring-sky-200", dot: "bg-sky-600" },
  warning: { box: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500" },
  attention: { box: "bg-orange-50 text-orange-800 ring-orange-200", dot: "bg-orange-600" },
  danger: { box: "bg-red-50 text-red-800 ring-red-200", dot: "bg-red-600" },
  success: { box: "bg-emerald-50 text-emerald-800 ring-emerald-200", dot: "bg-emerald-600" },
};

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  /** Mostra um ponto colorido antes do texto. */
  dot?: boolean;
}

export function Badge({ tone = "neutral", dot, className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset",
        tones[tone].box,
        className,
      )}
      {...props}>
      {dot && <span className={cn("h-1.5 w-1.5 rounded-full", tones[tone].dot)} aria-hidden />}
      {children}
    </span>
  );
}

export const SOLICITATION_STATUS: Record<SolicitationStatus, { label: string; tone: BadgeTone }> = {
  RASCUNHO: { label: "Rascunho", tone: "neutral" },
  AGUARDANDO_DIRECAO: { label: "Aguardando Direção", tone: "warning" },
  PENDENTE_CORRECAO: { label: "Devolvida à coordenação", tone: "danger" },
  AGUARDANDO_FINANCEIRO: { label: "Aguardando Financeiro", tone: "attention" },
  APROVADA: { label: "Aprovada", tone: "info" },
  CONCLUIDA: { label: "Concluída", tone: "success" },
  EXCLUIDA: { label: "Excluída", tone: "muted" },
};

export const REPORT_STATUS: Record<ReportStatus, { label: string; tone: BadgeTone }> = {
  ABERTO: { label: "Aguardando envio", tone: "warning" },
  ENVIADO: { label: "Aguardando coordenação", tone: "info" },
  EM_CORRECAO: { label: "Correção · coordenação", tone: "danger" },
  CONFERIDO_COORDENACAO: { label: "Aguardando FADEX", tone: "brand" },
  EM_CORRECAO_FADEX: { label: "Correção · FADEX", tone: "danger" },
  APROVADO: { label: "Conferido pela FADEX", tone: "success" },
  ARQUIVADO: { label: "Arquivado", tone: "muted" },
};

interface StatusBadgeProps {
  status: string | null | undefined;
  /** "solicitation" (padrão) ou "report" (prestação de contas). */
  kind?: "solicitation" | "report";
  /** Para relatórios: sobrepõe o status com "Atrasado". */
  overdue?: boolean;
  className?: string;
}

/** Converte o status vindo da API em rótulo legível e cor. */
export function StatusBadge({ status, kind = "solicitation", overdue, className }: StatusBadgeProps) {
  if (overdue) {
    return (
      <Badge tone="danger" dot className={className}>
        Atrasado
      </Badge>
    );
  }
  const map: Record<string, { label: string; tone: BadgeTone }> =
    kind === "report" ? REPORT_STATUS : SOLICITATION_STATUS;
  const entry = status ? map[status] : undefined;
  return (
    <Badge tone={entry?.tone ?? "neutral"} dot className={className}>
      {entry?.label ?? status?.replace(/_/g, " ") ?? "—"}
    </Badge>
  );
}
