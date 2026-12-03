import { Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";

interface SpinnerProps {
  size?: number;
  className?: string;
  /** Texto exibido ao lado (e anunciado a leitores de tela). */
  label?: string;
}

export function Spinner({ size = 18, className, label }: SpinnerProps) {
  return (
    <span role="status" className={cn("inline-flex items-center gap-2 text-ink-500", className)}>
      <Loader2 size={size} className="animate-spin" aria-hidden />
      {label ? <span className="text-sm">{label}</span> : <span className="sr-only">Carregando</span>}
    </span>
  );
}

/** Bloco de carregamento centralizado para áreas de conteúdo. */
export function LoadingBlock({ label = "Carregando..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center py-16">
      <Spinner label={label} size={20} />
    </div>
  );
}
