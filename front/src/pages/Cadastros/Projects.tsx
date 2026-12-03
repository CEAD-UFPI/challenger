import { Briefcase, CalendarRange, Landmark, Pencil, Plus, Receipt, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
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
import { apiError, cn, formatCurrency, formatDateOnly, formatDateTime, personName, scrollToTop } from "../../lib/utils";
import api from "../../services/api";
import { useAuthStore } from "../../store/authStore";
import type { Project, ProjectMovement } from "../../types";

interface ProjectForm {
  nomeDoProjeto: string;
  numTed: string;
  contaCorrente: string;
  saldo: string | number;
  dtInicial: string;
  dtFinal: string;
}

const toDateInput = (iso: string) => new Date(iso).toISOString().split("T")[0];

const isNegative = (v: Project["saldo"]) => v !== undefined && Number(v) < 0;

/** Extrato de movimentações do projeto (débitos dos relatórios conferidos pela FADEX). */
function StatementModal({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const [items, setItems] = useState<ProjectMovement[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    setItems([]);
    api
      .get<ProjectMovement[]>(`/projetos/${project.id}/movimentacoes`)
      .then((r) => !cancelled && setItems(r.data))
      .catch((e) => !cancelled && setError(apiError(e, "Não foi possível carregar o extrato.")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [project]);

  return (
    <Modal
      open={!!project}
      onClose={onClose}
      size="xl"
      title={project ? `Extrato · ${project.nomeDoProjeto}` : "Extrato"}
      description={
        project && (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="tabular">TED {project.numTed}</span>
            <span aria-hidden>·</span>
            <span>
              Saldo atual:{" "}
              <strong className={cn("tabular", isNegative(project.saldo) ? "text-red-700" : "text-ink-900")}>
                {formatCurrency(project.saldo)}
              </strong>
            </span>
            {isNegative(project.saldo) && <Badge tone="danger">Saldo negativo</Badge>}
          </span>
        )
      }
      footer={
        <Button variant="outline" onClick={onClose}>
          Fechar
        </Button>
      }>
      {loading ? (
        <LoadingBlock />
      ) : error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Receipt size={22} />}
          title="Nenhuma movimentação registrada."
          description="Os débitos aparecem quando a FADEX confere os relatórios de viagem."
        />
      ) : (
        <div className="-mx-5 sm:-mx-6">
          <Table>
            <THead>
              <tr>
                <TH>Data</TH>
                <TH>Descrição</TH>
                <TH className="text-right">Valor</TH>
                <TH className="text-right">Saldo após</TH>
                <TH>Responsável</TH>
              </tr>
            </THead>
            <TBody>
              {items.map((m) => {
                const debit = Number(m.valor) < 0;
                return (
                  <TR key={m.id}>
                    <TD className="tabular whitespace-nowrap text-ink-600">{formatDateTime(m.data)}</TD>
                    <TD>
                      <p className="text-ink-900">{m.descricao}</p>
                      {m.reportId && <p className="mt-0.5 text-xs text-ink-500">Relatório #{m.reportId}</p>}
                    </TD>
                    <TD
                      className={cn(
                        "tabular whitespace-nowrap text-right font-semibold",
                        debit ? "text-red-700" : "text-emerald-700",
                      )}>
                      {debit ? "" : "+"}
                      {formatCurrency(m.valor)}
                      <span className="sr-only">{debit ? " (débito)" : " (crédito)"}</span>
                    </TD>
                    <TD
                      className={cn(
                        "tabular whitespace-nowrap text-right",
                        isNegative(m.saldoApos) ? "font-semibold text-red-700" : "text-ink-800",
                      )}>
                      {formatCurrency(m.saldoApos)}
                    </TD>
                    <TD className="whitespace-nowrap text-ink-700">{m.user ? personName(m.user) : "—"}</TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </div>
      )}
    </Modal>
  );
}

export default function Projects() {
  const { activeRole } = useAuthStore();
  const canEdit = can.manageCatalogs(activeRole);
  const canStatement = can.viewProjectStatement(activeRole);
  const [statementOf, setStatementOf] = useState<Project | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const { register, handleSubmit, reset, setValue } = useForm<ProjectForm>();
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const loadProjects = useCallback(async () => {
    try {
      const response = await api.get<Project[]>("/projetos");
      setProjects(response.data);
    } catch (e) {
      toast.error("Erro ao carregar projetos.", apiError(e, "Tente novamente em instantes."));
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleEdit = (p: Project) => {
    setEditingId(p.id);
    setValue("nomeDoProjeto", p.nomeDoProjeto);
    setValue("numTed", p.numTed);
    setValue("contaCorrente", p.contaCorrente);
    setValue("saldo", p.saldo ?? 0);
    setValue("dtInicial", toDateInput(p.dtInicial));
    setValue("dtFinal", toDateInput(p.dtFinal));
    scrollToTop();
  };

  const cancelEdit = () => {
    setEditingId(null);
    reset();
  };

  const onSubmit = async (data: ProjectForm) => {
    setLoading(true);
    try {
      const payload = {
        ...data,
        dtInicial: new Date(data.dtInicial),
        dtFinal: new Date(data.dtFinal),
        saldo: parseFloat(String(data.saldo)),
      };

      if (editingId) {
        await api.put(`/projetos/${editingId}`, payload);
        toast.success("Projeto atualizado.");
      } else {
        await api.post("/projetos", payload);
        toast.success("Projeto cadastrado.");
      }

      reset();
      setEditingId(null);
      loadProjects();
    } catch (e) {
      toast.error("Erro ao salvar projeto.", apiError(e, "Verifique os dados informados."));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (p: Project) => {
    const ok = await confirmDialog({
      title: "Excluir este projeto?",
      description: `${p.nomeDoProjeto} (TED ${p.numTed}) será removido. Esta ação não pode ser desfeita.`,
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/projetos/${p.id}`);
      toast.success("Projeto excluído.");
      loadProjects();
    } catch (e) {
      toast.error("Erro ao excluir.", apiError(e, "O projeto pode ter solicitações vinculadas."));
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Cadastros"
        title="Projetos e TEDs"
        description="Orçamentos que custeiam as diárias e passagens."
        icon={<Briefcase size={22} />}
      />

      {canEdit && (
      <Card className={cn("mb-8", editingId && "border-brand-300 ring-1 ring-brand-200")}>
        <form onSubmit={handleSubmit(onSubmit)}>
          <CardHeader
            title={editingId ? "Editando projeto" : "Novo projeto"}
            actions={
              editingId && (
                <Button variant="ghost" size="sm" onClick={cancelEdit} icon={<X size={15} />}>
                  Cancelar edição
                </Button>
              )
            }
          />
          <CardBody>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <Field label="Nome do projeto" required>
                <Input {...register("nomeDoProjeto")} placeholder="Ex.: Projeto Pesquisa X" required />
              </Field>
              <Field label="Número do TED" required>
                <Input {...register("numTed")} placeholder="000/2024" required className="tabular" />
              </Field>
              <Field label="Conta corrente" required>
                <Input {...register("contaCorrente")} placeholder="00000-0" required className="tabular" />
              </Field>
              <Field label="Data inicial" required>
                <Input type="date" {...register("dtInicial")} required />
              </Field>
              <Field label="Data final" required>
                <Input type="date" {...register("dtFinal")} required />
              </Field>
              <Field label="Saldo (R$)" required>
                <Input
                  type="number"
                  step="0.01"
                  inputMode="decimal"
                  {...register("saldo")}
                  placeholder="0,00"
                  required
                  className="tabular"
                />
              </Field>
            </div>
          </CardBody>
          <CardFooter>
            {editingId && (
              <Button variant="outline" onClick={cancelEdit}>
                Cancelar
              </Button>
            )}
            <Button type="submit" loading={loading} icon={editingId ? <Pencil size={16} /> : <Plus size={16} />}>
              {editingId ? "Atualizar projeto" : "Cadastrar projeto"}
            </Button>
          </CardFooter>
        </form>
      </Card>
      )}

      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-base font-semibold text-ink-900">Projetos cadastrados</h2>
        {!listLoading && <span className="text-sm text-ink-500">{projects.length} projeto(s)</span>}
      </div>

      {listLoading ? (
        <LoadingBlock />
      ) : projects.length === 0 ? (
        <Card>
          <EmptyState icon={<Briefcase size={22} />} title="Nenhum projeto cadastrado." />
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <li key={p.id}>
              <Card className={cn("flex h-full flex-col", editingId === p.id && "border-brand-400")}>
                <div className="flex items-start justify-between gap-2 px-5 pt-5">
                  <div className="min-w-0">
                    <h3 className="font-semibold leading-snug text-ink-950">{p.nomeDoProjeto}</h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge tone="brand" className="tabular">
                        TED {p.numTed}
                      </Badge>
                      <Badge tone="neutral" className="tabular">
                        <Landmark size={11} aria-hidden /> {p.contaCorrente}
                      </Badge>
                    </div>
                  </div>
                  <div className="-mr-2 -mt-1 flex shrink-0">
                    {canStatement && p.saldo !== undefined && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setStatementOf(p)}
                        aria-label={`Ver extrato de ${p.nomeDoProjeto}`}
                        title="Extrato"
                        className="text-ink-500 hover:text-brand-800">
                        <Receipt size={15} />
                      </Button>
                    )}
                    {canEdit && (
                    <>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleEdit(p)}
                      aria-label={`Editar ${p.nomeDoProjeto}`}
                      className="text-ink-500 hover:text-brand-800">
                      <Pencil size={15} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleDelete(p)}
                      aria-label={`Excluir ${p.nomeDoProjeto}`}
                      className="text-ink-500 hover:bg-red-50 hover:text-red-700">
                      <Trash2 size={15} />
                    </Button>
                    </>
                    )}
                  </div>
                </div>
                <div className="mt-auto px-5 pb-5 pt-4">
                  <p className="tabular flex items-center gap-1.5 text-sm text-ink-600">
                    <CalendarRange size={14} aria-hidden /> {formatDateOnly(p.dtInicial)} – {formatDateOnly(p.dtFinal)}
                  </p>
                  {p.saldo !== undefined && (
                  <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-ink-100 pt-3">
                    <span className="flex items-center gap-2 text-sm text-ink-600">
                      Saldo disponível
                      {isNegative(p.saldo) && <Badge tone="danger">Saldo negativo</Badge>}
                    </span>
                    <span
                      className={cn(
                        "tabular font-display text-lg font-semibold",
                        isNegative(p.saldo) ? "text-red-700" : "text-ink-950",
                      )}>
                      {formatCurrency(p.saldo)}
                    </span>
                  </div>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <StatementModal project={statementOf} onClose={() => setStatementOf(null)} />
    </>
  );
}
