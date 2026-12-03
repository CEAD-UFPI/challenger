import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { apiError } from "../lib/utils";
import api from "../services/api";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  PageHeader,
  confirmDialog,
  toast,
} from "./ui";

interface GenericProps {
  title: string;
  description?: string;
  endpoint: string;
  fieldName: string;
  label: string;
  icon: ReactNode;
}

type Item = { id: number } & Record<string, unknown>;

export default function GenericCadastro({ title, description, endpoint, fieldName, label, icon }: GenericProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("");
  const { register, handleSubmit, reset } = useForm<Record<string, string>>();

  const loadItems = useCallback(async () => {
    try {
      const res = await api.get<Item[]>(`/${endpoint}`);
      setItems(res.data);
    } catch {
      toast.error(`Não foi possível carregar ${title.toLowerCase()}.`);
    } finally {
      setLoadingList(false);
    }
  }, [endpoint, title]);

  // Ao trocar de cadastro (ex.: Bancos → Objetivos), limpa o formulário e recarrega
  useEffect(() => {
    reset();
    setFilter("");
    setLoadingList(true);
    loadItems();
  }, [endpoint, fieldName, reset, loadItems]);

  const onSubmit = async (data: Record<string, string>) => {
    setSaving(true);
    try {
      // Envia somente o campo do cadastro
      await api.post(`/${endpoint}`, { [fieldName]: data[fieldName] });
      reset();
      toast.success("Registro cadastrado.");
      loadItems();
    } catch (err) {
      toast.error("Erro ao salvar.", apiError(err, "Verifique se já não existe um registro com este nome."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: Item) => {
    const ok = await confirmDialog({
      title: "Excluir registro?",
      description: `"${String(item[fieldName] ?? "")}" será removido. Esta ação não pode ser desfeita.`,
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/${endpoint}/${item.id}`);
      toast.success("Registro excluído.");
      loadItems();
    } catch (err) {
      toast.error("Erro ao excluir.", apiError(err, "O registro pode estar em uso."));
    }
  };

  const visible = filter
    ? items.filter((i) =>
        String(i[fieldName] ?? "")
          .toLowerCase()
          .includes(filter.toLowerCase()),
      )
    : items;

  return (
    <>
      <PageHeader eyebrow="Cadastros" title={title} description={description} icon={icon} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="h-fit lg:sticky lg:top-6">
          <form onSubmit={handleSubmit(onSubmit)}>
            <CardHeader title="Novo registro" />
            <CardBody className="space-y-4">
              <Field label={label} required>
                <Input {...register(fieldName)} required placeholder={`Informe ${label.toLowerCase()}`} />
              </Field>
              <Button type="submit" loading={saving} icon={<Plus size={16} />} className="w-full">
                {saving ? "Salvando..." : "Cadastrar"}
              </Button>
            </CardBody>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Registros"
            description={loadingList ? undefined : `${items.length} ${items.length === 1 ? "registro" : "registros"}`}
            actions={
              items.length > 6 && (
                <Input
                  type="search"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filtrar..."
                  aria-label={`Filtrar ${title.toLowerCase()}`}
                  className="h-9 w-48"
                />
              )
            }
          />
          {loadingList ? (
            <LoadingBlock />
          ) : visible.length === 0 ? (
            <EmptyState
              title={filter ? "Nenhum resultado para o filtro." : "Nenhum registro cadastrado."}
              description={filter ? undefined : "Use o formulário ao lado para adicionar o primeiro."}
            />
          ) : (
            <ul className="max-h-[560px] divide-y divide-ink-100 overflow-y-auto">
              {visible.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-ink-25 sm:px-6">
                  <span className="min-w-0 break-words text-[15px] text-ink-900">{String(item[fieldName] ?? "")}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleDelete(item)}
                    aria-label={`Excluir ${String(item[fieldName] ?? "")}`}
                    className="shrink-0 text-ink-500 hover:bg-red-50 hover:text-red-700">
                    <Trash2 size={16} />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
