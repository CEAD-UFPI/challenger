import { CalendarClock, CheckCircle2, Download, FileCheck, FileText, Undo2, Upload } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { isReturnValid, ReturnForm, type ReturnValue } from "../components/ReturnForm";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  StatusBadge,
  Textarea,
  toast,
} from "../components/ui";
import { can, isTripAuthorized, REPORT_FLOW, reportActions, type StepAction } from "../lib/permissions";
import { apiError, cn, formatCurrency, formatDate, personName } from "../lib/utils";
import api from "../services/api";
import { useAuthStore } from "../store/authStore";
import type { TravelReport } from "../types";
import { SolicitationTimeline } from "./Movimentacoes/SolicitationTimeline";

const MAX_UPLOAD_MB = 10;

const isPending = (r: TravelReport) => ["ABERTO", "EM_CORRECAO", "EM_CORRECAO_FADEX"].includes(r.status);
// O prazo só conta depois do aval final do Financeiro (relatório liberado)
const isOverdue = (r: TravelReport) =>
  isPending(r) && isTripAuthorized(r.detail.solicitation.status) && new Date(r.prazoLimite) < new Date();
const lastReturn = (r: TravelReport) => r.history.find((h) => h.acao.startsWith("DEVOLVIDO"));
const reportValue = (r: TravelReport) => Number(r.detail.qtdDiarias) * Number(r.detail.valorDiaria);

const DESCRIPTION: Record<string, string> = {
  AGENTE: "Envie os documentos das suas viagens em até 5 dias após o retorno e acompanhe a conferência.",
  COORDENACAO: "Confira os relatórios de viagem dos agentes do seu curso. Os conferidos seguem para a FADEX.",
  FADEX: "Relatórios já conferidos pela coordenação. O seu Ok final desconta o valor do projeto.",
};

