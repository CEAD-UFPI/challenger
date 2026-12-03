import type { BadgeTone } from "../components/ui";
import type { ErroAplicaA } from "../types";

/** Rótulo e cor de "aplica-se a" dos tipos de erro. */
export const APLICA_A: Record<ErroAplicaA, { label: string; tone: BadgeTone }> = {
  SOLICITACAO: { label: "Solicitação", tone: "info" },
  RELATORIO: { label: "Relatório", tone: "warning" },
  AMBOS: { label: "Solicitação e relatório", tone: "brand" },
};

export const APLICA_A_OPTIONS = (Object.keys(APLICA_A) as ErroAplicaA[]).map((value) => ({
  value,
  label: APLICA_A[value].label,
}));
