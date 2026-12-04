import { AlertTriangle, ArrowRight, BookOpen, CheckCircle, Clock, FileCheck, FileText, HelpCircle, Plus, User, Wallet } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Alert, Card, CardHeader, EmptyState, LoadingBlock, StatusBadge, buttonStyles } from "../components/ui";
import { can, isTripAuthorized, reportActions, solicitationActions } from "../lib/permissions";
import { cn, formatCurrency, formatDate, roleLabel } from "../lib/utils";
import api from "../services/api";
import { useAuthStore } from "../store/authStore";
import type { Project, Solicitation, TravelReport, UserRecord } from "../types";

function StatTile({ icon, label, value, hint, to, emphasis }: { icon: ReactNode; label: string; value: ReactNode; hint?: string; to?: string; emphasis?: "danger" }) {
  const body = (
    <Card className={cn("relative h-full overflow-hidden p-5 transition-colors", to && "hover:border-brand-300", emphasis === "danger" && "border-red-300")}>
      {emphasis === "danger" && <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-red-600" />}
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-ink-600">{label}</p>
        <span className={cn("text-ink-400", emphasis === "danger" && "text-red-600")} aria-hidden>
          {icon}
        </span>
      </div>
      <p className="tabular mt-3 font-display text-[1.85rem] font-semibold leading-none tracking-tight text-ink-950">{value}</p>
      {hint && <p className="mt-2 text-xs text-ink-500">{hint}</p>}
    </Card>
  );
  return to ? (
    <Link to={to} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
      {body}
    </Link>
  ) : (
    body
  );
}

function QuickLink({ to, icon, title, description }: { to: string; icon: ReactNode; title: string; description: string }) {
  return (
    <Link
      to={to}
      className="group flex items-start gap-4 rounded-xl border border-ink-200 bg-white p-5 shadow-card transition-colors hover:border-brand-300 hover:bg-brand-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink-900">{title}</span>
        <span className="mt-0.5 block text-sm text-ink-600">{description}</span>
      </span>
      <ArrowRight size={18} className="mt-1 text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700" aria-hidden />
    </Link>
  );
}

const pendingReport = (r: TravelReport) =>
  ["ABERTO", "EM_CORRECAO", "EM_CORRECAO_FADEX"].includes(r.status) && isTripAuthorized(r.detail.solicitation.status);

export default function Dashboard() {
  const { user, activeRole } = useAuthStore();
  const [solicitacoes, setSolicitacoes] = useState<Solicitation[]>([]);
  const [relatorios, setRelatorios] = useState<TravelReport[]>([]);
  const [projetos, setProjetos] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [cadastrosPendentes, setCadastrosPendentes] = useState(0);

  const isAgent = activeRole === "AGENTE";

  useEffect(() => {
    setLoading(true);
    Promise.allSettled([
      api.get<TravelReport[]>("/relatorios").then((r) => setRelatorios(r.data)),
      ...(isAgent ? [] : [api.get<Solicitation[]>("/solicitacoes").then((r) => setSolicitacoes(r.data))]),
      ...(can.viewAgents(activeRole)
        ? [api.get<UserRecord[]>("/users").then((r) => setCadastrosPendentes(r.data.filter((u) => u.canApprove).length))]
        : []),
      ...(can.viewProjectStatement(activeRole)
        ? [api.get<Project[]>("/projetos").then((r) => setProjetos(r.data.filter((p) => p.saldo !== undefined)))]
        : []),
    ]).finally(() => setLoading(false));
  }, [activeRole, isAgent]);

  useEffect(() => setCadastrosPendentes(0), [activeRole]);

  const stats = useMemo(() => {
    const active = solicitacoes.filter((s) => s.status !== "EXCLUIDA");
    return {
      minhaAcao: active.filter((s) => solicitationActions(s, user, activeRole).length > 0).length,
      devolvidas: active.filter((s) => s.status === "PENDENTE_CORRECAO").length,
      emAndamento: active.filter((s) => !["APROVADA", "CONCLUIDA"].includes(s.status)).length,
      relatoriosParaConferir: relatorios.filter((r) => reportActions(r, user, activeRole).length > 0).length,
      meusPendentes: relatorios.filter((r) => r.detail.agentId === user?.id && pendingReport(r)),
      // Só os projetos cujo saldo o perfil pode ver (a API omite os demais)
      saldoTotal: projetos.reduce((acc, p) => acc + Number(p.saldo ?? 0), 0),
      negativos: projetos.filter((p) => p.saldo !== undefined && Number(p.saldo) < 0).length,
    };
  }, [solicitacoes, relatorios, projetos, user, activeRole]);

  const atrasados = stats.meusPendentes.filter((r) => new Date(r.prazoLimite) < new Date());
  const firstName = (user?.name || "").split(" ")[0];

  if (isAgent) {
    return (
      <div className="mx-auto max-w-3xl py-4 sm:py-10">
        <p className="eyebrow">Perfil Agente</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">Olá, {firstName || "agente"}.</h1>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-600">
          Envie os documentos das suas viagens em até 5 dias após o retorno e acompanhe a conferência pela coordenação e pela FADEX.
        </p>
        {atrasados.length > 0 && (
          <Alert tone="danger" title="Relatórios em atraso" className="mt-6">
            Você tem {atrasados.length} relatório(s) com prazo vencido e não poderá ser incluído em novas viagens até regularizar.
          </Alert>
        )}
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <QuickLink
            to="/app/relatorios"
            icon={<FileCheck size={20} />}
            title={`Relatórios de viagem${stats.meusPendentes.length ? ` (${stats.meusPendentes.length} pendente${stats.meusPendentes.length > 1 ? "s" : ""})` : ""}`}
            description="Envie documentos e acompanhe a conferência."
          />
          <QuickLink to="/app/perfil" icon={<User size={20} />} title="Meu perfil" description="Mantenha contato e dados bancários atualizados." />
          <QuickLink to="/app/erros-frequentes" icon={<HelpCircle size={20} />} title="Erros frequentes" description="Veja os motivos mais comuns de devolução e como evitá-los." />
          <QuickLink to="/app/tutoriais" icon={<BookOpen size={20} />} title="Tutoriais" description="Passo a passo do que você faz no sistema." />
        </div>
      </div>
    );
  }

  const recent = solicitacoes.filter((s) => s.status !== "EXCLUIDA").slice(0, 5);

  return (
    <div className="space-y-6">
      <header className="mb-2 flex flex-col gap-1 sm:mb-4">
        <p className="eyebrow">Perfil {roleLabel(activeRole)}</p>
        <h1 className="font-display text-[1.75rem] font-semibold tracking-tight text-ink-950 sm:text-3xl">Olá, {firstName || "bem-vindo"}.</h1>
        <p className="text-[15px] text-ink-600">
          {activeRole === "COORDENACAO" ? "Solicitações e relatórios de viagem do seu curso." : "Resumo das solicitações de diárias e passagens."}
        </p>
      </header>

      {cadastrosPendentes > 0 && (
        <Alert tone="warning" title="Cadastros aguardando liberação">
          {cadastrosPendentes === 1 ? "1 pessoa se cadastrou e aguarda" : `${cadastrosPendentes} pessoas se cadastraram e aguardam`} a sua chancela.{" "}
          <Link to="/app/cadastros/agentes" className="font-semibold underline underline-offset-2">
            Analisar cadastros
          </Link>
        </Alert>
      )}

      {loading ? (
        <LoadingBlock />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {["DIRECAO", "FINANCEIRO", "ADMIN"].includes(activeRole) && (
            <StatTile icon={<Clock size={18} />} label="Aguardando seu aval" value={stats.minhaAcao} hint="Solicitações na sua etapa" to="/app/solicitacoes" />
          )}
          {activeRole === "COORDENACAO" && (
            <StatTile
              icon={<AlertTriangle size={18} />}
              label="Devolvidas para correção"
              value={stats.devolvidas}
              hint="Corrija para seguirem ao Financeiro"
              to="/app/solicitacoes"
              emphasis={stats.devolvidas > 0 ? "danger" : undefined}
            />
          )}
          {["COORDENACAO", "FADEX", "ADMIN"].includes(activeRole) && (
            <StatTile icon={<FileCheck size={18} />} label="Relatórios para conferir" value={stats.relatoriosParaConferir} hint="Enviados pelos agentes" to="/app/relatorios" />
          )}
          {activeRole !== "FADEX" && (
            <StatTile icon={<CheckCircle size={18} />} label="Em andamento" value={stats.emAndamento} hint="Solicitações ainda não aprovadas" to="/app/solicitacoes" />
          )}
          {can.viewProjectStatement(activeRole) && projetos.length > 0 && (
            <StatTile
              icon={<Wallet size={18} />}
              label="Saldo geral dos projetos"
              value={formatCurrency(stats.saldoTotal)}
              hint={stats.negativos ? `${stats.negativos} projeto(s) com saldo negativo` : `${projetos.length} projeto(s)`}
              to="/app/cadastros/projetos"
              emphasis={stats.negativos ? "danger" : undefined}
            />
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className={cn(can.createSolicitation(user, activeRole) ? "lg:col-span-2" : "lg:col-span-3")}>
          <CardHeader
            icon={<FileText size={18} />}
            title="Últimas solicitações"
            actions={
              <Link to="/app/solicitacoes" className={buttonStyles({ variant: "ghost", size: "sm" })}>
                Ver todas <ArrowRight size={15} aria-hidden />
              </Link>
            }
          />
          {loading ? (
            <LoadingBlock />
          ) : recent.length === 0 ? (
            <EmptyState title="Nenhuma solicitação recente." />
          ) : (
            <ul className="divide-y divide-ink-100">
              {recent.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5 sm:px-6">
                  <div className="flex min-w-0 items-baseline gap-3">
                    <span className="tabular w-12 shrink-0 text-sm font-semibold text-ink-500">#{s.id}</span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink-900">
                        {s.origem} <span className="text-ink-400">→</span> {s.destino}
                      </p>
                      <p className="text-xs text-ink-500">
                        Ida em {formatDate(s.dataIda)}
                        {s.course && ` · ${s.course.nome}`}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={s.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        {can.createSolicitation(user, activeRole) && (
          <Card className="relative flex flex-col justify-between overflow-hidden border-brand-800 bg-brand-900 p-6 text-brand-50">
            <div aria-hidden className="pointer-events-none absolute -bottom-20 -right-20 h-56 w-56 rounded-full border border-white/10" />
            <div className="relative">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-accent-300">Nova viagem</p>
              <h2 className="mt-2 font-display text-2xl font-semibold leading-snug text-white">Solicitar diárias</h2>
              <p className="mt-2 text-sm leading-relaxed text-brand-200">
                Informe rota, datas, projeto e agentes. A solicitação segue para o aval da Direção e, depois, do Financeiro.
              </p>
            </div>
            <Link
              to="/app/solicitacoes/nova"
              className="relative mt-8 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-brand-900 transition-colors hover:bg-accent-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-300 focus-visible:ring-offset-2 focus-visible:ring-offset-brand-900">
              <Plus size={16} aria-hidden /> Nova solicitação
            </Link>
          </Card>
        )}
      </div>
    </div>
  );
}
