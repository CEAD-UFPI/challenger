import { Check, UserPlus, X } from "lucide-react";
import { useState } from "react";
import { apiError, formatCPF, formatDateTime, personName } from "../lib/utils";
import api from "../services/api";
import type { UserRecord } from "../types";
import { Badge, Button, Card, CardHeader, Field, Modal, TBody, TD, TH, THead, TR, Table, Textarea, toast } from "./ui";

/** Fila de autocadastros aguardando a chancela do perfil ativo. */
export default function PendingSignups({ users, onChanged }: { users: UserRecord[]; onChanged: () => void }) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [refusing, setRefusing] = useState<UserRecord | null>(null);
  const [motivo, setMotivo] = useState("");

  if (users.length === 0) return null;

  const decide = async (u: UserRecord, decisao: "LIBERAR" | "RECUSAR", reason?: string) => {
    setBusyId(u.id);
    try {
      await api.patch(`/users/${u.id}/liberacao`, { decisao, ...(reason && { motivo: reason }) });
      if (decisao === "LIBERAR") toast.success("Acesso liberado.", `${personName(u)} já pode entrar no sistema.`);
      else toast.success("Cadastro recusado.", "O cadastro foi removido.");
      setRefusing(null);
      setMotivo("");
      onChanged();
    } catch (err) {
      toast.error("Não foi possível concluir.", apiError(err, "Tente novamente."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <Card className="mb-6 border-amber-300 ring-1 ring-amber-100">
        <CardHeader
          title="Cadastros aguardando liberação"
          icon={<UserPlus size={18} className="text-amber-700" />}
          description={`${users.length} pessoa(s) se cadastraram e aguardam a chancela. Confira os dados antes de liberar: o acesso será sempre de Agente.`}
        />
        <Table>
          <THead>
            <tr>
              <TH>Nome</TH>
              <TH>CPF</TH>
              <TH>Curso / cargo</TH>
              <TH>Cadastro</TH>
              <TH className="text-right">
                <span className="sr-only">Ações</span>
              </TH>
            </tr>
          </THead>
          <TBody>
            {users.map((u) => (
              <TR key={u.id}>
                <TD>
                  <p className="font-medium text-ink-900">{personName(u)}</p>
                  <p className="text-xs text-ink-500">{u.email}</p>
                </TD>
                <TD className="tabular text-ink-700">{formatCPF(u.cpf)}</TD>
                <TD>
                  <p className="text-ink-700">{u.course?.nome ?? "Sem curso"}</p>
                  {u.cargo && (
                    <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-ink-500">
                      {u.cargo.nome}
                      {u.cargo.qualquerCurso && <Badge tone="warning">atua em qualquer curso</Badge>}
                    </p>
                  )}
                </TD>
                <TD className="tabular text-xs text-ink-500">{u.createdAt ? formatDateTime(u.createdAt) : "—"}</TD>
                <TD className="text-right">
                  {u.canApprove ? (
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="success"
                        icon={<Check size={15} />}
                        loading={busyId === u.id}
                        onClick={() => decide(u, "LIBERAR")}>
                        Liberar<span className="sr-only"> {personName(u)}</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<X size={15} />}
                        disabled={busyId === u.id}
                        onClick={() => setRefusing(u)}>
                        Recusar<span className="sr-only"> {personName(u)}</span>
                      </Button>
                    </div>
                  ) : (
                    <span className="text-xs text-ink-500">Liberação pela coordenação do curso</span>
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>

      <Modal
        open={!!refusing}
        onClose={() => setRefusing(null)}
        title="Recusar cadastro?"
        description={refusing ? `${personName(refusing)} · ${refusing.email}` : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setRefusing(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              loading={!!refusing && busyId === refusing.id}
              onClick={() => refusing && decide(refusing, "RECUSAR", motivo.trim())}>
              Recusar cadastro
            </Button>
          </>
        }>
        <p className="mb-4 text-sm text-ink-700">
          O cadastro será removido e a pessoa poderá se cadastrar de novo com os dados corretos.
        </p>
        <Field label="Motivo" hint="Opcional. Enviado à pessoa por e-mail.">
          <Textarea rows={3} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </Field>
      </Modal>
    </>
  );
}
