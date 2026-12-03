import { Link as LinkIcon, Plus, Trash2, UserCog } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Field,
  LoadingBlock,
  PageHeader,
  Select,
  confirmDialog,
  toast,
} from "../../components/ui";
import { apiError, initials, personName } from "../../lib/utils";
import api from "../../services/api";
import type { Course, Solicitant, UserRecord } from "../../types";

interface LinkForm {
  userId: string;
  courseId: string;
}

export default function Solicitants() {
  const [solicitants, setSolicitants] = useState<Solicitant[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const { register, handleSubmit, reset } = useForm<LinkForm>();
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [sData, uData, cData] = await Promise.all([
        api.get<Solicitant[]>("/solicitantes").catch(() => ({ data: [] as Solicitant[] })),
        api.get<UserRecord[]>("/users"),
        api.get<Course[]>("/cursos"),
      ]);
      setSolicitants(sData.data);
      setUsers(uData.data);
      setCourses(cData.data);
    } catch (err) {
      toast.error("Erro ao carregar listas.", apiError(err, "Verifique se o servidor está disponível."));
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onSubmit = async (data: LinkForm) => {
    setLoading(true);
    try {
      await api.post("/solicitantes", {
        userId: Number(data.userId),
        courseId: Number(data.courseId),
      });
      reset();
      toast.success("Coordenação vinculada.", "O usuário já pode alternar para o perfil Coordenação.");
      loadData();
    } catch (e) {
      toast.error("Não foi possível vincular.", apiError(e, "Cada usuário pode coordenar apenas um curso."));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (s: Solicitant) => {
    const ok = await confirmDialog({
      title: "Remover esta coordenação?",
      description: `${personName(s.user)} perderá o perfil Coordenação de ${s.course?.nome ?? "este curso"} e não poderá mais criar solicitações nem conferir relatórios por ele.`,
      confirmLabel: "Remover",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/solicitantes/${s.id}`);
      toast.success("Coordenação removida.");
      loadData();
    } catch (e) {
      toast.error("Erro ao remover.", apiError(e, "Tente novamente."));
    }
  };

  const linked = new Set(solicitants.map((s) => s.userId));
  const availableUsers = users.filter((u) => !linked.has(u.id) && u.status !== "BLOQUEADO");

  return (
    <>
      <PageHeader
        eyebrow="Cadastros"
        title="Coordenações"
        description="Vínculo entre o coordenador e o curso que ele coordena."
        icon={<UserCog size={22} />}
      />

      <Alert tone="info" className="mb-6">
        Vincular um usuário a um curso habilita para ele o perfil <strong>Coordenação</strong> daquele curso: criar
        solicitações de viagem e conferir os relatórios dos agentes do curso. Cada usuário coordena apenas um curso; para
        trocar, remova o vínculo atual e crie outro.
      </Alert>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="h-fit lg:sticky lg:top-6">
          <form onSubmit={handleSubmit(onSubmit)}>
            <CardHeader title="Nova coordenação" />
            <CardBody className="space-y-4">
              <Field label="Coordenador(a)" required hint="Só aparecem usuários que ainda não coordenam um curso.">
                <Select {...register("userId")} required>
                  <option value="">Selecione o usuário...</option>
                  {availableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {personName(u)}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="flex justify-center text-ink-300" aria-hidden>
                <LinkIcon size={18} />
              </div>
              <Field label="Curso coordenado" required>
                <Select {...register("courseId")} required>
                  <option value="">Selecione o curso...</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </Select>
              </Field>
              <Button type="submit" loading={loading} icon={<Plus size={16} />} className="w-full">
                {loading ? "Vinculando..." : "Vincular coordenação"}
              </Button>
            </CardBody>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Coordenações ativas"
            description={listLoading ? undefined : `${solicitants.length} coordenação(ões)`}
          />
          {listLoading ? (
            <LoadingBlock />
          ) : solicitants.length === 0 ? (
            <EmptyState title="Nenhuma coordenação vinculada." />
          ) : (
            <ul className="divide-y divide-ink-100">
              {solicitants.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-ink-25 sm:px-6">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-800">
                      {initials(personName(s.user))}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink-900">
                        {personName(s.user)}
                      </p>
                      <p className="truncate text-sm text-ink-500">Coordena {s.course?.nome ?? "—"}</p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleDelete(s)}
                    aria-label={`Remover coordenação de ${personName(s.user)}`}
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
