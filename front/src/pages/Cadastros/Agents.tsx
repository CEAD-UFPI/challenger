import { Eye, Lock, Mail, Pencil, Plus, Search, Trash2, Unlock, Users, X } from "lucide-react";
import { useCallback, useEffect, useState, type ChangeEvent, type FocusEvent } from "react";
import { useForm } from "react-hook-form";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  DescriptionList,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  confirmDialog,
  toast,
} from "../../components/ui";
import { can } from "../../lib/permissions";
import {
  apiError,
  cn,
  formatCPF,
  formatDateOnly,
  formatDateTime,
  personName,
  roleLabel,
  scrollToTop,
} from "../../lib/utils";
import api from "../../services/api";
import { useAuthStore } from "../../store/authStore";
import type { Bank, Cargo, Course, Role, TravelReport, UserRecord } from "../../types";

interface AgentForm {
  firstName: string;
  lastName: string;
  nomeSocial: string;
  cpf: string;
  email: string;
  roles: Role[];
  courseId: string | number;
  cargoId: string | number;
  bankId: string | number;
  agencia: string;
  conta: string;
}

const validateCPF = (raw: string) => {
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

// Todo usuário é Agente (implícito); estes são os perfis adicionais que o administrador concede
const EXTRA_ROLES: { value: Role; label: string }[] = [
  { value: "COORDENACAO", label: "Coordenação" },
  { value: "DIRECAO", label: "Direção" },
  { value: "FINANCEIRO", label: "Financeiro" },
  { value: "FADEX", label: "FADEX" },
  { value: "ADMIN", label: "Administrador" },
];

const EMPTY_FORM: Partial<AgentForm> = { roles: [], courseId: "", cargoId: "", bankId: "" };

const extraRoles = (roles: Role[] | undefined) => (roles ?? []).filter((r) => r !== "AGENTE");
const sameRoles = (a: Role[], b: Role[]) => a.length === b.length && a.every((r) => b.includes(r));

function UserStatusBadge({ status }: { status?: UserRecord["status"] }) {
  if (status === "PENDENTE") return <Badge tone="warning">Convite pendente</Badge>;
  if (status === "BLOQUEADO") return <Badge tone="danger">Bloqueado</Badge>;
  return <Badge tone="success">Ativo</Badge>;
}

/** Consulta (somente leitura) dos dados do agente e dos relatórios de viagem dele. */
function AgentDetailsModal({
  agent,
  reports,
  reportsLoading,
  reportsError,
  onClose,
}: {
  agent: UserRecord | null;
  reports: TravelReport[];
  reportsLoading: boolean;
  reportsError: string;
  onClose: () => void;
}) {
  const own = agent ? reports.filter((r) => r.detail.agentId === agent.id) : [];
  return (
    <Modal
      open={!!agent}
      onClose={onClose}
      size="xl"
      title={agent ? personName(agent) : "Agente"}
      description={agent?.email}
      footer={
        <Button variant="outline" onClick={onClose}>
          Fechar
        </Button>
      }>
      {agent && (
        <div className="space-y-6">
          <section aria-labelledby="agent-data-title">
            <h3 id="agent-data-title" className="mb-3 text-sm font-semibold text-ink-900">
              Dados do agente
            </h3>
            <DescriptionList
              className="lg:grid-cols-3"
              items={[
                { label: "CPF", value: <span className="tabular">{formatCPF(agent.cpf)}</span> },
                { label: "Cargo", value: agent.cargo?.nome ?? "—" },
                { label: "Curso", value: agent.course?.nome ?? "—" },
                { label: "Banco", value: agent.banco?.nome ?? "—" },
                { label: "Agência", value: <span className="tabular">{agent.agencia || "—"}</span> },
                { label: "Conta", value: <span className="tabular">{agent.conta || "—"}</span> },
                { label: "Telefone", value: <span className="tabular">{agent.telefone || "—"}</span> },
                { label: "Celular", value: <span className="tabular">{agent.celular || "—"}</span> },
                {
                  label: "Cidade",
                  value: agent.cidade ? `${agent.cidade}${agent.estado ? ` / ${agent.estado}` : ""}` : "—",
                },
                { label: "Situação", value: <UserStatusBadge status={agent.status} /> },
              ]}
            />
          </section>

          <section aria-labelledby="agent-reports-title" className="border-t border-ink-100 pt-5">
            <h3 id="agent-reports-title" className="mb-3 text-sm font-semibold text-ink-900">
              Relatórios de viagem
              {!reportsLoading && !reportsError && (
                <span className="ml-2 font-normal text-ink-500">({own.length})</span>
              )}
            </h3>
            {reportsLoading ? (
              <LoadingBlock />
            ) : reportsError ? (
              <Alert tone="danger">{reportsError}</Alert>
            ) : own.length === 0 ? (
              <p className="text-sm text-ink-500">Nenhum relatório de viagem para este agente.</p>
            ) : (
              <ul className="space-y-3">
                {own.map((r) => (
                  <li key={r.id} className="rounded-lg border border-ink-200">
                    <div className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
                      <div className="min-w-0">
                        <p className="font-medium text-ink-900">
                          Solicitação #{r.detail.solicitation.id} · {r.detail.solicitation.destino}
                        </p>
                        <p className="tabular mt-0.5 text-xs text-ink-500">
                          Viagem {formatDateOnly(r.detail.solicitation.dataIda)} a{" "}
                          {formatDateOnly(r.detail.solicitation.dataVolta)} · Prazo do relatório{" "}
                          {formatDateOnly(r.prazoLimite)}
                        </p>
                      </div>
                      <StatusBadge kind="report" status={r.status} />
                    </div>
                    {r.history.length > 0 && (
                      <details className="group border-t border-ink-100">
                        <summary className="cursor-pointer select-none px-4 py-2 text-sm font-medium text-brand-800 hover:bg-ink-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500">
                          Histórico ({r.history.length})
                        </summary>
                        <ol className="space-y-3 px-4 pb-4 pt-1">
                          {r.history.map((h) => (
                            <li key={h.id} className="border-l-2 border-ink-200 pl-3">
                              <p className="text-sm text-ink-900">
                                <span className="font-medium">{h.acao.replace(/_/g, " ").toLowerCase()}</span>
                                <span className="text-ink-500"> · {personName(h.user)}</span>
                              </p>
                              <p className="tabular text-xs text-ink-500">{formatDateTime(h.data)}</p>
                              {h.observacao && (
                                <p className="mt-1 whitespace-pre-line text-sm text-ink-700">{h.observacao}</p>
                              )}
                              {!!h.erros?.length && (
                                <div className="mt-1.5 flex flex-wrap gap-1">
                                  {h.erros.map((e) => (
                                    <Badge key={e.tipoErro.id} tone="danger">
                                      {e.tipoErro.nome}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                            </li>
                          ))}
                        </ol>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
}

export default function Agents() {
  const { activeRole } = useAuthStore();
  const isAdmin = activeRole === "ADMIN";
  const canManage = can.manageUsers(activeRole);
  const canInvite = activeRole === "ADMIN" || activeRole === "FINANCEIRO";
  const readOnly = !canManage;
  const isCoord = activeRole === "COORDENACAO";

  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [agents, setAgents] = useState<UserRecord[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [cargos, setCargos] = useState<Cargo[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [filter, setFilter] = useState("");

  const { register, handleSubmit, reset, setValue } = useForm<AgentForm>({ defaultValues: EMPTY_FORM });
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [cpfError, setCpfError] = useState("");

  // Consulta (somente leitura)
  const [viewing, setViewing] = useState<UserRecord | null>(null);
  const [reports, setReports] = useState<TravelReport[] | null>(null);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState("");

  const editingId = editingUser?.id ?? null;

  const loadData = useCallback(async () => {
    try {
      const usersReq = api.get<UserRecord[]>("/users");
      if (canManage) {
        const [userData, bankData, courseData, cargoData] = await Promise.all([
          usersReq,
          api.get<Bank[]>("/bancos"),
          api.get<Course[]>("/cursos"),
          api.get<Cargo[]>("/cargos"),
        ]);
        setBanks(bankData.data);
        setCourses(courseData.data);
        setCargos(cargoData.data);
        setAgents(userData.data);
      } else {
        setAgents((await usersReq).data);
      }
    } catch (err) {
      toast.error("Erro ao carregar dados.", apiError(err, "Tente novamente em instantes."));
    } finally {
      setListLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    setListLoading(true);
    setEditingUser(null);
    setViewing(null);
    setReports(null);
    reset(EMPTY_FORM);
    loadData();
  }, [loadData, activeRole, reset]);

  const openDetails = async (u: UserRecord) => {
    setViewing(u);
    if (reports !== null || reportsLoading) return;
    setReportsLoading(true);
    setReportsError("");
    try {
      setReports((await api.get<TravelReport[]>("/relatorios")).data);
    } catch (err) {
      setReportsError(apiError(err, "Não foi possível carregar os relatórios."));
    } finally {
      setReportsLoading(false);
    }
  };

  const handleCpfMask = (event: ChangeEvent<HTMLInputElement>) => {
    let value = event.target.value.replace(/\D/g, "");
    if (value.length > 11) value = value.slice(0, 11);
    if (value.length > 9) value = value.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, "$1.$2.$3-$4");
    else if (value.length > 6) value = value.replace(/(\d{3})(\d{3})(\d{1,3})/, "$1.$2.$3");
    else if (value.length > 3) value = value.replace(/(\d{3})(\d{1,3})/, "$1.$2");

    event.target.value = value;
    setValue("cpf", value);
    setCpfError("");
  };

  const handleCpfBlur = (event: FocusEvent<HTMLInputElement>) => {
    const value = event.target.value;
    if (value && !validateCPF(value)) setCpfError("CPF inválido. Verifique os números.");
  };

  const handleEdit = (user: UserRecord) => {
    setEditingUser(user);
    setErrorMessage("");
    setCpfError("");
    reset({
      firstName: user.firstName ?? "",
      lastName: user.lastName ?? "",
      nomeSocial: user.nomeSocial || "",
      cpf: user.cpf ? formatCPF(user.cpf) : "",
      email: user.email,
      roles: extraRoles(user.roles),
      courseId: user.courseId || "",
      cargoId: user.cargoId || "",
      bankId: user.bankId || "",
      agencia: user.agencia || "",
      conta: user.conta || "",
    });
    scrollToTop();
  };

  const cancelEdit = () => {
    setEditingUser(null);
    reset(EMPTY_FORM);
    setCpfError("");
    setErrorMessage("");
  };

  // E-mail de conta já ativada: só o administrador altera (evita tomada de conta)
  const emailLocked = !!editingUser && editingUser.status !== "PENDENTE" && !isAdmin;

  const onSubmit = async (data: AgentForm) => {
    setErrorMessage("");
    if (!validateCPF(data.cpf ?? "")) {
      setErrorMessage("CPF inválido. Verifique os números.");
      return;
    }

    setLoading(true);
    try {
      // A senha é definida pelo próprio agente via link de convite
      const selected = extraRoles(Array.isArray(data.roles) ? data.roles : data.roles ? [data.roles] : []);
      // Perfis: só o administrador envia (o backend recusa de outros perfis). Na edição, só quando mudaram,
      // pois a troca de perfis encerra as sessões abertas do usuário.
      const sendRoles = isAdmin && (!editingUser || !sameRoles(selected, extraRoles(editingUser.roles)));
      const payload = {
        firstName: data.firstName,
        lastName: data.lastName,
        nomeSocial: data.nomeSocial,
        cpf: String(data.cpf).replace(/\D/g, ""),
        courseId: data.courseId ? Number(data.courseId) : null,
        cargoId: data.cargoId ? Number(data.cargoId) : null,
        bankId: data.bankId ? Number(data.bankId) : null,
        agencia: data.agencia,
        conta: data.conta,
        ...(!emailLocked && { email: data.email }),
        ...(sendRoles && { roles: selected }),
      };

      if (editingUser) {
        await api.put(`/users/${editingUser.id}`, payload);
        toast.success("Dados do agente atualizados.");
      } else {
        const { data: created } = await api.post<{ message: string; inviteSent: boolean }>("/users", payload);
        if (created.inviteSent) toast.success("Agente cadastrado.", "O convite para definir a senha foi enviado por e-mail.");
        else toast.info("Agente cadastrado.", created.message);
      }

      cancelEdit();
      loadData();
    } catch (e) {
      setErrorMessage(apiError(e, "Erro desconhecido ao salvar agente."));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (u: UserRecord) => {
    const ok = await confirmDialog({
      title: "Remover este usuário?",
      description: `${personName(u)} perderá o acesso ao sistema.`,
      confirmLabel: "Remover",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/users/${u.id}`);
      toast.success("Usuário removido.");
      if (editingId === u.id) cancelEdit();
      loadData();
    } catch (err) {
      toast.error("Não foi possível excluir.", apiError(err, "Este usuário pode ter viagens vinculadas. Considere bloqueá-lo."));
    }
  };

  const toggleBlock = async (u: UserRecord) => {
    const blocking = u.status !== "BLOQUEADO";
    const ok = await confirmDialog({
      title: blocking ? "Bloquear o acesso deste usuário?" : "Reativar o acesso deste usuário?",
      description: blocking
        ? "A sessão aberta é encerrada na hora. O histórico de viagens é preservado."
        : "O usuário volta a entrar com a senha atual.",
      confirmLabel: blocking ? "Bloquear" : "Reativar",
      tone: blocking ? "danger" : "default",
    });
    if (!ok) return;
    try {
      await api.patch(`/users/${u.id}/status`, { status: blocking ? "BLOQUEADO" : "ATIVO" });
      toast.success(blocking ? "Acesso bloqueado." : "Acesso reativado.");
      loadData();
    } catch (err) {
      toast.error("Não foi possível alterar o acesso.", apiError(err, "Tente novamente."));
    }
  };

  const resendInvite = async (u: UserRecord) => {
    try {
      await api.post(`/users/${u.id}/convite`);
      toast.success("Convite reenviado.", u.email);
    } catch (err) {
      toast.error("Não foi possível reenviar o convite.", apiError(err, "Tente novamente."));
    }
  };

  const q = filter.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, "");
  const visible = q
    ? agents.filter(
        (u) =>
          `${u.nomeSocial ?? ""} ${u.firstName ?? ""} ${u.lastName ?? ""} ${u.email} ${u.cargo?.nome ?? ""} ${u.course?.nome ?? ""}`
            .toLowerCase()
            .includes(q) ||
          (!!qDigits && (u.cpf ?? "").includes(qDigits)),
      )
    : agents;

  const searchBox = (
    <div className="relative">
      <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
      <Input
        type="search"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder={readOnly ? "Nome, e-mail, cargo ou curso" : "Nome, e-mail ou CPF"}
        aria-label="Filtrar agentes"
        className="h-9 w-56 pl-9"
      />
    </div>
  );

  // ---------- Somente leitura (Coordenação / Direção) ----------
  if (readOnly) {
    return (
      <>
        <PageHeader
          eyebrow="Consulta"
          title={isCoord ? "Agentes do curso" : "Agentes"}
          description={
            isCoord
              ? "Agentes vinculados ao curso que você coordena: dados cadastrais e relatórios de viagem."
              : "Agentes cadastrados: dados cadastrais e relatórios de viagem."
          }
          icon={<Users size={22} />}
        />
        <Card>
          <CardHeader
            title="Agentes"
            description={listLoading ? undefined : `${agents.length} agente(s)`}
            actions={searchBox}
          />
          {listLoading ? (
            <LoadingBlock />
          ) : visible.length === 0 ? (
            <EmptyState title={q ? "Nenhum agente corresponde ao filtro." : "Nenhum agente encontrado."} />
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Nome</TH>
                  <TH>Cargo</TH>
                  <TH>Curso</TH>
                  <TH>Contato</TH>
                  <TH>Situação</TH>
                  <TH className="text-right">
                    <span className="sr-only">Ações</span>
                  </TH>
                </tr>
              </THead>
              <TBody>
                {visible.map((u) => (
                  <TR key={u.id}>
                    <TD className="font-medium text-ink-900">{personName(u)}</TD>
                    <TD className="text-ink-700">{u.cargo?.nome ?? "—"}</TD>
                    <TD className="text-ink-700">{u.course?.nome ?? "—"}</TD>
                    <TD>
                      <p className="text-ink-700">{u.email}</p>
                      {(u.celular || u.telefone) && (
                        <p className="tabular mt-0.5 text-xs text-ink-500">{u.celular || u.telefone}</p>
                      )}
                    </TD>
                    <TD>
                      <UserStatusBadge status={u.status} />
                    </TD>
                    <TD className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<Eye size={15} />}
                        onClick={() => openDetails(u)}
                        className="whitespace-nowrap">
                        Ver dados e relatórios
                        <span className="sr-only"> de {personName(u)}</span>
                      </Button>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
        <AgentDetailsModal
          agent={viewing}
          reports={reports ?? []}
          reportsLoading={reportsLoading}
          reportsError={reportsError}
          onClose={() => setViewing(null)}
        />
      </>
    );
  }

  // ---------- Gestão (Administração / Financeiro) ----------
  return (
    <>
      <PageHeader
        eyebrow="Cadastros"
        title="Agentes"
        description="Servidores, professores e tutores que participam das viagens. Todo usuário é agente; outros perfis são concedidos pela administração."
        icon={<Users size={22} />}
      />

      <Card className={cn("mb-6 transition-colors", editingId && "border-brand-300 ring-1 ring-brand-200")}>
        <form onSubmit={handleSubmit(onSubmit)}>
          <CardHeader
            title={editingId ? "Editando agente" : "Novo agente"}
            description={
              editingId
                ? "Altere os dados e salve. O e-mail é o login do usuário."
                : "Um convite será enviado ao e-mail informado para o agente definir a própria senha."
            }
            actions={
              editingId && (
                <Button variant="ghost" size="sm" onClick={cancelEdit} icon={<X size={15} />}>
                  Cancelar edição
                </Button>
              )
            }
          />
          <CardBody className="space-y-5">
            {errorMessage && <Alert tone="danger">{errorMessage}</Alert>}

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <Field label="Nome civil" required>
                <Input {...register("firstName")} required autoComplete="off" />
              </Field>
              <Field label="Sobrenome" required>
                <Input {...register("lastName")} required autoComplete="off" />
              </Field>
              <Field label="Nome social" hint="Opcional. Exibido no lugar do nome civil.">
                <Input {...register("nomeSocial")} placeholder="Como prefere ser chamado" />
              </Field>

              <Field label="CPF" required error={cpfError || undefined}>
                <Input
                  {...register("cpf")}
                  onChange={handleCpfMask}
                  onBlur={handleCpfBlur}
                  required
                  inputMode="numeric"
                  maxLength={14}
                  placeholder="000.000.000-00"
                  className="tabular"
                />
              </Field>
              <Field
                label="E-mail"
                required
                className="md:col-span-2"
                hint={emailLocked ? "Conta já ativada: somente a administração pode alterar o e-mail." : undefined}>
                <Input type="email" {...register("email")} required disabled={emailLocked} />
              </Field>

              <Field label="Curso" className="md:col-span-2">
                <Select {...register("courseId")}>
                  <option value="">Sem vínculo específico</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Cargo" hint="Define se o agente pode ser incluído em solicitações de outros cursos.">
                <Select {...register("cargoId")}>
                  <option value="">Selecione o cargo...</option>
                  {cargos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                      {c.qualquerCurso ? " (qualquer curso)" : ""}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {isAdmin && (
              <fieldset className="border-t border-ink-100 pt-5">
                <legend className="text-sm font-medium text-ink-800">Perfis adicionais</legend>
                <p className="mb-3 mt-0.5 text-xs text-ink-500">
                  Todo usuário é Agente. Marque os perfis extras que ele poderá ativar pela troca de perfil. O perfil
                  Coordenação também depende do vínculo em Coordenações. Alterar perfis encerra as sessões abertas do
                  usuário.
                </p>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  {EXTRA_ROLES.map((r) => (
                    <label key={r.value} className="inline-flex items-center gap-2 text-sm text-ink-800">
                      <input
                        type="checkbox"
                        value={r.value}
                        {...register("roles")}
                        className="h-4 w-4 rounded border-ink-300 text-brand-700 focus:ring-brand-500"
                      />
                      {r.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <fieldset className="grid grid-cols-1 gap-5 border-t border-ink-100 pt-5 md:grid-cols-3">
              <legend className="sr-only">Dados bancários</legend>
              <Field label="Banco">
                <Select {...register("bankId")}>
                  <option value="">Selecione o banco...</option>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nome}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Agência">
                <Input {...register("agencia")} className="tabular" />
              </Field>
              <Field label="Conta">
                <Input {...register("conta")} className="tabular" />
              </Field>
            </fieldset>
          </CardBody>
          <CardFooter>
            {editingId && (
              <Button variant="outline" onClick={cancelEdit}>
                Cancelar
              </Button>
            )}
            <Button
              type="submit"
              loading={loading}
              disabled={!!cpfError}
              icon={editingId ? <Pencil size={16} /> : <Plus size={16} />}>
              {loading ? "Salvando..." : editingId ? "Salvar alterações" : "Cadastrar agente"}
            </Button>
          </CardFooter>
        </form>
      </Card>

      <Card>
        <CardHeader
          title="Cadastrados"
          description={listLoading ? undefined : `${agents.length} usuário(s)`}
          actions={searchBox}
        />
        {listLoading ? (
          <LoadingBlock />
        ) : visible.length === 0 ? (
          <EmptyState title={q ? "Nenhum usuário corresponde ao filtro." : "Nenhum agente encontrado."} />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Nome</TH>
                <TH>CPF</TH>
                <TH>E-mail / vínculo</TH>
                <TH>Perfis</TH>
                <TH className="text-right">
                  <span className="sr-only">Ações</span>
                </TH>
              </tr>
            </THead>
            <TBody>
              {visible.map((u) => {
                const name = personName(u);
                return (
                  <TR key={u.id} className={cn(editingId === u.id && "bg-brand-50/60 hover:bg-brand-50/60")}>
                    <TD>
                      <p className="font-medium text-ink-900">{name}</p>
                      {u.nomeSocial && (
                        <p className="mt-0.5 text-xs text-ink-500">
                          Registro civil: {u.firstName} {u.lastName}
                        </p>
                      )}
                    </TD>
                    <TD className="tabular whitespace-nowrap text-ink-600">{formatCPF(u.cpf)}</TD>
                    <TD>
                      <p className="text-ink-700">{u.email}</p>
                      {(u.cargo || u.course) && (
                        <p className="mt-0.5 text-xs text-ink-500">
                          {[u.cargo?.nome, u.course?.nome].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </TD>
                    <TD>
                      <div className="flex flex-wrap gap-1">
                        {(u.roles ?? ["AGENTE"]).map((r) => (
                          <Badge key={r} tone={r === "AGENTE" ? "neutral" : "brand"}>
                            {roleLabel(r)}
                          </Badge>
                        ))}
                        {u.status === "PENDENTE" && <Badge tone="warning">Convite pendente</Badge>}
                        {u.status === "BLOQUEADO" && <Badge tone="danger">Bloqueado</Badge>}
                      </div>
                    </TD>
                    <TD>
                      {u.canManage && (
                        <div className="flex justify-end gap-1">
                          {canInvite && u.status === "PENDENTE" && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => resendInvite(u)}
                              aria-label={`Reenviar convite para ${name}`}
                              title="Reenviar convite"
                              className="text-ink-600 hover:text-brand-800">
                              <Mail size={16} />
                            </Button>
                          )}
                          {isAdmin && u.status !== "PENDENTE" && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => toggleBlock(u)}
                              aria-label={`${u.status === "BLOQUEADO" ? "Reativar" : "Bloquear"} ${name}`}
                              title={u.status === "BLOQUEADO" ? "Reativar acesso" : "Bloquear acesso"}
                              className="text-ink-600 hover:text-brand-800">
                              {u.status === "BLOQUEADO" ? <Unlock size={16} /> : <Lock size={16} />}
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleEdit(u)}
                            aria-label={`Editar ${name}`}
                            title="Editar"
                            className="text-ink-600 hover:text-brand-800">
                            <Pencil size={16} />
                          </Button>
                          {isAdmin && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => handleDelete(u)}
                              aria-label={`Remover ${name}`}
                              title="Remover"
                              className="text-ink-500 hover:bg-red-50 hover:text-red-700">
                              <Trash2 size={16} />
                            </Button>
                          )}
                        </div>
                      )}
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
