import { Building, Lock, MapPin, Save, Search, UserCircle } from "lucide-react";
import { useEffect, useState, type ChangeEvent } from "react";
import { useForm } from "react-hook-form";
import ChangePasswordForm from "../../components/ChangePasswordForm";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Field,
  Input,
  LoadingBlock,
  PageHeader,
  Select,
  Spinner,
  toast,
} from "../../components/ui";
import { apiError } from "../../lib/utils";
import api from "../../services/api";
import type { Bank, Profile as ProfileData } from "../../types";

type ProfileForm = Omit<ProfileData, "course"> & {
  bancoId?: number | string | null;
  course?: { nome?: string } | null;
};

export default function Profile() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchingCep, setSearchingCep] = useState(false);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [loadError, setLoadError] = useState("");
  const [nomeCompleto, setNomeCompleto] = useState("");

  const { register, handleSubmit, reset, setValue } = useForm<ProfileForm>();

  useEffect(() => {
    const loadData = async () => {
      try {
        const [profileRes, banksRes] = await Promise.all([api.get<ProfileData>("/me"), api.get<Bank[]>("/bancos")]);
        setBanks(banksRes.data);
        const userData = profileRes.data;
        setNomeCompleto(`${userData.firstName ?? ""} ${userData.lastName ?? ""}`.trim());
        reset({ ...userData, bancoId: userData.bankId });
      } catch (error) {
        setLoadError(apiError(error, "Não foi possível carregar o perfil."));
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [reset]);

  const handlePhoneMask = (e: ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value.replace(/\D/g, "");
    value = value.replace(/^(\d{2})(\d)/g, "($1) $2");
    value = value.replace(/(\d)(\d{4})$/, "$1-$2");
    e.target.value = value;
    setValue("telefone", value);
  };

  // Máscara de CEP + preenchimento automático pelo ViaCEP
  const checkCEP = async (e: ChangeEvent<HTMLInputElement>) => {
    const cep = e.target.value.replace(/\D/g, "");
    e.target.value = cep.replace(/^(\d{5})(\d)/, "$1-$2");
    setValue("cep", e.target.value);

    if (cep.length === 8) {
      setSearchingCep(true);
      try {
        const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
        const data = await response.json();
        if (!data.erro) {
          setValue("endereco", data.logradouro);
          setValue("bairro", data.bairro);
          setValue("cidade", data.localidade);
          setValue("estado", data.uf);
        } else {
          toast.error("CEP não encontrado.", "Confira o número ou preencha o endereço manualmente.");
        }
      } catch {
        toast.error("Não foi possível consultar o CEP.");
      } finally {
        setSearchingCep(false);
      }
    }
  };

  const onSubmit = async (data: ProfileForm) => {
    setSaving(true);
    try {
      // Envia apenas os campos editáveis pelo próprio usuário
      await api.put("/me", {
        telefone: data.telefone,
        celular: data.celular,
        cep: data.cep,
        endereco: data.endereco,
        numero: data.numero,
        bairro: data.bairro,
        cidade: data.cidade,
        estado: data.estado,
        bankId: data.bancoId ? Number(data.bancoId) : null,
        agencia: data.agencia,
        conta: data.conta,
      });
      toast.success("Perfil atualizado com sucesso.");
    } catch (error) {
      toast.error("Erro ao atualizar.", apiError(error, "Verifique os dados."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingBlock label="Carregando perfil..." />;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        eyebrow="Minha conta"
        title="Meu perfil"
        description="Mantenha seus dados de contato e bancários atualizados para receber as diárias."
        icon={<UserCircle size={22} />}
      />

      {loadError && (
        <Alert tone="danger" className="mb-6">
          {loadError}
        </Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader
            title="Dados institucionais"
            description="Alterações nestes dados devem ser solicitadas à administração."
            actions={
              <Badge tone="neutral">
                <Lock size={11} aria-hidden /> Somente leitura
              </Badge>
            }
          />
          <CardBody>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <Field label="Nome civil completo">
                <Input disabled value={nomeCompleto} readOnly />
              </Field>
              <Field label="Nome social">
                <Input disabled {...register("nomeSocial")} placeholder="Não informado" />
              </Field>
              <Field label="CPF">
                <Input disabled {...register("cpf")} className="tabular" />
              </Field>
              <Field label="Vínculo institucional">
                <Input disabled {...register("course.nome")} placeholder="Sem vínculo" />
              </Field>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader icon={<MapPin size={18} />} title="Contato e endereço" />
          <CardBody className="space-y-5">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <Field label="Celular / WhatsApp">
                <Input
                  {...register("telefone")}
                  onChange={handlePhoneMask}
                  maxLength={15}
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="(00) 00000-0000"
                  className="tabular"
                />
              </Field>
              <Field label="E-mail (login)" className="md:col-span-2">
                <Input disabled {...register("email")} />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
              <Field
                label="CEP"
                htmlFor="perfil-cep"
                className="md:col-span-3"
                hint="Preenche o endereço automaticamente.">
                <div className="relative">
                  <Input
                    id="perfil-cep"
                    aria-describedby="perfil-cep-hint"
                    {...register("cep")}
                    onChange={checkCEP}
                    maxLength={9}
                    inputMode="numeric"
                    autoComplete="postal-code"
                    placeholder="00000-000"
                    className="tabular pr-10"
                  />
                  <span
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-400"
                    aria-hidden>
                    {searchingCep ? <Spinner size={16} /> : <Search size={16} />}
                  </span>
                </div>
              </Field>
              <Field label="Logradouro" className="md:col-span-7">
                <Input {...register("endereco")} placeholder="Ex.: Av. Universitária" />
              </Field>
              <Field label="Número" className="md:col-span-2">
                <Input {...register("numero")} placeholder="Nº" />
              </Field>
              <Field label="Bairro" className="md:col-span-5">
                <Input {...register("bairro")} />
              </Field>
              <Field label="Cidade" className="md:col-span-5">
                <Input {...register("cidade")} />
              </Field>
              <Field label="UF" className="md:col-span-2">
                <Input {...register("estado")} maxLength={2} placeholder="PI" className="uppercase" />
              </Field>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            icon={<Building size={18} />}
            title="Dados bancários"
            description="Conta onde as diárias serão depositadas."
          />
          <CardBody>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <Field label="Banco">
                <Select {...register("bancoId")}>
                  <option value="">Selecione...</option>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nome}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Agência">
                <Input {...register("agencia")} className="tabular" />
              </Field>
              <Field label="Conta corrente (com dígito)">
                <Input {...register("conta")} className="tabular" />
              </Field>
            </div>
          </CardBody>
          <CardFooter>
            <Button type="submit" loading={saving} icon={<Save size={16} />}>
              {saving ? "Salvando..." : "Salvar alterações"}
            </Button>
          </CardFooter>
        </Card>
      </form>

      <div className="mt-6">
        <ChangePasswordForm />
      </div>
    </div>
  );
}
