import { ChevronDown, HelpCircle, Lightbulb } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Alert, Badge, Card, EmptyState, LoadingBlock, PageHeader } from "../components/ui";
import { APLICA_A } from "../lib/erros";
import { apiError, cn } from "../lib/utils";
import api from "../services/api";
import type { FrequentError } from "../types";

type Filtro = "TODOS" | "SOLICITACAO" | "RELATORIO";

const FILTROS: { value: Filtro; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "SOLICITACAO", label: "Solicitações" },
  { value: "RELATORIO", label: "Relatórios" },
];

const nf = new Intl.NumberFormat("pt-BR");

function Item({ item, rank }: { item: FrequentError; rank: number }) {
  const [open, setOpen] = useState(rank === 1);
  const panelId = useId();
  const aplica = APLICA_A[item.aplicaA];
  return (
    <li>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-ink-25 focus-visible:bg-ink-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 sm:px-6">
          <span className="tabular mt-0.5 w-6 shrink-0 text-sm font-semibold text-ink-500">{rank}.</span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium text-ink-900">{item.nome}</span>
            <span className="mt-1.5 flex flex-wrap items-center gap-2">
              <Badge tone={aplica?.tone ?? "neutral"}>{aplica?.label ?? item.aplicaA}</Badge>
              <span className="tabular text-xs text-ink-500">
                {item.ocorrencias === 1 ? "1 ocorrência" : `${nf.format(item.ocorrencias)} ocorrências`}
              </span>
            </span>
          </span>
          <ChevronDown
            size={18}
            aria-hidden
            className={cn("mt-0.5 shrink-0 text-ink-500 transition-transform", open && "rotate-180")}
          />
        </button>
      </h3>
      <div id={panelId} hidden={!open} className="px-5 pb-5 pl-14 sm:px-6 sm:pl-[3.75rem]">
        <div className="rounded-lg border border-brand-100 bg-brand-50/60 p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-brand-800">
            <Lightbulb size={14} aria-hidden /> Como corrigir
          </p>
          {item.orientacao ? (
            <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-800">{item.orientacao}</p>
          ) : (
            <p className="mt-1.5 text-sm italic text-ink-600">
              Ainda não há orientação cadastrada para este erro. Em caso de dúvida, procure a coordenação do curso.
            </p>
          )}
        </div>
      </div>
    </li>
  );
}

export default function ErrosFrequentes() {
  const [items, setItems] = useState<FrequentError[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("TODOS");

  useEffect(() => {
    api
      .get<FrequentError[]>("/erros-frequentes")
      .then((r) => setItems(r.data))
      .catch((e) => setError(apiError(e, "Não foi possível carregar os erros frequentes.")))
      .finally(() => setLoading(false));
  }, []);

  const visible =
    filtro === "TODOS" ? items : items.filter((i) => i.aplicaA === filtro || i.aplicaA === "AMBOS");

  return (
    <>
      <PageHeader
        eyebrow="Ajuda"
        title="Erros frequentes"
        description="Os motivos mais comuns de devolução de solicitações e relatórios, e como evitá-los."
        icon={<HelpCircle size={22} />}
      />

      <Alert tone="info" className="mb-6">
        Quando uma solicitação ou um relatório é devolvido, quem conferiu marca o tipo de erro encontrado. A lista
        abaixo reúne os erros mais registrados, do mais ao menos frequente. Revise estes pontos antes de enviar: assim
        o processo segue sem devoluções e o pagamento sai mais rápido.
      </Alert>

      <div role="group" aria-label="Filtrar por tipo de documento" className="mb-4 flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filtro === f.value}
            onClick={() => setFiltro(f.value)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ring-inset transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
              filtro === f.value
                ? "bg-brand-700 text-white ring-brand-700"
                : "bg-white text-ink-700 ring-ink-200 hover:bg-ink-50",
            )}>
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingBlock />
      ) : error ? (
        <Alert tone="danger">{error}</Alert>
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={<HelpCircle size={22} />}
            title="Nenhum erro registrado até agora."
            description="Quando houver devoluções, os motivos mais comuns aparecerão aqui."
          />
        </Card>
      ) : (
        <Card>
          <ol className="divide-y divide-ink-100">
            {visible.map((item, i) => (
              <Item key={item.id} item={item} rank={i + 1} />
            ))}
          </ol>
        </Card>
      )}
    </>
  );
}
