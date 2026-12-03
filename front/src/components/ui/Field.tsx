import {
  cloneElement,
  forwardRef,
  isValidElement,
  useId,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { AlertCircle, ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";

const control =
  "block w-full rounded-lg border border-ink-300 bg-white px-3 text-[15px] text-ink-900 shadow-xs transition-colors " +
  "placeholder:text-ink-400 hover:border-ink-400 " +
  "focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/30 " +
  "disabled:cursor-not-allowed disabled:border-ink-200 disabled:bg-ink-50 disabled:text-ink-600 " +
  "aria-[invalid=true]:border-red-600 aria-[invalid=true]:focus:ring-red-500/25";

interface ControlExtras {
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & ControlExtras>(
  ({ className, invalid, ...props }, ref) => (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        control,
        "h-10",
        props.type === "file" &&
          "h-auto py-2 file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-brand-800 hover:file:bg-brand-100",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & ControlExtras>(
  ({ className, invalid, children, ...props }, ref) => (
    <div className="relative">
      <select
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(control, "h-10 appearance-none pr-9", className)}
        {...props}>
        {children}
      </select>
      <ChevronDown
        size={16}
        aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-500"
      />
    </div>
  ),
);
Select.displayName = "Select";

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & ControlExtras>(
  ({ className, invalid, rows = 4, ...props }, ref) => (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(control, "py-2.5 leading-relaxed", className)}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";

export interface FieldProps {
  label: ReactNode;
  /** Mensagem de erro; também marca o controle como inválido. */
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  /** Elemento extra à direita do rótulo (ex.: link "Esqueci minha senha"). */
  labelAside?: ReactNode;
  className?: string;
  /** Use quando o controle estiver dentro de um wrapper: informe o id do controle e passe-o nele. */
  htmlFor?: string;
  /** Um único controle (Input/Select/Textarea). Recebe id, aria-describedby e invalid automaticamente. */
  children: ReactElement;
}

/** Rótulo + controle + dica/erro, com associação acessível. */
export function Field({ label, error, hint, required, labelAside, className, htmlFor, children }: FieldProps) {
  const autoId = useId();
  const childProps = (isValidElement(children) ? children.props : {}) as { id?: string };
  const id = htmlFor ?? childProps.id ?? autoId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-ink-800">
          {label}
          {required && (
            <span className="ml-0.5 text-red-700" aria-hidden>
              *
            </span>
          )}
        </label>
        {labelAside}
      </div>
      {htmlFor
        ? children
        : cloneElement(children, {
            id,
            "aria-describedby": describedBy,
            ...(error ? { invalid: true } : {}),
          } as Record<string, unknown>)}
      {hint && !error && (
        <p id={hintId} className="text-xs text-ink-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="flex items-center gap-1 text-xs font-medium text-red-700">
          <AlertCircle size={13} aria-hidden /> {error}
        </p>
      )}
    </div>
  );
}
