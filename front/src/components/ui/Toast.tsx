import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { create } from "zustand";
import { cn } from "../../lib/utils";

type ToastTone = "success" | "error" | "info";

interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
}

interface ToastState {
  toasts: ToastItem[];
  push: (t: Omit<ToastItem, "id">) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;

const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t) => {
    const id = nextId++;
    set({ toasts: [...get().toasts, { ...t, id }].slice(-4) });
    window.setTimeout(() => get().dismiss(id), t.tone === "error" ? 7000 : 4500);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

/** Notificações não bloqueantes. Pode ser chamado de qualquer lugar (inclusive fora de componentes). */
export const toast = {
  success: (title: string, description?: string) =>
    useToastStore.getState().push({ tone: "success", title, description }),
  error: (title: string, description?: string) => useToastStore.getState().push({ tone: "error", title, description }),
  info: (title: string, description?: string) => useToastStore.getState().push({ tone: "info", title, description }),
};

const toneStyle: Record<ToastTone, { icon: JSX.Element; bar: string }> = {
  success: { icon: <CheckCircle2 size={18} className="text-emerald-700" />, bar: "bg-emerald-600" },
  error: { icon: <AlertCircle size={18} className="text-red-700" />, bar: "bg-red-600" },
  info: { icon: <Info size={18} className="text-brand-700" />, bar: "bg-brand-600" },
};

/** Montar uma vez na raiz da aplicação. */
export function Toaster() {
  const { toasts, dismiss } = useToastStore();
  return (
    <div
      aria-live="polite"
      aria-relevant="additions"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:inset-x-auto sm:right-0 sm:items-end sm:p-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === "error" ? "alert" : "status"}
          className="pointer-events-auto relative flex w-full max-w-sm animate-toast-in gap-3 overflow-hidden rounded-lg border border-ink-200 bg-white py-3 pl-4 pr-10 shadow-pop">
          <span className={cn("absolute inset-y-0 left-0 w-1", toneStyle[t.tone].bar)} aria-hidden />
          <span className="mt-px shrink-0" aria-hidden>
            {toneStyle[t.tone].icon}
          </span>
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-ink-900">{t.title}</p>
            {t.description && <p className="mt-0.5 text-ink-600">{t.description}</p>}
          </div>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label="Dispensar notificação"
            className="absolute right-2 top-2 rounded p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
