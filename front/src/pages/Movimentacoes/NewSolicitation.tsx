import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Briefcase, Car, MapPin, Plane, Search, Send, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router-dom";
import * as z from "zod";
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  Field,
  Input,
  PageHeader,
  Select,
  Textarea,
  buttonStyles,
  toast,
} from "../../components/ui";
import { apiError, cn, formatCurrency, personName, scrollToTop } from "../../lib/utils";
import api from "../../services/api";
import { useAuthStore } from "../../store/authStore";
import type {
  SolicitationHistoryEntry, Course, DailyRateType, Destination, Objective, Project, Solicitation, UserRecord } from "../../types";

const schema = z
  .object({
    motivo: z.string().min(10, "A justificativa deve ter pelo menos 10 caracteres"),
    origem: z.string().min(1, "Origem é obrigatória"),
    destino: z.string().min(1, "Destino é obrigatório"),
    // Datas padrão: preenchem cada agente ao ser incluído (cada um pode ter as suas)
    dataIda: z.string().optional(),
    dataVolta: z.string().optional(),
    projetoId: z.string().min(1, "Selecione o projeto"),
    tipoDiariaId: z.string().min(1, "Selecione o tipo de diária"),
    objectiveId: z.string().min(1, "Selecione o objetivo"),
    // Curso da solicitação: o da coordenação (só o Admin escolhe)
    courseId: z.string().optional(),
    // Na correção: o que foi corrigido (vai para o histórico)
    observacao: z.string().optional(),
    agentIds: z.array(z.string()).min(1, "Selecione pelo menos um agente"),
    meioTransporte: z.enum(["AEREO", "TERRESTRE", "FLUVIAL"]),
    tipoViagem: z.enum(["NACIONAL", "INTERNACIONAL"]),
    tipoVeiculo: z.string().optional(),
    condutor: z.string().optional(),
    placaVeiculo: z.string().optional(),
    bilhete: z.string().optional(),
  });

type FormData = z.infer<typeof schema>;

// Converte uma data ISO para o formato do input datetime-local (horário local)
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// Diárias de um agente: dias de calendário entre saída e retorno + 0,5 (máx. 3,5).
// Ex.: sexta → domingo = 2,5; sexta → sexta = 0,5; sexta → sábado = 1,5. (Mesma regra do backend.)
const calcularDiarias = (ida: string, volta: string) => {
  const a = new Date(ida);
  const b = new Date(volta);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return 0;
  const days = Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000,
  );
  return Math.min(3.5, days + 0.5);
};

/** Saída, retorno e diárias de um agente; `manual` = diárias editadas (não recalcula) */
interface Trip {
  dataIda: string;
  dataVolta: string;
  qtd: number;
  manual: boolean;
}

const tripProblem = (t: Trip) => {
  if (!t.dataIda || !t.dataVolta) return "informe saída e retorno";
  if (new Date(t.dataVolta) < new Date(t.dataIda)) return "o retorno é anterior à saída";
  const max = calcularDiarias(t.dataIda, t.dataVolta);
  if (t.qtd > max) return `máximo de ${max.toLocaleString("pt-BR")} diária(s) para esse período`;
  if (!Number.isInteger(t.qtd * 2) || t.qtd < 0) return "use múltiplos de 0,5";
  return null;
};

const destinoLabel = (d: Destination) => (d.estado ? `${d.nome} – ${d.estado}` : d.nome);

