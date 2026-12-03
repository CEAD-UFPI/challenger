import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthShell from "../components/AuthShell";
import { Alert, Button, Field, Input, buttonStyles } from "../components/ui";
import { apiError, PASSWORD_HINT, passwordProblem } from "../lib/utils";
import api from "../services/api";

interface PasswordForm {
  password: string;
  confirmPassword: string;
}

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const { register, handleSubmit } = useForm<PasswordForm>();

  const onSubmit = async (data: PasswordForm) => {
    if (!token) {
      setMessage({ type: "error", text: "Link inválido: token ausente." });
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
    try {
      await api.post("/auth/reset-password", { token, password: data.password });
      setMessage({ type: "success", text: "Senha atualizada! Redirecionando para o login..." });
      setTimeout(() => navigate("/"), 2000);
    } catch (error) {
      setMessage({ type: "error", text: apiError(error, "Erro ao redefinir. O link pode ter expirado.") });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Nova senha" description={"Defina uma nova senha de acesso. " + PASSWORD_HINT}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        {message && <Alert tone={message.type === "success" ? "success" : "danger"}>{message.text}</Alert>}
        <Field label="Nova senha">
          <Input
            type="password"
            autoComplete="new-password"
            required
            autoFocus
            {...register("password")}
            className="h-11"
          />
        </Field>
        <Field label="Confirme a nova senha">
          <Input
            type="password"
            autoComplete="new-password"
            required
            {...register("confirmPassword")}
            className="h-11"
          />
        </Field>
        <Button type="submit" size="lg" loading={loading} className="w-full">
          {loading ? "Processando..." : "Redefinir senha"}
        </Button>
        <Link to="/" className={buttonStyles({ variant: "ghost", className: "w-full" })}>
          <ArrowLeft size={16} aria-hidden /> Voltar para o login
        </Link>
      </form>
    </AuthShell>
  );
}
