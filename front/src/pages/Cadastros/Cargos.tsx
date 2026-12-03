import { BadgeCheck, Pencil, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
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
import { apiError, cn } from "../../lib/utils";
import api from "../../services/api";
import { useAuthStore } from "../../store/authStore";
import type { Cargo } from "../../types";

interface CargoForm {
  nome: string;
  qualquerCurso: boolean;
}

const EMPTY: CargoForm = { nome: "", qualquerCurso: false };

export default function Cargos() {
  const { activeRole } = useAuthStore();
  const canWrite = can.manageCatalogs(activeRole);
  const [items, setItems] = useState<Cargo[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const { register, handleSubmit, reset } = useForm<CargoForm>({ defaultValues: EMPTY });

  const load = useCallback(async () => {
    try {
      setItems((await api.get<Cargo[]>("/cargos")).data);
    } catch (e) {
      toast.error("Erro ao carregar os cargos.", apiError(e, "Tente novamente em instantes."));
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const cancelEdit = () => {
    setEditingId(null);
    reset(EMPTY);
  };

  const handleEdit = (c: Cargo) => {
    setEditingId(c.id);
    reset({ nome: c.nome, qualquerCurso: c.qualquerCurso });
  };

  const onSubmit = async (data: CargoForm) => {
    setSaving(true);
    try {
      const payload = { nome: data.nome.trim(), qualquerCurso: !!data.qualquerCurso };
      if (editingId) {
        await api.put(`/cargos/${editingId}`, payload);
        toast.success("Cargo atualizado.");
      } else {
        await api.post("/cargos", payload);
        toast.success("Cargo cadastrado.");
      }
      cancelEdit();
      load();
    } catch (e) {
      toast.error("Erro ao salvar o cargo.", apiError(e, "Verifique se já não existe um cargo com este nome."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: Cargo) => {
    const ok = await confirmDialog({
      title: "Excluir este cargo?",
      description: `"${c.nome}" será removido. Esta ação não pode ser desfeita.`,
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/cargos/${c.id}`);
      toast.success("Cargo excluído.");
      if (editingId === c.id) cancelEdit();
      load();
    } catch (e) {
      toast.error("Não foi possível excluir.", apiError(e, "O cargo pode estar atribuído a agentes."));
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Cadastros"
        title="Cargos"
        description="Funções dos agentes. O cargo define de quais cursos o agente pode participar em solicitações."
        icon={<BadgeCheck size={22} />}
      />

      <div className={cn("grid grid-cols-1 gap-6", canWrite && "lg:grid-cols-3")}>
        {canWrite && (
          <Card className={cn("h-fit lg:sticky lg:top-6", editingId && "border-brand-300 ring-1 ring-brand-200")}>
            <form onSubmit={handleSubmit(onSubmit)}>
              <CardHeader
                title={editingId ? "Editando cargo" : "Novo cargo"}
                actions={
                  editingId && (
                    <Button variant="ghost" size="sm" onClick={cancelEdit} icon={<X size={15} />}>
                      Cancelar
                    </Button>
                  )
                }
              />
              <CardBody className="space-y-4">
                <Field label="Nome do cargo" required>
                  <Input {...register("nome")} required maxLength={120} placeholder="Ex.: Professor, Tutor" />
                </Field>

                <div className="rounded-lg border border-ink-200 bg-ink-25 p-3.5">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      {...register("qualquerCurso")}
                      aria-describedby="cargo-qualquer-curso-hint"
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-ink-300 text-brand-700 focus:ring-brand-500"
                    />
                    <span className="text-sm font-medium text-ink-900">
                      Pode ser incluído em solicitações de qualquer curso
                    </span>
                  </label>
                  <p id="cargo-qualquer-curso-hint" className="mt-1.5 pl-7 text-xs leading-relaxed text-ink-500">
                    Marque para cargos que atendem vários cursos (ex.: Professor). Desmarcado, o agente só pode ser
                    relacionado em solicitações do próprio curso (ex.: Tutor).
                  </p>
                </div>

                <Button
                  type="submit"
                  loading={saving}
                  icon={editingId ? <Pencil size={16} /> : <Plus size={16} />}
                  className="w-full">
                  {editingId ? "Salvar alterações" : "Cadastrar cargo"}
                </Button>
              </CardBody>
            </form>
          </Card>
        )}

        <Card className={cn(canWrite && "lg:col-span-2")}>
          <CardHeader title="Cargos cadastrados" description={listLoading ? undefined : `${items.length} cargo(s)`} />
          {listLoading ? (
            <LoadingBlock />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<BadgeCheck size={22} />}
              title="Nenhum cargo cadastrado."
              description={canWrite ? "Use o formulário ao lado para adicionar o primeiro." : undefined}
            />
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Cargo</TH>
                  <TH>Participação em solicitações</TH>
                  {canWrite && (
                    <TH className="w-24">
                      <span className="sr-only">Ações</span>
                    </TH>
                  )}
                </tr>
              </THead>
              <TBody>
                {items.map((c) => (
                  <TR key={c.id} className={cn(editingId === c.id && "bg-brand-50/60 hover:bg-brand-50/60")}>
                    <TD className="font-medium text-ink-900">{c.nome}</TD>
                    <TD>
                      {c.qualquerCurso ? (
                        <Badge tone="brand">Qualquer curso</Badge>
                      ) : (
                        <Badge tone="neutral">Somente o próprio curso</Badge>
                      )}
                    </TD>
                    {canWrite && (
                      <TD>
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleEdit(c)}
                            aria-label={`Editar ${c.nome}`}
                            className="text-ink-600 hover:text-brand-800">
                            <Pencil size={16} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleDelete(c)}
                            aria-label={`Excluir ${c.nome}`}
                            className="text-ink-500 hover:bg-red-50 hover:text-red-700">
                            <Trash2 size={16} />
                          </Button>
                        </div>
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
