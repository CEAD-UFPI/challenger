import { isAxiosError } from "axios";
import { FileWarning, Pencil, Plus, Trash2, X } from "lucide-react";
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
  Select,
  Textarea,
  confirmDialog,
  toast,
} from "../../components/ui";
import { APLICA_A, APLICA_A_OPTIONS } from "../../lib/erros";
import { can } from "../../lib/permissions";
import { apiError, cn } from "../../lib/utils";
import api from "../../services/api";
import { useAuthStore } from "../../store/authStore";
import type { ErroAplicaA, TipoErro } from "../../types";

interface TipoErroForm {
  nome: string;
  aplicaA: ErroAplicaA;
  orientacao: string;
  ativo: boolean;
}

const EMPTY: TipoErroForm = { nome: "", aplicaA: "AMBOS", orientacao: "", ativo: true };

export default function TiposErro() {
  const { activeRole } = useAuthStore();
  const canWrite = can.manageCatalogs(activeRole);
  const [items, setItems] = useState<TipoErro[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [filter, setFilter] = useState("");
  const { register, handleSubmit, reset } = useForm<TipoErroForm>({ defaultValues: EMPTY });

  const load = useCallback(async () => {
    try {
      setItems((await api.get<TipoErro[]>("/tipos-erro")).data);
    } catch (e) {
      toast.error("Erro ao carregar os tipos de erro.", apiError(e, "Tente novamente em instantes."));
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

  const handleEdit = (t: TipoErro) => {
    setEditingId(t.id);
    reset({ nome: t.nome, aplicaA: t.aplicaA, orientacao: t.orientacao ?? "", ativo: t.ativo });
  };

  const onSubmit = async (data: TipoErroForm) => {
    setSaving(true);
    try {
      const payload = {
        nome: data.nome.trim(),
        aplicaA: data.aplicaA,
        orientacao: data.orientacao.trim() || null,
        ativo: !!data.ativo,
      };
      if (editingId) {
        await api.put(`/tipos-erro/${editingId}`, payload);
        toast.success("Tipo de erro atualizado.");
      } else {
        await api.post("/tipos-erro", payload);
        toast.success("Tipo de erro cadastrado.");
      }
      cancelEdit();
      load();
    } catch (e) {
      toast.error("Erro ao salvar.", apiError(e, "Verifique se já não existe um tipo com este nome."));
    } finally {
      setSaving(false);
    }
  };

  const setActive = async (t: TipoErro, ativo: boolean) => {
    try {
      await api.put(`/tipos-erro/${t.id}`, {
        nome: t.nome,
        aplicaA: t.aplicaA,
        orientacao: t.orientacao ?? null,
        ativo,
      });
      toast.success(ativo ? "Tipo de erro reativado." : "Tipo de erro desativado.");
      load();
    } catch (e) {
      toast.error("Não foi possível alterar.", apiError(e, "Tente novamente."));
    }
  };

  const handleDelete = async (t: TipoErro) => {
    const ok = await confirmDialog({
      title: "Excluir este tipo de erro?",
      description: `"${t.nome}" será removido. Se já foi usado em alguma devolução, a exclusão será recusada e você poderá desativá-lo.`,
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/tipos-erro/${t.id}`);
      toast.success("Tipo de erro excluído.");
      if (editingId === t.id) cancelEdit();
      load();
    } catch (e) {
      const message = apiError(e, "O tipo de erro pode estar em uso.");
      if (isAxiosError(e) && e.response?.status === 409 && t.ativo) {
        const deactivate = await confirmDialog({
          title: "Não foi possível excluir",
          description: `${message} Deseja desativá-lo? Ele deixa de aparecer nas novas devoluções, mas o histórico é mantido.`,
          confirmLabel: "Desativar",
        });
        if (deactivate) await setActive(t, false);
        return;
      }
      toast.error("Não foi possível excluir.", message);
    }
  };

  const q = filter.trim().toLowerCase();
  const visible = q ? items.filter((t) => t.nome.toLowerCase().includes(q)) : items;

  return (
    <>
      <PageHeader
        eyebrow="Cadastros"
        title="Tipos de erro"
        description="Motivos de devolução marcados ao devolver solicitações e relatórios. A orientação é exibida a quem recebe a devolução."
        icon={<FileWarning size={22} />}
      />

      <div className={cn("grid grid-cols-1 gap-6", canWrite && "lg:grid-cols-3")}>
        {canWrite && (
          <Card className={cn("h-fit lg:sticky lg:top-6", editingId && "border-brand-300 ring-1 ring-brand-200")}>
            <form onSubmit={handleSubmit(onSubmit)}>
              <CardHeader
                title={editingId ? "Editando tipo de erro" : "Novo tipo de erro"}
                actions={
                  editingId && (
                    <Button variant="ghost" size="sm" onClick={cancelEdit} icon={<X size={15} />}>
                      Cancelar
                    </Button>
                  )
                }
              />
              <CardBody className="space-y-4">
                <Field label="Nome" required>
                  <Input {...register("nome")} required maxLength={160} placeholder="Ex.: Comprovante ilegível" />
                </Field>
                <Field label="Aplica-se a" required>
                  <Select {...register("aplicaA")} required>
                    {APLICA_A_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Como corrigir" hint="Orientação mostrada a quem recebe a devolução. Opcional.">
                  <Textarea
                    {...register("orientacao")}
                    rows={4}
                    maxLength={2000}
                    placeholder="Ex.: Digitalize o comprovante em boa resolução, sem cortes."
                  />
                </Field>
                <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-ink-900">
                  <input
                    type="checkbox"
                    {...register("ativo")}
                    className="h-4 w-4 rounded border-ink-300 text-brand-700 focus:ring-brand-500"
                  />
                  Ativo (disponível nas novas devoluções)
                </label>
                <Button
                  type="submit"
                  loading={saving}
                  icon={editingId ? <Pencil size={16} /> : <Plus size={16} />}
                  className="w-full">
                  {editingId ? "Salvar alterações" : "Cadastrar tipo de erro"}
                </Button>
              </CardBody>
            </form>
          </Card>
        )}

        <Card className={cn(canWrite && "lg:col-span-2")}>
          <CardHeader
            title="Tipos cadastrados"
            description={listLoading ? undefined : `${items.length} tipo(s)`}
            actions={
              items.length > 6 && (
                <Input
                  type="search"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filtrar..."
                  aria-label="Filtrar tipos de erro"
                  className="h-9 w-48"
                />
              )
            }
          />
          {listLoading ? (
            <LoadingBlock />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={<FileWarning size={22} />}
              title={q ? "Nenhum resultado para o filtro." : "Nenhum tipo de erro cadastrado."}
            />
          ) : (
            <ul className="divide-y divide-ink-100">
              {visible.map((t) => (
                <li
                  key={t.id}
                  className={cn(
                    "flex items-start justify-between gap-3 px-5 py-4 sm:px-6",
                    editingId === t.id && "bg-brand-50/60",
                  )}>
                  <div className={cn("min-w-0", !t.ativo && "opacity-70")}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink-900">{t.nome}</span>
                      <Badge tone={APLICA_A[t.aplicaA]?.tone ?? "neutral"}>{APLICA_A[t.aplicaA]?.label ?? t.aplicaA}</Badge>
                      {!t.ativo && <Badge tone="muted">Inativo</Badge>}
                    </div>
                    {t.orientacao ? (
                      <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-600">{t.orientacao}</p>
                    ) : (
                      <p className="mt-1 text-sm italic text-ink-500">Sem orientação de correção.</p>
                    )}
                  </div>
                  {canWrite && (
                    <div className="flex shrink-0 gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setActive(t, !t.ativo)}
                        className="text-ink-600 hover:text-brand-800">
                        {t.ativo ? "Desativar" : "Reativar"}
                        <span className="sr-only"> {t.nome}</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => handleEdit(t)}
                        aria-label={`Editar ${t.nome}`}
                        className="text-ink-600 hover:text-brand-800">
                        <Pencil size={16} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => handleDelete(t)}
                        aria-label={`Excluir ${t.nome}`}
                        className="text-ink-500 hover:bg-red-50 hover:text-red-700">
                        <Trash2 size={16} />
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
