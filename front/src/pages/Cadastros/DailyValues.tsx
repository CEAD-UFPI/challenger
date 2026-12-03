import { Banknote, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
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
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
  confirmDialog,
  toast,
} from "../../components/ui";
import { apiError, formatCurrency } from "../../lib/utils";
import api from "../../services/api";
import type { DailyRateType } from "../../types";

interface DailyForm {
  nome: string;
  valor: string;
}

export default function DailyValues() {
  const [items, setItems] = useState<DailyRateType[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const { register, handleSubmit, reset } = useForm<DailyForm>();
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems((await api.get<DailyRateType[]>("/tipos-diaria")).data);
    } catch {
      toast.error("Erro ao carregar os tipos de diária.");
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onSubmit = async (data: DailyForm) => {
    setLoading(true);
    try {
      await api.post("/tipos-diaria", { ...data, valor: parseFloat(data.valor) });
      reset();
      toast.success("Tipo de diária cadastrado.");
      load();
    } catch (e) {
      toast.error("Erro ao salvar.", apiError(e, "Verifique os dados informados."));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (item: DailyRateType) => {
    const ok = await confirmDialog({
      title: "Excluir tipo de diária?",
      description: `"${item.nome}" será removido da tabela. Solicitações existentes mantêm o valor registrado.`,
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/tipos-diaria/${item.id}`);
      toast.success("Tipo de diária excluído.");
      load();
    } catch (e) {
      toast.error("Erro ao excluir.", apiError(e, "O tipo pode estar em uso."));
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Cadastros"
        title="Tabela de diárias"
        description="Valores unitários usados no cálculo das solicitações."
        icon={<Banknote size={22} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <form onSubmit={handleSubmit(onSubmit)}>
            <CardHeader title="Novo tipo de diária" />
            <CardBody className="space-y-4">
              <Field label="Descrição" required>
                <Input {...register("nome")} required placeholder="Ex.: Diária nacional – professor" />
              </Field>
              <Field label="Valor (R$)" required>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  {...register("valor")}
                  required
                  placeholder="0,00"
                  className="tabular"
                />
              </Field>
              <Button type="submit" loading={loading} icon={<Plus size={16} />} className="w-full">
                Adicionar
              </Button>
            </CardBody>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Tipos cadastrados" description={listLoading ? undefined : `${items.length} tipo(s)`} />
          {listLoading ? (
            <LoadingBlock />
          ) : items.length === 0 ? (
            <EmptyState title="Nenhum tipo de diária cadastrado." />
          ) : (
            <Table>
              <THead>
                <tr>
                  <TH>Tipo</TH>
                  <TH className="text-right">Valor</TH>
                  <TH className="w-12">
                    <span className="sr-only">Ações</span>
                  </TH>
                </tr>
              </THead>
              <TBody>
                {items.map((i) => (
                  <TR key={i.id}>
                    <TD className="font-medium text-ink-900">{i.nome}</TD>
                    <TD className="tabular text-right font-semibold text-ink-900">{formatCurrency(i.valor)}</TD>
                    <TD className="text-right">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => handleDelete(i)}
                        aria-label={`Excluir ${i.nome}`}
                        className="text-ink-500 hover:bg-red-50 hover:text-red-700">
                        <Trash2 size={16} />
                      </Button>
                    </TD>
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
