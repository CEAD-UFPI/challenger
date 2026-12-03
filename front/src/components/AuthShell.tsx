import type { ReactNode } from "react";
import { Logo } from "./ui";

const STEPS = [
  { label: "Coordenação", detail: "Lança a solicitação do curso" },
  { label: "Direção", detail: "Dá o aval" },
  { label: "Financeiro", detail: "Aval final e liberação dos relatórios" },
  { label: "Agente", detail: "Envia os comprovantes da viagem" },
  { label: "Coordenação e FADEX", detail: "Conferem; a FADEX dá o Ok final" },
];

interface AuthShellProps {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
}

/** Moldura das telas públicas (login, redefinição e ativação de conta). */
export default function AuthShell({ title, description, children }: AuthShellProps) {
  return (
    <div className="flex min-h-full bg-ink-50">
      <aside className="relative hidden w-[44%] max-w-[620px] flex-col justify-between overflow-hidden bg-brand-900 px-12 py-10 text-brand-50 lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage: "radial-gradient(circle at 1px 1px, #ffffff 1px, transparent 0)",
            backgroundSize: "22px 22px",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-40 -top-40 h-[480px] w-[480px] rounded-full border border-white/10"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 h-[320px] w-[320px] rounded-full border border-white/10"
        />

        <Logo tone="light" size={40} className="relative" />

        <div className="relative max-w-md">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-accent-300">
            Sistema de Diárias e Passagens
          </p>
          <h2 className="font-display text-[2.35rem] font-medium leading-[1.12] tracking-tight text-white">
            Cada viagem institucional, do pedido à prestação de contas.
          </h2>

          <ol className="mt-10 space-y-0" aria-label="Etapas do fluxo">
            {STEPS.map((step, i) => (
              <li key={step.label} className="relative flex gap-4 pb-5 last:pb-0">
                {i < STEPS.length - 1 && (
                  <span
                    aria-hidden
                    className="absolute left-[7px] top-5 h-[calc(100%-12px)] border-l border-dashed border-brand-400/60"
                  />
                )}
                <span
                  aria-hidden
                  className={
                    i === STEPS.length - 1
                      ? "relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full bg-accent-400 ring-4 ring-accent-400/20"
                      : "relative mt-1 h-[15px] w-[15px] shrink-0 rounded-full border-2 border-brand-300 bg-brand-900"
                  }
                />
                <div className="leading-tight">
                  <p className="text-[15px] font-semibold text-white">{step.label}</p>
                  <p className="mt-0.5 text-sm text-brand-200/90">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <p className="relative text-xs text-brand-300">
          Centro de Educação Aberta e a Distância · Universidade Federal do Piauí
        </p>
      </aside>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[400px] animate-fade-up">
          <Logo className="mb-10 lg:hidden" />
          <h1 className="font-display text-[1.9rem] font-semibold leading-tight tracking-tight text-ink-950">
            {title}
          </h1>
          {description && <p className="mt-2 text-[15px] text-ink-600">{description}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
