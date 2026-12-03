import { KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { apiError, PASSWORD_HINT, passwordProblem } from "../lib/utils";
import api from "../services/api";
import { useAuthStore } from "../store/authStore";
import { Alert, Button, Card, CardBody, CardFooter, CardHeader, Field, Input } from "./ui";

export default function ChangePasswordForm() {
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const problem = passwordProblem(novaSenha);
    if (problem) return setMessage({ type: "error", text: problem });
    if (novaSenha !== confirmacao) {
      return setMessage({ type: "error", text: "A confirmação não confere com a nova senha." });
    }

    setSaving(true);
    try {
      const { data } = await api.put<{ token?: string }>("/me/senha", { senhaAtual, novaSenha });
      if (data.token) useAuthStore.getState().setToken(data.token);
      setMessage({ type: "success", text: "Senha alterada. As sessões abertas em outros dispositivos foram encerradas." });
      setSenhaAtual("");
      setNovaSenha("");
      setConfirmacao("");
    } catch (err) {
      setMessage({ type: "error", text: apiError(err, "Erro ao alterar a senha.") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <form onSubmit={handleSubmit}>
        <CardHeader
          icon={<KeyRound size={18} />}
          title="Alterar senha"
          description={"Por segurança, informe a senha atual. " + PASSWORD_HINT}
        />
        <CardBody className="space-y-4">
          {message && <Alert tone={message.type === "success" ? "success" : "danger"}>{message.text}</Alert>}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Field label="Senha atual" required>
              <Input
                type="password"
                autoComplete="current-password"
                required
                value={senhaAtual}
                onChange={(e) => setSenhaAtual(e.target.value)}
              />
            </Field>
            <Field label="Nova senha" required>
              <Input
                type="password"
                autoComplete="new-password"
                required
                value={novaSenha}
                onChange={(e) => setNovaSenha(e.target.value)}
              />
            </Field>
            <Field label="Confirmar nova senha" required>
              <Input
                type="password"
                autoComplete="new-password"
                required
                value={confirmacao}
                onChange={(e) => setConfirmacao(e.target.value)}
              />
            </Field>
          </div>
        </CardBody>
        <CardFooter>
          <Button type="submit" loading={saving} icon={<KeyRound size={16} />}>
            {saving ? "Alterando..." : "Alterar senha"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
