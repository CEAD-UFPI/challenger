import { ArrowRight, BookOpen, Lightbulb } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardBody, PageHeader } from "../components/ui";
import { FLUXO_GERAL, tutoriaisVisiveis } from "../lib/tutoriais";
import { cn, roleLabel } from "../lib/utils";
import { useAuthStore } from "../store/authStore";
import type { Role } from "../types";

function Flow({ title, steps }: { title: string; steps: { quem: string; faz: string }[] }) {
  return (
    <div>
      <h3 className="eyebrow mb-3">{title}</h3>
      <ol className="grid gap-3 sm:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.quem + i} className="rounded-lg border border-ink-200 bg-ink-50/60 p-3">
            <p className="text-xs font-semibold text-brand-700">
              {i + 1}. {s.quem}
            </p>
            <p className="mt-1 text-sm text-ink-700">{s.faz}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Tutoriais liberados para os perfis do usuário (lib/tutoriais.ts); abre no perfil ativo. */
export default function Tutoriais() {
  const { user, activeRole } = useAuthStore();
  const mine = tutoriaisVisiveis(user?.roles ?? ["AGENTE"]);
  const [role, setRole] = useState<Role>(activeRole);
  useEffect(() => setRole(activeRole), [activeRole]);
  const tutorial = mine.find((t) => t.role === role) ?? mine[0];

  return (
    <>
      <PageHeader
        eyebrow="Minha conta"
        title="Tutoriais"
        description="Passo a passo dos perfis do sistema. Comece pelo fluxo geral e depois veja o que cabe a cada um."
        icon={<BookOpen size={22} />}
      />

      <Card className="mb-6">
        <CardBody className="space-y-6">
          <Flow title="Solicitação de diárias" steps={FLUXO_GERAL.solicitacao} />
          <Flow title="Prestação de contas (relatório de viagem)" steps={FLUXO_GERAL.relatorio} />
        </CardBody>
      </Card>

      {mine.length > 1 && (
        <div role="tablist" aria-label="Perfis" className="mb-4 flex flex-wrap gap-2">
          {mine.map((t) => (
            <button
              key={t.role}
              role="tab"
              aria-selected={t.role === tutorial.role}
              onClick={() => setRole(t.role)}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
                t.role === tutorial.role
                  ? "border-brand-700 bg-brand-700 text-white"
                  : "border-ink-300 bg-white text-ink-700 hover:bg-ink-50",
              )}>
              {roleLabel(t.role)}
              {t.role === activeRole && <span className="sr-only"> (perfil ativo)</span>}
            </button>
          ))}
        </div>
      )}

      {tutorial && (
        <section aria-labelledby="tutorial-title" className="space-y-4">
          <Card>
            <CardBody>
              <p className="eyebrow">Perfil</p>
              <h2 id="tutorial-title" className="mt-1 font-display text-2xl font-semibold text-ink-950">
                {roleLabel(tutorial.role)}
              </h2>
              <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-ink-700">{tutorial.resumo}</p>
            </CardBody>
          </Card>

          {tutorial.secoes.map((s, i) => (
            <Card key={s.titulo}>
              <CardBody>
                <div className="flex items-start gap-4">
                  <span
                    aria-hidden
                    className="tabular flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-800">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-ink-900">{s.titulo}</h3>
                    <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink-700 marker:text-ink-400">
                      {s.passos.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ol>
                    {s.link && tutorial.role === activeRole && (
                      <Link
                        to={s.link.to}
                        className="mt-3 inline-flex items-center gap-1.5 rounded text-sm font-medium text-brand-700 hover:text-brand-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                        {s.link.label} <ArrowRight size={15} aria-hidden />
                      </Link>
                    )}
                  </div>
                </div>
              </CardBody>
            </Card>
          ))}

          {tutorial.dicas.length > 0 && (
            <Card className="border-amber-200 bg-amber-50/50">
              <CardBody>
                <h3 className="flex items-center gap-2 font-semibold text-ink-900">
                  <Lightbulb size={17} className="text-amber-700" aria-hidden /> Dicas
                </h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-700">
                  {tutorial.dicas.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          )}

          {tutorial.role !== activeRole && (
            <p className="text-sm text-ink-500">
              {user?.roles?.includes(tutorial.role)
                ? `Para usar estas funções, troque para o perfil ${roleLabel(tutorial.role)} em Perfil ativo, no topo da tela.`
                : `Tutorial para consulta: mostra o que faz o perfil ${roleLabel(tutorial.role)}.`}
            </p>
          )}
        </section>
      )}
    </>
  );
}
