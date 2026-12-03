import { BarChart3, RotateCcw, Table2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  PageHeader,
  Select,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "../components/ui";
import { APLICA_A } from "../lib/erros";
import { apiError } from "../lib/utils";
import api from "../services/api";
import { useAuthStore } from "../store/authStore";
import type { Course, ErrorIndicators } from "../types";

// Paleta validada (dataviz/validate_palette.js, superfície #ffffff): azul × ocre passam
// em croma, separação para daltonismo (ΔE ≥ 20) e contraste ≥ 3:1.
const SERIES = {
  solicitacoes: { label: "Solicitações", color: "#257de0" },
  relatorios: { label: "Relatórios", color: "#c8801f" },
} as const;
// Série única (por etapa): um só tom, da cor institucional
const SINGLE = "#225f6a";

const ETAPAS = ["Coordenação", "Direção", "Financeiro", "FADEX"];

const toInput = (d: Date) => {
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
};
const startOfYear = () => toInput(new Date(new Date().getFullYear(), 0, 1));
const today = () => toInput(new Date());
const nf = new Intl.NumberFormat("pt-BR");

export default function IndicadoresErros() {
  const { activeRole } = useAuthStore();
  const isCoord = activeRole === "COORDENACAO";
  const [de, setDe] = useState(startOfYear);
  const [ate, setAte] = useState(today);
  const [cursoId, setCursoId] = useState("");
  const [courses, setCourses] = useState<Course[]>([]);
  const [data, setData] = useState<ErrorIndicators | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showTable, setShowTable] = useState(false);

  useEffect(() => {
    if (isCoord) return;
    api
      .get<Course[]>("/cursos")
      .then((r) => setCourses(r.data))
      .catch(() => setCourses([]));
  }, [isCoord]);

  const rangeInvalid = !!de && !!ate && de > ate;

  useEffect(() => {
    if (rangeInvalid) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    const params: Record<string, string> = {};
    if (de) params.de = de;
    if (ate) params.ate = ate;
    if (!isCoord && cursoId) params.cursoId = cursoId;
    api
      .get<ErrorIndicators>("/indicadores/erros", { params })
      .then((r) => !cancelled && setData(r.data))
      .catch((e) => !cancelled && setError(apiError(e, "Não foi possível carregar os indicadores.")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [de, ate, cursoId, isCoord, rangeInvalid]);

  const etapas = useMemo(() => {
    const map = new Map((data?.porEtapa ?? []).map((e) => [e.etapa, e.total]));
    const known = ETAPAS.map((etapa) => ({ etapa, total: map.get(etapa) ?? 0 }));
    const extra = (data?.porEtapa ?? []).filter((e) => !ETAPAS.includes(e.etapa));
    return [...known, ...extra];
  }, [data]);

  const tipos = useMemo(() => (data?.porTipo ?? []).filter((t) => t.total > 0), [data]);
  const maxEtapa = Math.max(1, ...etapas.map((e) => e.total));
  const maxTipo = Math.max(1, ...tipos.map((t) => t.total));
  const empty = !!data && data.totalDevolucoes === 0 && tipos.length === 0;

  const resetFilters = () => {
    setDe(startOfYear());
    setAte(today());
    setCursoId("");
  };

  return (
    <>
      <PageHeader
        eyebrow="Acompanhamento"
        title="Indicadores de erros"
        description={
          isCoord
            ? "Devoluções de solicitações e relatórios do seu curso, por etapa e por tipo de erro."
            : "Devoluções de solicitações e relatórios, por etapa e por tipo de erro."
        }
        icon={<BarChart3 size={22} />}
      />

      <Card className="mb-6">
        <CardBody>
          <form
            className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end"
            onSubmit={(e) => e.preventDefault()}
            aria-label="Filtros dos indicadores">
            <Field label="De" className="sm:w-44" error={rangeInvalid ? "Data inicial após a final." : undefined}>
              <Input type="date" value={de} max={ate || undefined} onChange={(e) => setDe(e.target.value)} />
            </Field>
            <Field label="Até" className="sm:w-44">
              <Input type="date" value={ate} min={de || undefined} onChange={(e) => setAte(e.target.value)} />
            </Field>
            {!isCoord && (
              <Field label="Curso" className="sm:w-72">
                <Select value={cursoId} onChange={(e) => setCursoId(e.target.value)}>
                  <option value="">Todos os cursos</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Button variant="ghost" onClick={resetFilters} icon={<RotateCcw size={15} />} className="sm:mb-0">
              Limpar filtros
            </Button>
          </form>
        </CardBody>
      </Card>

      {error ? (
        <Alert tone="danger">{error}</Alert>
      ) : loading && !data ? (
        <LoadingBlock />
      ) : !data || empty ? (
        <Card>
          <EmptyState
            icon={<BarChart3 size={22} />}
            title="Nenhuma devolução no período."
            description="Ajuste o período ou o curso para ver outros resultados."
          />
        </Card>
      ) : (
        <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={loading}>
          <div className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* KPI */}
            <Card>
              <CardBody className="flex h-full flex-col justify-center">
                <p className="text-sm font-medium text-ink-600">Total de devoluções</p>
                <p className="tabular mt-1 font-display text-4xl font-semibold text-ink-950">
                  {nf.format(data.totalDevolucoes)}
                </p>
                <p className="mt-1 text-xs text-ink-500">Solicitações e relatórios devolvidos no período.</p>
              </CardBody>
            </Card>

            {/* Por etapa */}
            <Card className="lg:col-span-2">
              <CardHeader title="Devoluções por etapa" description="Em qual etapa do fluxo a devolução ocorreu." />
              <CardBody>
                <ul className="space-y-3">
                  {etapas.map((e) => (
                    <li
                      key={e.etapa}
                      className="grid grid-cols-[7rem_1fr] items-center gap-3 sm:grid-cols-[8rem_1fr]"
                      title={`${e.etapa}: ${nf.format(e.total)} devolução(ões)`}>
                      <span className="truncate text-sm text-ink-700">{e.etapa}</span>
                      <div className="flex items-center gap-2">
                        <div
                          className="h-5 rounded-r"
                          style={{
                            width: `${(e.total / maxEtapa) * 85}%`,
                            minWidth: e.total > 0 ? 4 : 0,
                            backgroundColor: SINGLE,
                          }}
                          aria-hidden
                        />
                        <span className="tabular text-sm font-semibold text-ink-900">
                          {nf.format(e.total)}
                          <span className="sr-only"> devolução(ões) na etapa {e.etapa}</span>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          </div>

          {/* Por tipo */}
          <Card>
            <CardHeader
              title="Erros mais frequentes"
              description="Tipos de erro marcados nas devoluções, do mais ao menos frequente."
              actions={
                tipos.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    icon={showTable ? <BarChart3 size={15} /> : <Table2 size={15} />}
                    onClick={() => setShowTable((v) => !v)}
                    aria-pressed={showTable}>
                    {showTable ? "Ver gráfico" : "Ver tabela"}
                  </Button>
                )
              }
            />
            {tipos.length === 0 ? (
              <EmptyState title="Nenhum tipo de erro foi marcado nas devoluções do período." />
            ) : showTable ? (
              <Table>
                <THead>
                  <tr>
                    <TH>Tipo de erro</TH>
                    <TH>Aplica-se a</TH>
                    <TH className="text-right">Solicitações</TH>
                    <TH className="text-right">Relatórios</TH>
                    <TH className="text-right">Total</TH>
                  </tr>
                </THead>
                <TBody>
                  {tipos.map((t) => (
                    <TR key={t.id}>
                      <TD className="font-medium text-ink-900">{t.nome}</TD>
                      <TD>
                        <Badge tone={APLICA_A[t.aplicaA]?.tone ?? "neutral"}>
                          {APLICA_A[t.aplicaA]?.label ?? t.aplicaA}
                        </Badge>
                      </TD>
                      <TD className="tabular text-right">{nf.format(t.solicitacoes)}</TD>
                      <TD className="tabular text-right">{nf.format(t.relatorios)}</TD>
                      <TD className="tabular text-right font-semibold text-ink-900">{nf.format(t.total)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : (
              <CardBody>
                <div className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-700" aria-hidden>
                  {Object.values(SERIES).map((s) => (
                    <span key={s.label} className="inline-flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
                      {s.label}
                    </span>
                  ))}
                </div>
                <ol className="space-y-4">
                  {tipos.map((t, i) => {
                    const desc = `${t.nome}: ${nf.format(t.total)} no total — ${nf.format(t.solicitacoes)} em solicitações e ${nf.format(t.relatorios)} em relatórios`;
                    return (
                      <li key={t.id} title={desc}>
                        <div className="mb-1.5 flex items-baseline justify-between gap-3">
                          <span className="min-w-0 text-sm text-ink-800">
                            <span className="tabular mr-2 text-ink-500">{i + 1}.</span>
                            {t.nome}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div
                            className="flex h-4 gap-[2px]"
                            style={{ width: `${(t.total / maxTipo) * 88}%`, minWidth: 4 }}
                            aria-hidden>
                            {t.solicitacoes > 0 && (
                              <div
                                className="h-full last:rounded-r"
                                style={{ flexGrow: t.solicitacoes, backgroundColor: SERIES.solicitacoes.color }}
                              />
                            )}
                            {t.relatorios > 0 && (
                              <div
                                className="h-full rounded-r"
                                style={{ flexGrow: t.relatorios, backgroundColor: SERIES.relatorios.color }}
                              />
                            )}
                          </div>
                          <span className="tabular text-sm font-semibold text-ink-900">{nf.format(t.total)}</span>
                          <span className="sr-only">{desc}</span>
                        </div>
                        <p className="mt-1 text-xs text-ink-500" aria-hidden>
                          {nf.format(t.solicitacoes)} em solicitações · {nf.format(t.relatorios)} em relatórios
                        </p>
                      </li>
                    );
                  })}
                </ol>
              </CardBody>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
