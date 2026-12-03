import { Ban, CheckCircle2, Eye, Landmark, Pencil, Plane, Plus, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { isReturnValid, ReturnForm, type ReturnValue } from "../../components/ReturnForm";
import {
  Alert,
  Button,
  Card,
  DescriptionList,
  EmptyState,
  Field,
  LoadingBlock,
  Modal,
  PageHeader,
  StatusBadge,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  Textarea,
  buttonStyles,
  toast,
} from "../../components/ui";
import { can, isTripAuthorized, SOLICITATION_FLOW, solicitationActions, type StepAction } from "../../lib/permissions";
import { apiError, cn, formatCPF, formatCurrency, formatDate, formatDateTime, initials, personName } from "../../lib/utils";
import api from "../../services/api";
import { useAuthStore } from "../../store/authStore";
import type { Solicitation, SolicitationDetail } from "../../types";
import { SolicitationTimeline } from "./SolicitationTimeline";

const TRANSPORT_LABEL: Record<string, string> = { AEREO: "Aéreo", TERRESTRE: "Terrestre", FLUVIAL: "Fluvial" };
const VEHICLE_LABEL: Record<string, string> = { OFICIAL: "Oficial", PROPRIO: "Próprio", ALUGADO: "Alugado", PUBLICO: "Público" };

const unitValue = (d: SolicitationDetail) => Number(d.valorDiaria) || Number(d.dailyRateType?.valor || 0);
const totalValue = (s: Solicitation) => (s.details ?? []).reduce((acc, d) => acc + Number(d.qtdDiarias) * unitValue(d), 0);

const EMPTY_RETURN: ReturnValue = { tipoErroIds: [], descricao: "" };

type Mode = "view" | "reject" | "delete";

export default function Solicitations() {
  const { user, activeRole } = useAuthStore();
  const [items, setItems] = useState<Solicitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Solicitation | null>(null);
  const [mode, setMode] = useState<Mode>("view");
  const [devolucao, setDevolucao] = useState<ReturnValue>(EMPTY_RETURN);
  const [deleteReason, setDeleteReason] = useState("");
  const [processing, setProcessing] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems((await api.get<Solicitation[]>("/solicitacoes")).data);
    } catch (error) {
      toast.error("Erro ao carregar solicitações.", apiError(error, "Tente novamente em instantes."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const actionsFor = useCallback((s: Solicitation) => solicitationActions(s, user, activeRole), [user, activeRole]);
  const needsMe = useCallback(
    (s: Solicitation) => actionsFor(s).length > 0 || (s.status === "PENDENTE_CORRECAO" && can.editSolicitation(s, user, activeRole)),
    [actionsFor, user, activeRole],
  );

  const base = useMemo(() => items.filter((s) => showDeleted || s.status !== "EXCLUIDA"), [items, showDeleted]);
  const actionable = useMemo(() => base.filter(needsMe), [base, needsMe]);
  const visible = onlyMine ? actionable : base;

  const open = (s: Solicitation) => {
    setSelected(s);
    setMode("view");
    setDevolucao(EMPTY_RETURN);
    setDeleteReason("");
  };
  const close = () => setSelected(null);

  const decide = async (step: StepAction) => {
    if (!selected) return;
    if (step.action === "REJECT" && mode !== "reject") return setMode("reject");
    if (step.action === "REJECT" && !isReturnValid(devolucao)) {
      return toast.error("Marque ao menos um tipo de erro e descreva o problema (mín. 5 caracteres).");
    }
    setProcessing(true);
    try {
      await api.patch(`/solicitacoes/${selected.id}/status`, {
        action: step.action,
        ...(step.action === "REJECT" && { reason: devolucao.descricao.trim(), tipoErroIds: devolucao.tipoErroIds }),
      });
      toast.success(step.done, `Solicitação #${selected.id}`);
      close();
      load();
    } catch (error) {
      toast.error("Não foi possível concluir a ação.", apiError(error, "Erro ao processar."));
    } finally {
      setProcessing(false);
    }
  };

  const remove = async () => {
    if (!selected) return;
    if (mode !== "delete") return setMode("delete");
    if (deleteReason.trim().length < 5) return toast.error("Informe o motivo da exclusão (mín. 5 caracteres).");
    setProcessing(true);
    try {
      await api.delete(`/solicitacoes/${selected.id}`, { data: { motivo: deleteReason.trim() } });
      toast.success("Solicitação excluída.", "O registro e o histórico foram preservados.");
      close();
      load();
    } catch (error) {
      toast.error("Não foi possível excluir.", apiError(error, "Erro ao excluir."));
    } finally {
      setProcessing(false);
    }
  };

  const actions = selected ? actionsFor(selected) : [];
  const first = selected?.details?.[0];
  const stage = selected ? SOLICITATION_FLOW[selected.status]?.stage : undefined;
  const canEdit = !!selected && can.editSolicitation(selected, user, activeRole);
  const canDelete = !!selected && can.deleteSolicitation(selected, user, activeRole);

  return (
    <>
      <PageHeader
        eyebrow="Movimentações"
        title="Solicitações de viagem"
        description={
          activeRole === "COORDENACAO"
            ? "Solicitações de diárias do seu curso."
            : "Diárias e passagens das missões institucionais."
        }
        icon={<Plane size={22} />}
        actions={
          can.createSolicitation(user, activeRole) && (
            <Link to="/app/solicitacoes/nova" className={buttonStyles()}>
              <Plus size={16} aria-hidden /> Nova solicitação
            </Link>
          )
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-5 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtro">
            {[
              { key: false, label: "Todas", count: base.length },
              { key: true, label: "Requer minha ação", count: actionable.length },
            ].map((f) => (
              <button
                key={String(f.key)}
                type="button"
                aria-pressed={onlyMine === f.key}
                onClick={() => setOnlyMine(f.key)}
                className={cn(
                  "inline-flex h-8 items-center gap-2 rounded-full px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
                  onlyMine === f.key ? "bg-brand-700 text-white" : "text-ink-700 hover:bg-ink-100",
                )}>
                {f.label}
                <span className={cn("tabular rounded-full px-1.5 text-xs", onlyMine === f.key ? "bg-white/20" : "bg-ink-100 text-ink-600")}>
                  {f.count}
                </span>
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-ink-600">
            <input
              type="checkbox"
              checked={showDeleted}
              onChange={(e) => setShowDeleted(e.target.checked)}
              className="h-4 w-4 rounded border-ink-300 text-brand-700 focus:ring-brand-500"
            />
            Mostrar excluídas
          </label>
        </div>

        {loading ? (
          <LoadingBlock />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<Plane size={22} />}
            title={onlyMine ? "Nada aguardando você." : "Nenhuma solicitação encontrada."}
            description={onlyMine ? "Todas as solicitações na sua etapa já foram tratadas." : undefined}
          />
        ) : (
          <>
            <ul className="divide-y divide-ink-100 md:hidden">
              {visible.map((s) => (
                <li key={s.id} className="px-5 py-4">
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <span className="tabular text-sm font-semibold text-ink-500">#{s.id}</span>
                    <StatusBadge status={s.status} />
                  </div>
                  <p className="font-medium text-ink-900">
                    {s.origem} <span className="text-ink-400">→</span> {s.destino}
                  </p>
                  <p className="tabular mt-0.5 text-sm text-ink-600">
                    {formatDate(s.dataIda)} – {formatDate(s.dataVolta)}
                  </p>
                  {s.course && <p className="mt-0.5 text-xs text-ink-500">{s.course.nome}</p>}
                  <Button
                    className="mt-3"
                    variant={needsMe(s) ? "primary" : "outline"}
                    size="sm"
                    onClick={() => open(s)}
                    icon={<Eye size={15} />}>
                    {needsMe(s) ? "Analisar" : "Detalhes"}
                  </Button>
                </li>
              ))}
            </ul>
            <Table className="hidden md:table">
              <THead>
                <tr>
                  <TH>Nº</TH>
                  <TH>Período</TH>
                  <TH>Rota</TH>
                  <TH>Curso / projeto</TH>
                  <TH>Status</TH>
                  <TH className="text-right">
                    <span className="sr-only">Ações</span>
                  </TH>
                </tr>
              </THead>
              <TBody>
                {visible.map((s) => (
                  <TR key={s.id}>
                    <TD className="tabular font-semibold text-ink-500">#{s.id}</TD>
                    <TD className="tabular whitespace-nowrap">
                      {formatDate(s.dataIda)}
                      <span className="text-ink-400"> – </span>
                      {formatDate(s.dataVolta)}
                    </TD>
                    <TD className="min-w-[180px] font-medium text-ink-900">
                      {s.origem} <span className="text-ink-400">→</span> {s.destino}
                    </TD>
                    <TD className="max-w-[220px]">
                      <p className="truncate text-ink-900">{s.course?.nome ?? "—"}</p>
                      <p className="truncate text-xs text-ink-500">{s.details?.[0]?.project?.nomeDoProjeto}</p>
                    </TD>
                    <TD>
                      <StatusBadge status={s.status} />
                    </TD>
                    <TD className="text-right">
                      <Button variant={needsMe(s) ? "outline" : "ghost"} size="sm" onClick={() => open(s)} icon={<Eye size={15} />}>
                        {needsMe(s) ? "Analisar" : "Detalhes"}
                      </Button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </>
        )}
      </Card>

      <Modal
        open={!!selected}
        onClose={close}
        dismissible={!processing}
        size="xl"
        title={selected ? `Solicitação #${selected.id}` : ""}
        description={
          selected && (
            <span className="inline-flex flex-wrap items-center gap-2">
              <StatusBadge status={selected.status} />
              {stage && <span>Etapa: {stage}</span>}
              {selected.createdAt && <span>· Criada em {formatDateTime(selected.createdAt)}</span>}
            </span>
          )
        }
        footer={
          selected &&
          (actions.length > 0 || canEdit || canDelete) && (
            <>
              {mode !== "view" && (
                <Button variant="ghost" disabled={processing} onClick={() => setMode("view")}>
                  Voltar
                </Button>
              )}
              {canDelete && mode !== "reject" && (
                <Button
                  variant={mode === "delete" ? "danger" : "danger-soft"}
                  loading={processing && mode === "delete"}
                  disabled={processing}
                  onClick={remove}
                  icon={<Ban size={16} />}>
                  {mode === "delete" ? "Confirmar exclusão" : "Excluir"}
                </Button>
              )}
              {canEdit && mode === "view" && (
                <Link to={`/app/solicitacoes/${selected.id}/editar`} className={buttonStyles()}>
                  <Pencil size={16} aria-hidden /> {selected.status === "PENDENTE_CORRECAO" ? "Corrigir" : "Alterar"}
                </Link>
              )}
              {mode !== "delete" &&
                actions
                  .filter((a) => mode !== "reject" || a.action === "REJECT")
                  .map((a) => (
                    <Button
                      key={a.action}
                      variant={a.action === "REJECT" && mode === "reject" ? "danger" : a.variant}
                      loading={processing}
                      disabled={processing}
                      onClick={() => decide(a)}
                      icon={a.action === "REJECT" ? <Undo2 size={16} /> : <CheckCircle2 size={16} />}>
                      {a.action === "REJECT" && mode === "reject" ? "Confirmar devolução" : a.label}
                    </Button>
                  ))}
            </>
          )
        }>
        {selected && (
          <div className="space-y-7">
            {selected.status === "PENDENTE_CORRECAO" && selected.observacaoDevolucao && (
              <Alert tone="danger" title="Motivo da devolução">
                {selected.observacaoDevolucao}
              </Alert>
            )}

            {mode === "reject" && <ReturnForm alvo="SOLICITACAO" value={devolucao} onChange={setDevolucao} />}

            {mode === "delete" && (
              <Field
                label="Motivo da exclusão"
                required
                hint="A solicitação fica marcada como excluída, com o histórico preservado. Os relatórios são arquivados.">
                <Textarea value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} rows={3} autoFocus />
              </Field>
            )}

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <section>
                <h3 className="eyebrow mb-3">Logística e rota</h3>
                <DescriptionList
                  className="sm:grid-cols-1"
                  items={[
                    { label: "Rota (polos)", value: `${selected.origem} → ${selected.destino}` },
                    {
                      label: "Período total",
                      value: `${formatDateTime(selected.dataIda)} até ${formatDateTime(selected.dataVolta)}`,
                    },
                    {
                      label: "Transporte",
                      value: first?.meioTransporte
                        ? `${TRANSPORT_LABEL[first.meioTransporte] ?? first.meioTransporte}${
                            first.tipoVeiculo ? ` · veículo ${VEHICLE_LABEL[first.tipoVeiculo] ?? first.tipoVeiculo}` : ""
                          }${first.tipoViagem ? ` · ${first.tipoViagem === "NACIONAL" ? "Nacional" : "Internacional"}` : ""}`
                        : "—",
                    },
                    ...(first?.condutor ? [{ label: "Condutor / placa", value: `${first.condutor} · ${first.placaVeiculo || "—"}` }] : []),
                    ...(first?.bilhete ? [{ label: "Bilhete", value: first.bilhete }] : []),
                  ]}
                />
              </section>
              <section>
                <h3 className="eyebrow mb-3">Financeiro e orçamento</h3>
                <DescriptionList
                  className="sm:grid-cols-1"
                  items={[
                    { label: "Curso", value: selected.course?.nome ?? "—" },
                    {
                      label: "Projeto",
                      value: (
                        <>
                          {first?.project?.nomeDoProjeto || "—"}
                          {first?.project?.numTed && <span className="tabular ml-2 text-ink-500">TED {first.project.numTed}</span>}
                        </>
                      ),
                    },
                    {
                      label: "Valor total estimado",
                      value: <span className="tabular font-display text-lg font-semibold text-ink-950">{formatCurrency(totalValue(selected))}</span>,
                    },
                  ]}
                />
              </section>
            </div>

            <section>
              <h3 className="eyebrow mb-3">Objetivo e justificativa</h3>
              <div className="rounded-lg border border-ink-200 bg-ink-25 p-4">
                <p className="text-sm font-semibold text-ink-900">{first?.objective?.objetivo || "—"}</p>
                <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed text-ink-700">{selected.motivoSolicitacao}</p>
              </div>
            </section>

            <section>
              <h3 className="eyebrow mb-3">Agentes ({selected.details?.length ?? 0})</h3>
              <ul className="divide-y divide-ink-100 rounded-lg border border-ink-200">
                {selected.details?.map((d) => (
                  <li key={d.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                    <div className="flex items-center gap-3">
                      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-800">
                        {initials(personName(d.agent))}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-ink-900">
                          {personName(d.agent)}
                          {d.agent?.cargo && <span className="ml-2 text-xs font-normal text-ink-500">{d.agent.cargo.nome}</span>}
                        </p>
                        {d.dataIda && d.dataVolta && (
                          <p className="tabular text-xs text-ink-700">
                            {formatDateTime(d.dataIda)} → {formatDateTime(d.dataVolta)}
                          </p>
                        )}
                        <p className="tabular text-xs text-ink-500">
                          {d.agent?.cpf && <>CPF {formatCPF(d.agent.cpf)} · </>}
                          {d.dailyRateType?.nome ?? "—"} · {Number(d.qtdDiarias).toLocaleString("pt-BR")} diária(s) ·{" "}
                          {formatCurrency(Number(d.qtdDiarias) * unitValue(d))}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {/* Relatório só existe para o agente depois do aval final do Financeiro */}
                      {d.report && isTripAuthorized(selected.status) && <StatusBadge kind="report" status={d.report.status} />}
                      {d.agent && "conta" in d.agent && (
                        <div className="flex items-start gap-2.5 rounded-md bg-ink-50 px-3 py-2 text-xs text-ink-700">
                          <Landmark size={15} className="mt-0.5 shrink-0 text-ink-500" aria-hidden />
                          <div className="tabular">
                            <p className="font-medium text-ink-900">{d.agent.banco?.nome || "Banco não informado"}</p>
                            <p>
                              Ag. {d.agent.agencia || "—"} · CC {d.agent.conta || "—"}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {!!selected.history?.length && (
              <section>
                <h3 className="eyebrow mb-3">Histórico</h3>
                <SolicitationTimeline history={selected.history} />
              </section>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