export default function MyReports() {
  const { user, activeRole } = useAuthStore();
  const [reports, setReports] = useState<TravelReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploadFor, setUploadFor] = useState<TravelReport | null>(null);
  const [reviewFor, setReviewFor] = useState<TravelReport | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);

  const load = useCallback(
    () =>
      api
        .get<TravelReport[]>("/relatorios")
        .then((res) => {
          setReports(res.data);
          setError("");
        })
        .catch(() => setError("Não foi possível carregar os relatórios."))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  const needsMe = useCallback(
    (r: TravelReport) => can.submitReport(r, user, activeRole) || reportActions(r, user, activeRole).length > 0,
    [user, activeRole],
  );
  const actionable = useMemo(() => reports.filter(needsMe), [reports, needsMe]);
  const visible = onlyMine ? actionable : reports;

  // O download precisa do token, por isso é feito via API e não por link direto
  const download = async (r: TravelReport) => {
    const win = window.open("", "_blank"); // antes do await, para não ser barrado como pop-up
    try {
      const res = await api.get<Blob>(`/relatorios/${r.id}/comprovante`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      if (win) win.location.href = url;
      else window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      win?.close();
      toast.error("Não foi possível baixar o comprovante.");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Movimentações"
        title="Relatórios de viagem"
        description={DESCRIPTION[activeRole] ?? "Prestação de contas das viagens."}
        icon={<FileCheck size={22} />}
      />

      {loading && <LoadingBlock />}
      {error && <Alert tone="danger">{error}</Alert>}

      {!loading && !error && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtro">
          {[
            { key: false, label: "Todos", count: reports.length },
            { key: true, label: "Requer minha ação", count: actionable.length },
          ].map((f) => (
            <button
              key={String(f.key)}
              type="button"
              aria-pressed={onlyMine === f.key}
              onClick={() => setOnlyMine(f.key)}
              className={cn(
                "inline-flex h-8 items-center gap-2 rounded-full px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
                onlyMine === f.key ? "bg-brand-700 text-white" : "bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-ink-100",
              )}>
              {f.label}
              <span className={cn("tabular rounded-full px-1.5 text-xs", onlyMine === f.key ? "bg-white/20" : "bg-ink-100 text-ink-600")}>
                {f.count}
              </span>
            </button>
          ))}
        </div>
      )}

      {!loading && !error && visible.length === 0 && (
        <Card>
          <EmptyState
            icon={<FileText size={22} />}
            title={onlyMine ? "Nada aguardando você." : "Nenhum relatório de viagem."}
            description="O relatório de cada agente é liberado quando a solicitação recebe o aval final do Financeiro."
          />
        </Card>
      )}

      {visible.length > 0 && (
        <ul className="space-y-3">
          {visible.map((report) => {
            const overdue = isOverdue(report);
            const devolucao = ["EM_CORRECAO", "EM_CORRECAO_FADEX"].includes(report.status) ? lastReturn(report) : undefined;
            const actions = reportActions(report, user, activeRole);
            const stage = REPORT_FLOW[report.status]?.stage;
            const waitingApproval = report.status === "ABERTO" && !isTripAuthorized(report.detail.solicitation.status);
            return (
              <li key={report.id}>
                <Card className={cn("relative overflow-hidden", overdue && "border-red-300")}>
                  {overdue && <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-red-600" />}
                  <div className="flex flex-col gap-4 p-5 sm:px-6 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-semibold text-ink-950">
                          {personName(report.detail.agent)}
                          <span className="ml-2 text-sm font-normal text-ink-500">Solicitação #{report.detail.solicitation.id}</span>
                        </h2>
                        <StatusBadge kind="report" status={report.status} overdue={overdue} />
                      </div>
                      <p className="mt-1 text-sm text-ink-600">
                        {report.detail.solicitation.origem} → {report.detail.solicitation.destino}
                        <span className="mx-1.5 text-ink-300">·</span>
                        retorno em {formatDate(report.detail.dataVolta ?? report.detail.solicitation.dataVolta)}
                        {report.detail.solicitation.course && (
                          <>
                            <span className="mx-1.5 text-ink-300">·</span>
                            {report.detail.solicitation.course.nome}
                          </>
                        )}
                      </p>
                      <p className={cn("tabular mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm", overdue ? "font-semibold text-red-700" : "text-ink-600")}>
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarClock size={15} aria-hidden /> Prazo: {formatDate(report.prazoLimite)}
                        </span>
                        <span className="text-ink-500">Valor: {formatCurrency(reportValue(report))}</span>
                        {stage && <span className="text-ink-500">Etapa: {stage}</span>}
                        {waitingApproval && <span className="text-ink-500">Liberado após o aval do Financeiro</span>}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 md:justify-end">
                      {report.comprovanteUrl && (
                        <Button variant="outline" onClick={() => download(report)} icon={<Download size={16} />}>
                          Comprovante
                        </Button>
                      )}
                      {can.submitReport(report, user, activeRole) && (
                        <Button onClick={() => setUploadFor(report)} icon={<Upload size={16} />}>
                          {report.status === "ABERTO" ? "Enviar documentos" : report.status === "ENVIADO" ? "Trocar documentos" : "Corrigir e reenviar"}
                        </Button>
                      )}
                      {actions.length > 0 && (
                        <Button onClick={() => setReviewFor(report)} icon={<CheckCircle2 size={16} />}>
                          Conferir
                        </Button>
                      )}
                    </div>
                  </div>

                  {devolucao && (
                    <div className="border-t border-red-200 bg-red-50 px-5 py-3 text-sm text-red-900 sm:px-6">
                      <p className="font-semibold">
                        Devolvido em {formatDate(devolucao.data)}
                        {report.status === "EM_CORRECAO_FADEX" ? " pela FADEX — o reenvio volta direto para ela." : " pela coordenação."}
                      </p>
                      {devolucao.observacao && <p className="mt-0.5 whitespace-pre-wrap">{devolucao.observacao}</p>}
                      {!!devolucao.erros?.length && (
                        <ul className="mt-1.5 space-y-0.5">
                          {devolucao.erros.map((e) => (
                            <li key={e.tipoErro.id}>
                              <strong>{e.tipoErro.nome}</strong>
                              {e.tipoErro.orientacao && <span> — {e.tipoErro.orientacao}</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {report.history.length > 0 && (
                    <details className="border-t border-ink-100 px-5 py-3 sm:px-6">
                      <summary className="cursor-pointer select-none text-sm font-medium text-ink-600 hover:text-ink-900">
                        Histórico ({report.history.length})
                      </summary>
                      <div className="pt-4">
                        <SolicitationTimeline history={report.history} />
                      </div>
                    </details>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {uploadFor && (
        <UploadModal
          report={uploadFor}
          onClose={() => setUploadFor(null)}
          onDone={() => {
            setUploadFor(null);
            toast.success("Documentos enviados para conferência.");
            load();
          }}
        />
      )}
      {reviewFor && (
        <ReviewModal
          report={reviewFor}
          actions={reportActions(reviewFor, user, activeRole)}
          onDownload={() => download(reviewFor)}
          onClose={() => setReviewFor(null)}
          onDone={(msg) => {
            setReviewFor(null);
            toast.success(msg);
            load();
          }}
        />
      )}
    </>
  );
}

function UploadModal({ report, onClose, onDone }: { report: TravelReport; onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [atividades, setAtividades] = useState(report.atividadesRealizadas ?? "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!file) return setError("Selecione o arquivo do comprovante.");
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) return setError(`O arquivo deve ter no máximo ${MAX_UPLOAD_MB} MB.`);
    if (atividades.trim().length < 10) return setError("Descreva as atividades realizadas (mín. 10 caracteres).");

    const form = new FormData();
    form.append("file", file);
    form.append("atividadesRealizadas", atividades.trim());

    setSending(true);
    try {
      // Content-Type é definido pelo navegador (multipart com boundary)
      await api.post(`/relatorios/${report.id}/comprovante`, form, { headers: { "Content-Type": undefined } });
      onDone();
    } catch (err) {
      setError(apiError(err, "Erro ao enviar os documentos."));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!sending}
      title="Documentos da viagem"
      description={`Solicitação #${report.detail.solicitation.id} · ${report.detail.solicitation.destino}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={sending}>
            Cancelar
          </Button>
          <Button type="submit" form="upload-form" loading={sending} icon={<Upload size={16} />}>
            {sending ? "Enviando..." : "Enviar"}
          </Button>
        </>
      }>
      <form id="upload-form" onSubmit={submit} className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="Atividades realizadas" required hint="Mínimo de 10 caracteres.">
          <Textarea
            value={atividades}
            onChange={(e) => setAtividades(e.target.value)}
            rows={5}
            placeholder="Descreva as atividades desenvolvidas durante a viagem..."
          />
        </Field>
        <Field label="Comprovantes" required hint={`Um arquivo PDF, JPG ou PNG, até ${MAX_UPLOAD_MB} MB.`}>
          <Input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
      </form>
    </Modal>
  );
}

function ReviewModal({
  report,
  actions,
  onDownload,
  onClose,
  onDone,
}: {
  report: TravelReport;
  actions: StepAction[];
  onDownload: () => void;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [devolucao, setDevolucao] = useState<ReturnValue>({ tipoErroIds: [], descricao: "" });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const review = async (step: StepAction) => {
    setError("");
    if (step.action === "REJECT" && !rejecting) return setRejecting(true);
    if (step.action === "REJECT" && !isReturnValid(devolucao)) {
      return setError("Marque ao menos um tipo de erro e descreva o problema (mín. 5 caracteres).");
    }
    setSending(true);
    try {
      await api.patch(`/relatorios/${report.id}/status`, {
        action: step.action,
        ...(step.action === "REJECT" && { tipoErroIds: devolucao.tipoErroIds, observacao: devolucao.descricao.trim() }),
      });
      onDone(step.done);
    } catch (err) {
      setError(apiError(err, "Erro ao registrar a conferência."));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!sending}
      size="lg"
      title="Conferir relatório de viagem"
      description={`Solicitação #${report.detail.solicitation.id} · ${personName(report.detail.agent)} · ${formatCurrency(reportValue(report))}`}
      footer={
        <>
          {rejecting && (
            <Button variant="ghost" onClick={() => setRejecting(false)} disabled={sending}>
              Voltar
            </Button>
          )}
          {actions
            .filter((a) => !rejecting || a.action === "REJECT")
            .map((a) => (
              <Button
                key={a.action}
                variant={a.action === "REJECT" && rejecting ? "danger" : a.variant}
                loading={sending}
                disabled={sending}
                onClick={() => review(a)}
                icon={a.action === "REJECT" ? <Undo2 size={16} /> : <CheckCircle2 size={16} />}>
                {a.action === "REJECT" && rejecting ? "Confirmar devolução" : a.label}
              </Button>
            ))}
        </>
      }>
      <div className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}
        <section>
          <h3 className="eyebrow mb-2">Atividades realizadas</h3>
          <p className="whitespace-pre-wrap rounded-lg border border-ink-200 bg-ink-25 p-4 text-[15px] leading-relaxed text-ink-800">
            {report.atividadesRealizadas || "—"}
          </p>
        </section>
        <Button variant="outline" onClick={onDownload} icon={<Download size={16} />}>
          Abrir comprovante
        </Button>
        {rejecting && <ReturnForm alvo="RELATORIO" value={devolucao} onChange={setDevolucao} />}
      </div>
    </Modal>
  );
}
