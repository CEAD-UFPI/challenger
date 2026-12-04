import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import AuthShell from "../components/AuthShell";
import { Alert, Button, Field, Input, Select, buttonStyles } from "../components/ui";
import { apiError, maskCPF, PASSWORD_HINT, passwordProblem, validateCPF } from "../lib/utils";
import api from "../services/api";

interface Option {
  id: number;
  nome: string;
}

interface SignupForm {
  firstName: string;
  lastName: string;
  nomeSocial: string;
  email: string;
  cpf: string;
  courseId: string;
  cargoId: string;
  password: string;
  confirmPassword: string;
}

/** Autocadastro: a conta nasce como Agente e só entra após a chancela da coordenação ou da gestão. */
export default function Cadastro() {
  const [options, setOptions] = useState<{ cursos: Option[]; cargos: Option[] }>({ cursos: [], cargos: [] });
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [loading, setLoading] = useState(false);
  const { register, handleSubmit, setValue } = useForm<SignupForm>({ defaultValues: { courseId: "", cargoId: "" } });

  useEffect(() => {
    api
      .get("/auth/cadastro/opcoes")
      .then(({ data }) => setOptions(data))
      .catch(() => setError("Não foi possível carregar a lista de cursos. Recarregue a página."));
  }, []);

  const onSubmit = async (data: SignupForm) => {
    setError("");
    if (!validateCPF(data.cpf)) return setError("CPF inválido. Verifique os números.");
    const problem = passwordProblem(data.password);
    if (problem) return setError(problem);
    if (data.password !== data.confirmPassword) return setError("As senhas não coincidem.");

    setLoading(true);
    try {
      const { data: res } = await api.post<{ message: string }>("/auth/cadastro", {
        firstName: data.firstName,
        lastName: data.lastName,
        nomeSocial: data.nomeSocial || undefined,
        email: data.email,
        cpf: data.cpf.replace(/\D/g, ""),
        courseId: data.courseId ? Number(data.courseId) : null,
        cargoId: data.cargoId ? Number(data.cargoId) : null,
        password: data.password,
      });
      setDone(res.message);
    } catch (err) {
      setError(apiError(err, "Não foi possível concluir o cadastro."));
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <AuthShell title="Cadastro enviado" description="Agora é só aguardar a liberação do seu acesso.">
        <Alert tone="success" title="Recebemos o seu cadastro">
          {done} Você poderá entrar com o seu e-mail e a senha que acabou de criar assim que o acesso for liberado.
        </Alert>
        <Link to="/" className={buttonStyles({ variant: "outline", className: "mt-6 w-full" })}>
          <ArrowLeft size={16} aria-hidden /> Voltar para o login
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Criar conta"
      description="Preencha os seus dados. O acesso é liberado pela coordenação do seu curso ou pela gestão do CEAD.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome" required>
            <Input autoComplete="given-name" required maxLength={80} autoFocus {...register("firstName")} />
          </Field>
          <Field label="Sobrenome" required>
            <Input autoComplete="family-name" required maxLength={120} {...register("lastName")} />
          </Field>
        </div>
        <Field label="Nome social" hint="Opcional. Será o nome exibido no sistema.">
          <Input maxLength={120} {...register("nomeSocial")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="E-mail" required hint="Qualquer e-mail válido que você use. Ele será o seu login.">
            <Input
              type="email"
              autoComplete="email"
              required
              placeholder="seu@email.com"
              {...register("email")}
            />
          </Field>
          <Field label="CPF" required>
            <Input
              inputMode="numeric"
              required
              placeholder="000.000.000-00"
              {...register("cpf", { onChange: (e) => setValue("cpf", maskCPF(e.target.value)) })}
            />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Curso" hint="A coordenação deste curso analisa o seu cadastro.">
            <Select {...register("courseId")}>
              <option value="">Não sou vinculado a um curso</option>
              {options.cursos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cargo">
            <Select {...register("cargoId")}>
              <option value="">Não informado</option>
              {options.cargos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Senha" required hint={PASSWORD_HINT}>
            <Input type="password" autoComplete="new-password" required {...register("password")} />
          </Field>
          <Field label="Confirme a senha" required>
            <Input type="password" autoComplete="new-password" required {...register("confirmPassword")} />
          </Field>
        </div>

        <Button type="submit" size="lg" loading={loading} className="w-full">
          {loading ? "Enviando..." : "Enviar cadastro"}
        </Button>
        <Link to="/" className={buttonStyles({ variant: "ghost", className: "w-full" })}>
          <ArrowLeft size={16} aria-hidden /> Já tenho conta
        </Link>
      </form>
    </AuthShell>
  );
}
