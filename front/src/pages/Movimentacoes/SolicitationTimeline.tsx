import {
  Ban,
  CheckCircle2,
  FileEdit,
  FilePlus2,
  RotateCcw,
  Send,
  Undo2,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "../../components/ui";
import { cn, formatDateTime, personName } from "../../lib/utils";
import type { FieldChange, HistoryAuthor, HistoryError } from "../../types";

export interface TimelineEntry {
  id: number;
  data: string;
  acao: string;
  observacao?: string | null;
  alteracoes?: FieldChange[] | null;
  erros?: HistoryError[];
  user?: HistoryAuthor;
}

const OK = "bg-emerald-50 text-emerald-800";
const BACK = "bg-red-50 text-red-800";
const INFO = "bg-brand-50 text-brand-800";
const MUTED = "bg-ink-100 text-ink-700";

const ACTIONS: Record<string, { label: string; icon: ReactNode; tone: string }> = {
  // Solicitação
  CRIADA: { label: "Solicitação criada", icon: <FilePlus2 size={14} />, tone: INFO },
  ALTERADA: { label: "Alterada pela coordenação", icon: <FileEdit size={14} />, tone: INFO },
  DEVOLVIDA_DIRECAO: { label: "Devolvida pela Direção", icon: <Undo2 size={14} />, tone: BACK },
  CORRIGIDA: { label: "Corrigida pela coordenação", icon: <RotateCcw size={14} />, tone: INFO },
  AUTORIZADA_DIRECAO: { label: "Aval da Direção", icon: <CheckCircle2 size={14} />, tone: OK },
  DEVOLVIDA_FINANCEIRO: { label: "Devolvida pelo Financeiro", icon: <Undo2 size={14} />, tone: BACK },
  APROVADA_FINANCEIRO: { label: "Aprovada pelo Financeiro", icon: <CheckCircle2 size={14} />, tone: OK },
  CONCLUIDA: { label: "Concluída", icon: <CheckCircle2 size={14} />, tone: OK },
  EXCLUIDA: { label: "Excluída", icon: <Ban size={14} />, tone: MUTED },
  // Registros de versões anteriores
  APROVADA: { label: "Aprovada", icon: <CheckCircle2 size={14} />, tone: OK },
  DEVOLVIDA: { label: "Devolvida para correção", icon: <Undo2 size={14} />, tone: BACK },
  REENVIADA: { label: "Corrigida e reenviada", icon: <RotateCcw size={14} />, tone: INFO },
  PAGA: { label: "Pagamento registrado", icon: <Wallet size={14} />, tone: OK },
  CANCELADA: { label: "Cancelada", icon: <Ban size={14} />, tone: MUTED },
  // Relatório de viagem
  ENVIADO: { label: "Documentos enviados", icon: <Send size={14} />, tone: INFO },
  REENVIADO: { label: "Documentos reenviados", icon: <Send size={14} />, tone: INFO },
  DEVOLVIDO_COORDENACAO: { label: "Devolvido pela coordenação", icon: <Undo2 size={14} />, tone: BACK },
  CONFERIDO_COORDENACAO: { label: "Ok da coordenação", icon: <CheckCircle2 size={14} />, tone: OK },
  DEVOLVIDO_FADEX: { label: "Devolvido pela FADEX", icon: <Undo2 size={14} />, tone: BACK },
  APROVADO_FADEX: { label: "Ok da FADEX", icon: <CheckCircle2 size={14} />, tone: OK },
  APROVADO: { label: "Aprovado", icon: <CheckCircle2 size={14} />, tone: OK },
  DEVOLVIDO: { label: "Devolvido para correção", icon: <Undo2 size={14} />, tone: BACK },
};

// Linha do tempo da trilha de auditoria: o quê, quem, quando, por quê e o que mudou
export function SolicitationTimeline({ history }: { history: TimelineEntry[] }) {
  return (
    <ol className="relative space-y-5 border-l border-ink-200 pl-6">
      {history.map((h) => {
        const meta = ACTIONS[h.acao] ?? { label: h.acao, icon: <CheckCircle2 size={14} />, tone: MUTED };
        return (
          <li key={h.id} className="relative">
            <span
              aria-hidden
              className={cn(
                "absolute -left-[37px] flex h-7 w-7 items-center justify-center rounded-full ring-4 ring-white",
                meta.tone,
              )}>
              {meta.icon}
            </span>
            <p className="text-sm font-semibold text-ink-900">{meta.label}</p>
            <p className="tabular text-xs text-ink-500">
              {formatDateTime(h.data)}
              {h.user ? ` · ${personName(h.user)}` : ""}
            </p>
            {!!h.erros?.length && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {h.erros.map((e) => (
                  <Badge key={e.tipoErro.id} tone="danger">
                    {e.tipoErro.nome}
                  </Badge>
                ))}
              </div>
            )}
            {h.observacao && (
              <p className="mt-1.5 whitespace-pre-wrap rounded-md bg-ink-50 px-3 py-2 text-sm text-ink-700">
                {h.observacao}
              </p>
            )}
            {!!h.alteracoes?.length && (
              <div className="mt-2 overflow-x-auto rounded-md border border-ink-200">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">Campos alterados</caption>
                  <thead className="bg-ink-50 text-ink-600">
                    <tr>
                      <th className="px-2.5 py-1.5 font-medium">Campo</th>
                      <th className="px-2.5 py-1.5 font-medium">Antes</th>
                      <th className="px-2.5 py-1.5 font-medium">Depois</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {h.alteracoes.map((a) => (
                      <tr key={a.campo}>
                        <td className="px-2.5 py-1.5 font-medium text-ink-800">{a.campo}</td>
                        <td className="px-2.5 py-1.5 text-ink-500 line-through decoration-ink-300">{a.de}</td>
                        <td className="px-2.5 py-1.5 text-ink-900">{a.para}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
