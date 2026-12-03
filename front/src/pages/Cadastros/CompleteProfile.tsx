import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthShell from "../../components/AuthShell";
import { Alert, Button, Field, Input, buttonStyles } from "../../components/ui";
import { apiError, PASSWORD_HINT, passwordProblem } from "../../lib/utils";
import api from "../../services/api";

interface PasswordForm {
  password: string;
  confirmPassword: string;
}

export default function CompleteProfile() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const { register, handleSubmit } = useForm<PasswordForm>();

  const onSubmit = async (data: PasswordForm) => {
    if (!token) {
      setMessage({ type: "error", text: "Token de segurança ausente. Use o link exato enviado por e-mail." });
      return;
    }
    const problem = passwordProblem(data.password);
    if (problem) {
      setMessage({ type: "error", text: problem });
      return;
    }
    if (data.password !== data.confirmPassword) {
      setMessage({ type: "error", text: "As senhas não coincidem." });
      return;
    }

    setLoading(true);
    setMessage(null);
    try {
      await api.post("/users/completar-cadastro", { token, password: data.password });
      setMessage({ type: "success", text: "Senha criada com sucesso! Redirecionando para o login..." });
      setTimeout(() => navigate("/"), 3000);
    } catch (error) {
      setMessage({ type: "error", text: apiError(error, "Link expirado ou inválido.") });
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthShell title="Link inválido" description="Não foi possível validar o seu convite.">
        <Alert tone="danger" title="Acesso negado">
          O link de confirmação está incompleto ou ausente. Abra novamente o link enviado ao seu e-mail ou peça um novo
          convite à equipe do CEAD.
        </Alert>
        <Link to="/" className={buttonStyles({ variant: "outline", className: "mt-6 w-full" })}>
          <ArrowLeft size={16} aria-hidden /> Ir para o login
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Ative sua conta" description="Defina uma senha para acessar o Challenger pela primeira vez.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        {message && <Alert tone={message.type === "success" ? "success" : "danger"}>{message.text}</Alert>}
        <Field label="Crie uma senha" hint={PASSWORD_HINT}>
          <Input
            type="password"
            autoComplete="new-password"
            required
            autoFocus
            {...register("password")}
            className="h-11"
          />
        </Field>
        <Field label="Confirme a senha">
          <Input
            type="password"
            autoComplete="new-password"
            required
            {...register("confirmPassword")}
            className="h-11"
          />
        </Field>
        <Button type="submit" size="lg" loading={loading} className="w-full">
          {loading ? "Ativando conta..." : "Criar senha e ativar"}
        </Button>
      </form>
    </AuthShell>
  );
}
