import { ArrowLeft, Lock, Mail } from "lucide-react";
import { useEffect, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthShell from "../components/AuthShell";
import { Alert, Button, Field, Input } from "../components/ui";
import { apiError } from "../lib/utils";
import api from "../services/api";
import { useAuthStore } from "../store/authStore";

function IconInput({ icon, ...props }: ComponentProps<typeof Input> & { icon: ReactNode }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden>
        {icon}
      </span>
      <Input {...props} className="h-11 pl-10" />
    </div>
  );
}

export default function Login() {
  const { login, isAuthenticated } = useAuthStore();
  const navigate = useNavigate();

  const [isForgotMode, setIsForgotMode] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated) navigate("/app");
  }, [isAuthenticated, navigate]);

  const switchMode = (forgot: boolean) => {
    setIsForgotMode(forgot);
    setError("");
    setSuccessMsg("");
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(apiError(err, "Acesso negado. Verifique suas credenciais."));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setLoading(true);
    try {
      await api.post("/auth/forgot-password", { email });
      setSuccessMsg("Se este e-mail estiver cadastrado, você receberá um link em instantes.");
      setEmail("");
    } catch (err) {
      setError(apiError(err, "Erro ao solicitar recuperação."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={isForgotMode ? "Recuperar acesso" : "Entrar"}
      description={
        isForgotMode
          ? "Informe seu e-mail institucional. Enviaremos um link para definir uma nova senha."
          : "Use seu e-mail institucional e senha para acessar o sistema."
      }>
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        {successMsg && <Alert tone="success">{successMsg}</Alert>}

        {!isForgotMode ? (
          <form onSubmit={handleLogin} className="space-y-5">
            <Field label="E-mail">
              <IconInput
                icon={<Mail size={17} />}
                type="email"
                autoComplete="username"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="usuario@ufpi.edu.br"
              />
            </Field>

            <Field
              label="Senha"
              labelAside={
                <button
                  type="button"
                  onClick={() => switchMode(true)}
                  className="rounded text-sm font-medium text-brand-700 underline-offset-2 hover:text-brand-800 hover:underline">
                  Esqueci minha senha
                </button>
              }>
              <IconInput
                icon={<Lock size={17} />}
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </Field>

            <Button type="submit" size="lg" loading={loading} className="w-full">
              {loading ? "Entrando..." : "Entrar"}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleForgotPassword} className="space-y-5">
            <Field label="E-mail cadastrado">
              <IconInput
                icon={<Mail size={17} />}
                type="email"
                autoComplete="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="usuario@ufpi.edu.br"
              />
            </Field>

            <Button type="submit" size="lg" loading={loading} className="w-full">
              {loading ? "Enviando..." : "Enviar link de acesso"}
            </Button>

            <Button variant="ghost" onClick={() => switchMode(false)} icon={<ArrowLeft size={16} />} className="w-full">
              Voltar para o login
            </Button>
          </form>
        )}

        {!isForgotMode && (
          <p className="pt-6 text-sm text-ink-600">
            Ainda não tem conta?{" "}
            <Link
              to="/cadastro"
              className="rounded font-medium text-brand-700 underline-offset-2 hover:text-brand-800 hover:underline">
              Cadastre-se
            </Link>
            <span className="mt-1 block text-xs text-ink-500">
              O acesso é liberado pela coordenação do seu curso ou pela gestão do CEAD.
            </span>
          </p>
        )}
      </div>
    </AuthShell>
  );
}
