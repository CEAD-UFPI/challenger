import { cn } from "../../lib/utils";

interface LogoProps {
  /** "dark" para fundos claros, "light" para fundos escuros (sidebar). */
  tone?: "dark" | "light";
  /** Exibe nome e subtítulo ao lado do símbolo. */
  withText?: boolean;
  size?: number;
  className?: string;
}

/** Símbolo: um "C" traçado como rota, terminando no ponto de destino. */
export function LogoMark({ size = 36, tone = "dark" }: { size?: number; tone?: "dark" | "light" }) {
  const bg = tone === "light" ? "#f7f6f3" : "#1d4d57";
  const stroke = tone === "light" ? "#1d4d57" : "#f7f6f3";
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden focusable="false">
      <rect width="40" height="40" rx="9" fill={bg} />
      <path d="M27.5 13.2A10 10 0 1 0 27.5 26.8" fill="none" stroke={stroke} strokeWidth="3.4" strokeLinecap="round" />
      <path
        d="M13.2 20h7.6"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeDasharray="1.6 2.6"
        opacity="0.7"
      />
      <circle cx="27.5" cy="13.2" r="3.4" fill="#e09c35" />
    </svg>
  );
}

export function Logo({ tone = "dark", withText = true, size = 36, className }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <LogoMark size={size} tone={tone === "light" ? "light" : "dark"} />
      {withText && (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              "font-display text-[1.2rem] font-semibold tracking-tight",
              tone === "light" ? "text-white" : "text-ink-950",
            )}>
            Challenger
          </span>
          <span className={cn("mt-1 text-[11px] font-medium", tone === "light" ? "text-brand-200" : "text-ink-500")}>
            Diárias e Passagens · CEAD/UFPI
          </span>
        </span>
      )}
    </span>
  );
}