export default function NewSolicitation() {
  const { user, activeRole } = useAuthStore();
  const isAdmin = activeRole === "ADMIN";
  const navigate = useNavigate();
  // Com :id na rota, a tela corrige e reenvia uma solicitação devolvida
  const { id: editId } = useParams();
  const [devolucao, setDevolucao] = useState<SolicitationHistoryEntry | null>(null);
  const [correcting, setCorrecting] = useState(false);
  const [allProjects, setAllProjects] = useState<Project[]>([]);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [projetos, setProjetos] = useState<Project[]>([]);
  const [tiposDiaria, setTiposDiaria] = useState<DailyRateType[]>([]);
  const [objetivos, setObjetivos] = useState<Objective[]>([]);
  const [agentes, setAgentes] = useState<UserRecord[]>([]);
  const [destinos, setDestinos] = useState<Destination[]>([]);
  const [cursos, setCursos] = useState<Course[]>([]);
  const [agentFilter, setAgentFilter] = useState("");
  const [trips, setTrips] = useState<Record<string, Trip>>({});

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitted },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      meioTransporte: "AEREO",
      tipoViagem: "NACIONAL",
      agentIds: [],
    },
  });

  const watchTransporte = watch("meioTransporte");
  const [wIda, wVolta, wTipo, wAgents, wCourse] = watch(["dataIda", "dataVolta", "tipoDiariaId", "agentIds", "courseId"]);
  const courseId = isAdmin ? Number(wCourse) || null : (user?.coordCourseId ?? null);

  // Agentes que podem viajar por este curso (do curso ou com cargo liberado) e projetos vigentes do curso
  useEffect(() => {
    if (!courseId) {
      setAgentes([]);
      return;
    }
    api
      .get<UserRecord[]>("/agentes-elegiveis", { params: isAdmin ? { courseId } : undefined })
      .then((r) => setAgentes(r.data))
      .catch(() => setAgentes([]));
  }, [courseId, isAdmin]);

  // Agente marcado ganha as datas padrão; desmarcado sai da lista
  useEffect(() => {
    const ids = Array.isArray(wAgents) ? wAgents : [];
    setTrips((prev) => {
      const next: Record<string, Trip> = {};
      for (const id of ids) {
        next[id] = prev[id] ?? {
          dataIda: wIda ?? "",
          dataVolta: wVolta ?? "",
          qtd: wIda && wVolta ? calcularDiarias(wIda, wVolta) : 0,
          manual: false,
        };
      }
      return next;
    });
    // As datas padrão só se aplicam a quem é incluído depois; ver "Aplicar a todos"
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wAgents]);

  const updateTrip = (id: string, patch: Partial<Trip>) =>
    setTrips((prev) => {
      const t = { ...prev[id], ...patch };
      // Diárias acompanham as datas até serem editadas manualmente
      if (!t.manual && (patch.dataIda !== undefined || patch.dataVolta !== undefined)) {
        t.qtd = calcularDiarias(t.dataIda, t.dataVolta);
      }
      return { ...prev, [id]: t };
    });

  const applyDefaultsToAll = () => {
    if (!wIda || !wVolta) return toast.error("Preencha a saída e o retorno padrão primeiro.");
    setTrips((prev) =>
      Object.fromEntries(
        Object.keys(prev).map((id) => [id, { dataIda: wIda, dataVolta: wVolta, qtd: calcularDiarias(wIda, wVolta), manual: false }]),
      ),
    );
  };

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    setProjetos(allProjects.filter((p) => p.dtFinal.slice(0, 10) >= today && (!p.courseId || p.courseId === courseId)));
  }, [allProjects, courseId]);

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const [projRes, tiposRes, objRes, destRes, cursosRes] = await Promise.all([
          api.get<Project[]>("/projetos"),
          api.get<DailyRateType[]>("/tipos-diaria"),
          api.get<Objective[]>("/objetivos"),
          api.get<Destination[]>("/destinos"),
          api.get<Course[]>("/cursos"),
        ]);
        setAllProjects(projRes.data);
        setTiposDiaria(tiposRes.data);
        setObjetivos(objRes.data);
        setDestinos(destRes.data);
        setCursos(cursosRes.data);

        if (editId) {
          const { data: sol } = await api.get<Solicitation>(`/solicitacoes/${editId}`);
          const first = sol.details?.[0];
          setCorrecting(sol.status === "PENDENTE_CORRECAO");
          // Última devolução: mostra os erros apontados e a orientação de cada um
          const lastReturn = [...(sol.history ?? [])].reverse().find((h) => h.acao.startsWith("DEVOLVIDA"));
          setDevolucao(sol.status === "PENDENTE_CORRECAO" ? (lastReturn ?? null) : null);
          setTrips(
            Object.fromEntries(
              (sol.details ?? []).map((d) => [
                String(d.agentId),
                {
                  dataIda: toLocalInput(d.dataIda ?? sol.dataIda),
                  dataVolta: toLocalInput(d.dataVolta ?? sol.dataVolta),
                  qtd: Number(d.qtdDiarias),
                  manual: true,
                },
              ]),
            ),
          );
          reset({
            motivo: sol.motivoSolicitacao,
            origem: sol.origem,
            destino: sol.destino,
            dataIda: toLocalInput(sol.dataIda),
            dataVolta: toLocalInput(sol.dataVolta),
            projetoId: String(first?.projectId ?? ""),
            tipoDiariaId: String(first?.dailyRateTypeId ?? ""),
            objectiveId: String(first?.objectiveId ?? ""),
            agentIds: (sol.details ?? []).map((d) => String(d.agentId)),
            meioTransporte: first?.meioTransporte ?? "AEREO",
            tipoViagem: first?.tipoViagem ?? "NACIONAL",
            tipoVeiculo: first?.tipoVeiculo ?? "",
            condutor: first?.condutor ?? "",
            placaVeiculo: first?.placaVeiculo ?? "",
            bilhete: first?.bilhete ?? "",
            courseId: sol.courseId ? String(sol.courseId) : undefined,
            observacao: "",
          });
        }
      } catch (error) {
        setErrorMsg(apiError(error, "Não foi possível carregar as opções do formulário."));
      }
    };
    loadOptions();
  }, [reset, editId]);

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    setErrorMsg(null);
    setSuccess(false);

    try {
      const isTerrestre = data.meioTransporte === "TERRESTRE";
      const { courseId: formCourse, observacao, dataIda: _ida, dataVolta: _volta, agentIds, ...rest } = data;

      const invalid = agentIds
        .map((id) => ({ id, problem: trips[id] ? tripProblem(trips[id]) : "informe saída e retorno" }))
        .filter((x) => x.problem);
      if (invalid.length) {
        const nome = (id: string) => personName(agentes.find((a) => String(a.id) === id));
        setErrorMsg(invalid.map((x) => `${nome(x.id)}: ${x.problem}`).join(" · "));
        setLoading(false);
        return;
      }

      const payload = {
        ...rest,
        agentes: agentIds.map((id) => ({
          agentId: Number(id),
          dataIda: trips[id].dataIda,
          dataVolta: trips[id].dataVolta,
          qtdDiarias: trips[id].qtd,
        })),
        ...(isAdmin && formCourse && { courseId: Number(formCourse) }),
        ...(editId && observacao?.trim() && { observacao: observacao.trim() }),
        bilhete: data.bilhete || null,
        projetoId: Number(data.projetoId),
        tipoDiariaId: Number(data.tipoDiariaId),
        objectiveId: Number(data.objectiveId),
        // Dados de veículo só se aplicam ao transporte terrestre
        tipoVeiculo: isTerrestre ? data.tipoVeiculo || null : null,
        condutor: isTerrestre ? data.condutor || null : null,
        placaVeiculo: isTerrestre ? data.placaVeiculo || null : null,
      };

      if (editId) {
        await api.put(`/solicitacoes/${editId}`, payload);
        toast.success(
          correcting ? "Solicitação corrigida." : "Solicitação alterada.",
          correcting ? "Ela seguiu para o aval do Financeiro." : "Ela continua aguardando a Direção.",
        );
        navigate("/app/solicitacoes");
        return;
      }

      await api.post("/solicitacoes", payload);
      setSuccess(true);
      toast.success("Solicitação enviada para análise.");
      reset({
        meioTransporte: "AEREO",
        tipoViagem: "NACIONAL",
        agentIds: [],
        courseId: formCourse,
      });
      setTrips({});
      scrollToTop();
    } catch (err) {
      setErrorMsg(apiError(err, "Erro ao processar solicitação."));
    } finally {
      setLoading(false);
    }
  };

  // Estimativa exibida ao usuário (o valor oficial é calculado no backend)
  const estimate = useMemo(() => {
    const list = Object.values(trips);
    if (!list.length) return null;
    const qtd = list.reduce((acc, t) => acc + (t.qtd || 0), 0);
    const tipo = tiposDiaria.find((t) => String(t.id) === wTipo);
    return { qtd, total: tipo ? qtd * Number(tipo.valor) : null };
  }, [trips, wTipo, tiposDiaria]);

  const cursoNome = cursos.find((c) => c.id === courseId)?.nome ?? "";
  const selectedAgents = new Set(Array.isArray(wAgents) ? wAgents : []);
  const filterText = agentFilter.trim().toLowerCase();
  const filterDigits = filterText.replace(/\D/g, "");
  const errorList = Object.values(errors).filter((e) => e?.message);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow="Movimentações"
        title={editId ? `${correcting ? "Corrigir" : "Alterar"} solicitação #${editId}` : "Nova solicitação"}
        description="Informe a rota, a classificação orçamentária e os agentes que vão viajar."
        icon={<Plane size={22} />}
        actions={
          <Link to="/app/solicitacoes" className={buttonStyles({ variant: "ghost" })}>
            <ArrowLeft size={16} aria-hidden /> Voltar
          </Link>
        }
      />

      <div className="mb-6 space-y-3 empty:hidden">
        {devolucao && (
          <Alert tone="warning" title="Erros apontados na devolução">
            <p className="whitespace-pre-wrap">{devolucao.observacao}</p>
            {!!devolucao.erros?.length && (
              <ul className="mt-2 space-y-1">
                {devolucao.erros.map((e) => (
                  <li key={e.tipoErro.id}>
                    <strong>{e.tipoErro.nome}</strong>
                    {e.tipoErro.orientacao && <span> — {e.tipoErro.orientacao}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Alert>
        )}
        {errorMsg && (
          <Alert tone="danger" title="Não foi possível enviar">
            {errorMsg}
          </Alert>
        )}
        {success && (
          <Alert tone="success" title="Solicitação enviada">
            A solicitação foi encaminhada para o aval da Direção.
          </Alert>
        )}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader icon={<MapPin size={18} />} title="Logística da viagem" />
            <CardBody className="space-y-5">
              {isAdmin && !editId ? (
                <Field label="Curso" required hint="Como administrador, informe o curso da solicitação.">
                  <Select {...register("courseId")}>
                    <option value="">Selecione o curso...</option>
                    {cursos.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : (
                <Field label="Curso" hint="Curso da sua coordenação.">
                  <Input disabled readOnly value={cursoNome} placeholder="Sem curso vinculado" />
                </Field>
              )}

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <Field label="Origem" required error={errors.origem?.message}>
                  <Select {...register("origem")}>
                    <option value="">Selecione...</option>
                    {destinos.map((d) => (
                      <option key={`ori-${d.id}`} value={d.nome}>
                        {destinoLabel(d)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Destino" required error={errors.destino?.message}>
                  <Select {...register("destino")}>
                    <option value="">Selecione...</option>
                    {destinos.map((d) => (
                      <option key={`dest-${d.id}`} value={d.nome}>
                        {destinoLabel(d)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Saída padrão" hint="Aplicada a cada agente incluído; ajuste por agente abaixo.">
                  <Input type="datetime-local" {...register("dataIda")} />
                </Field>
                <Field label="Retorno padrão" hint="Cada agente pode ter retorno e diárias diferentes.">
                  <Input type="datetime-local" {...register("dataVolta")} />
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-5 border-t border-ink-100 pt-5 md:grid-cols-2">
                <Field label="Meio de transporte" required>
                  <Select {...register("meioTransporte")}>
                    <option value="AEREO">Aéreo</option>
                    <option value="TERRESTRE">Terrestre</option>
                    <option value="FLUVIAL">Fluvial</option>
                  </Select>
                </Field>
                <Field label="Tipo de viagem" required>
                  <Select {...register("tipoViagem")}>
                    <option value="NACIONAL">Nacional</option>
                    <option value="INTERNACIONAL">Internacional</option>
                  </Select>
                </Field>
              </div>

              {watchTransporte === "TERRESTRE" && (
                <fieldset className="animate-fade-up rounded-lg border border-brand-100 bg-brand-50/50 p-4">
                  <legend className="flex items-center gap-1.5 px-1 text-sm font-semibold text-brand-800">
                    <Car size={15} aria-hidden /> Veículo
                  </legend>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <Field label="Tipo de veículo">
                      <Select {...register("tipoVeiculo")}>
                        <option value="OFICIAL">Oficial</option>
                        <option value="PROPRIO">Próprio</option>
                        <option value="ALUGADO">Alugado</option>
                        <option value="PUBLICO">Público</option>
                      </Select>
                    </Field>
                    <Field label="Condutor">
                      <Input {...register("condutor")} placeholder="Nome do motorista" />
                    </Field>
                    <Field label="Placa">
                      <Input {...register("placaVeiculo")} placeholder="ABC-1234" className="uppercase" />
                    </Field>
                  </div>
                </fieldset>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader icon={<Briefcase size={18} />} title="Classificação orçamentária" />
            <CardBody className="space-y-5">
              <Field
                label="Projeto"
                required
                error={errors.projetoId?.message}
                hint="Apenas projetos vigentes do seu curso. As datas da viagem precisam estar dentro da vigência.">
                <Select {...register("projetoId")}>
                  <option value="">Selecione o projeto...</option>
                  {projetos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nomeDoProjeto} {p.numTed ? `(TED ${p.numTed})` : ""}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <Field label="Objetivo" required error={errors.objectiveId?.message}>
                  <Select {...register("objectiveId")}>
                    <option value="">Selecione...</option>
                    {objetivos.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.objetivo}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Tipo de diária" required error={errors.tipoDiariaId?.message}>
                  <Select {...register("tipoDiariaId")}>
                    <option value="">Selecione...</option>
                    {tiposDiaria.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome} · {formatCurrency(t.valor)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field
                label="Justificativa da viagem"
                required
                error={errors.motivo?.message}
                hint="Mínimo de 10 caracteres.">
                <Textarea
                  {...register("motivo")}
                  rows={5}
                  placeholder="Descreva o propósito da viagem e sua relação com o projeto..."
                />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              icon={<Users size={18} />}
              title="Agentes"
              description={`${selectedAgents.size} selecionado(s) de ${agentes.length}`}
              actions={
                agentes.length > 6 && (
                  <div className="relative">
                    <Search
                      size={15}
                      aria-hidden
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400"
                    />
                    <Input
                      type="search"
                      value={agentFilter}
                      onChange={(e) => setAgentFilter(e.target.value)}
                      placeholder="Buscar agente..."
                      aria-label="Buscar agente por nome ou e-mail"
                      className="h-9 w-52 pl-9"
                    />
                  </div>
                )
              }
            />
            <CardBody>
              <fieldset aria-describedby={errors.agentIds ? "agentes-erro" : undefined}>
                <legend className="sr-only">Agentes que vão viajar</legend>
                <div className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto pr-1 md:grid-cols-2">
                  {agentes.map((agente) => {
                    const nome = personName(agente);
                    // Oculta via CSS (sem desmontar) para não perder seleções ao filtrar
                    const hidden =
                      !!filterText &&
                      !nome.toLowerCase().includes(filterText) &&
                      !agente.email.toLowerCase().includes(filterText) &&
                      !(filterDigits && (agente.cpf ?? "").includes(filterDigits));
                    const checked = selectedAgents.has(String(agente.id));
                    return (
                      <label
                        key={agente.id}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                          "focus-within:ring-2 focus-within:ring-brand-500/40",
                          checked
                            ? "border-brand-500 bg-brand-50/60"
                            : "border-ink-200 hover:border-ink-300 hover:bg-ink-25",
                          hidden && "hidden",
                        )}>
                        <input
                          type="checkbox"
                          value={agente.id}
                          {...register("agentIds")}
                          className="mt-0.5 h-4 w-4 rounded border-ink-400 accent-brand-700"
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-ink-900">{nome}</span>
                          <span className="block text-xs text-ink-500">
                            {agente.cargo?.nome ?? "Sem cargo"}
                            {agente.course && ` · ${agente.course.nome}`}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                {agentes.length === 0 && (
                  <p className="text-sm text-ink-500">
                    {courseId ? "Nenhum agente disponível para este curso." : "Selecione o curso para ver os agentes."}
                  </p>
                )}
                <p className="mt-3 text-xs text-ink-500">
                  Aparecem os agentes ativos do curso e os de cargos liberados para qualquer curso.
                </p>
              </fieldset>
              {errors.agentIds && (
                <p id="agentes-erro" className="mt-3 text-xs font-medium text-red-700">
                  {errors.agentIds.message}
                </p>
              )}

              {Object.keys(trips).length > 0 && (
                <section className="mt-6 border-t border-ink-100 pt-5" aria-labelledby="datas-agentes">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 id="datas-agentes" className="text-sm font-semibold text-ink-900">
                        Saída, retorno e diárias de cada agente
                      </h3>
                      <p className="text-xs text-ink-500">
                        As diárias são calculadas pelas datas; você pode lançar menos (ex.: hospedagem fornecida).
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={applyDefaultsToAll}>
                      Aplicar datas padrão a todos
                    </Button>
                  </div>
                  <ul className="space-y-3">
                    {Object.entries(trips).map(([id, t]) => {
                      const agente = agentes.find((a) => String(a.id) === id);
                      const max = calcularDiarias(t.dataIda, t.dataVolta);
                      const problem = t.dataIda && t.dataVolta ? tripProblem(t) : null;
                      const tipo = tiposDiaria.find((x) => String(x.id) === wTipo);
                      return (
                        <li key={id} className={cn("rounded-lg border p-3", problem ? "border-red-300 bg-red-50/40" : "border-ink-200")}>
                          <p className="mb-2 text-sm font-semibold text-ink-900">{personName(agente) || `Agente #${id}`}</p>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_110px_auto] sm:items-end">
                            <Field label="Saída" htmlFor={`ida-${id}`}>
                              <Input
                                id={`ida-${id}`}
                                type="datetime-local"
                                value={t.dataIda}
                                onChange={(e) => updateTrip(id, { dataIda: e.target.value })}
                              />
                            </Field>
                            <Field label="Retorno" htmlFor={`volta-${id}`}>
                              <Input
                                id={`volta-${id}`}
                                type="datetime-local"
                                value={t.dataVolta}
                                onChange={(e) => updateTrip(id, { dataVolta: e.target.value })}
                              />
                            </Field>
                            <Field label="Diárias" htmlFor={`qtd-${id}`}>
                              <Input
                                id={`qtd-${id}`}
                                type="number"
                                min={0}
                                max={max || 3.5}
                                step={0.5}
                                value={t.qtd}
                                onChange={(e) => updateTrip(id, { qtd: Number(e.target.value), manual: true })}
                                className="tabular"
                              />
                            </Field>
                            <p className="tabular pb-2 text-sm text-ink-600 sm:text-right">
                              {tipo ? formatCurrency(t.qtd * Number(tipo.valor)) : "—"}
                            </p>
                          </div>
                          {problem && <p className="mt-2 text-xs font-medium text-red-700">{problem}</p>}
                          {!problem && t.manual && t.qtd < max && (
                            <p className="mt-2 text-xs text-ink-500">
                              Lançadas menos diárias que o período permite ({max.toLocaleString("pt-BR")}).{" "}
                              <button
                                type="button"
                                className="font-medium text-brand-700 underline underline-offset-2"
                                onClick={() => updateTrip(id, { qtd: max, manual: false })}>
                                Recalcular
                              </button>
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </CardBody>
          </Card>

          {editId && (
            <Card>
              <CardBody>
                <Field
                  label={correcting ? "O que foi corrigido" : "Motivo da alteração"}
                  hint="Opcional. Fica registrado no histórico junto com a lista de campos alterados.">
                  <Textarea {...register("observacao")} rows={2} placeholder="Ex.: ajustada a data de volta ao fim do evento." />
                </Field>
              </CardBody>
            </Card>
          )}
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardBody className="space-y-4">
              <h2 className="eyebrow">Resumo</h2>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-600">Total de diárias</dt>
                  <dd className="tabular font-semibold text-ink-900">
                    {estimate ? estimate.qtd.toLocaleString("pt-BR") : "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-600">Agentes</dt>
                  <dd className="tabular font-semibold text-ink-900">{selectedAgents.size}</dd>
                </div>
                <div className="border-t border-ink-100 pt-3">
                  <dt className="text-ink-600">Valor estimado</dt>
                  <dd className="tabular mt-1 font-display text-2xl font-semibold text-ink-950">
                    {estimate?.total != null ? formatCurrency(estimate.total) : "—"}
                  </dd>
                </div>
              </dl>
              <p className="text-xs leading-relaxed text-ink-500">
                Por agente: dias de calendário + 0,5 (máx. 3,5). O valor final é confirmado pelo Financeiro.
              </p>

              {isSubmitted && errorList.length > 0 && (
                <Alert tone="danger" title="Revise os campos">
                  <ul className="list-disc space-y-0.5 pl-4">
                    {errorList.map((err, i) => (
                      <li key={i}>{err?.message as string}</li>
                    ))}
                  </ul>
                </Alert>
              )}

              <Button type="submit" size="lg" loading={loading} icon={<Send size={16} />} className="w-full">
                {loading ? "Enviando..." : editId ? (correcting ? "Enviar correção" : "Salvar alteração") : "Enviar solicitação"}
              </Button>
            </CardBody>
          </Card>
        </aside>
      </form>
    </div>
  );
}
