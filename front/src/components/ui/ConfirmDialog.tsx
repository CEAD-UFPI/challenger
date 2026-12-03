import { create } from "zustand";
import { Button } from "./Button";
import { Modal } from "./Modal";

interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" deixa o botão de confirmação vermelho (exclusões). */
  tone?: "default" | "danger";
}

interface ConfirmState {
  options: ConfirmOptions | null;
  resolve: ((ok: boolean) => void) | null;
  open: (o: ConfirmOptions) => Promise<boolean>;
  close: (ok: boolean) => void;
}

const useConfirmStore = create<ConfirmState>((set, get) => ({
  options: null,
  resolve: null,
  open: (options) =>
    new Promise<boolean>((resolve) => {
      get().resolve?.(false);
      set({ options, resolve });
    }),
  close: (ok) => {
    get().resolve?.(ok);
    set({ options: null, resolve: null });
  },
}));

/** Substitui window.confirm(): `if (!(await confirmDialog({ title: "Excluir?" }))) return;` */
export const confirmDialog = (options: ConfirmOptions) => useConfirmStore.getState().open(options);

/** Montar uma vez na raiz da aplicação. */
export function ConfirmHost() {
  const { options, close } = useConfirmStore();
  return (
    <Modal
      open={!!options}
      onClose={() => close(false)}
      size="sm"
      title={options?.title ?? ""}
      footer={
        <>
          <Button variant="outline" onClick={() => close(false)}>
            {options?.cancelLabel ?? "Cancelar"}
          </Button>
          <Button
            data-autofocus
            variant={options?.tone === "danger" ? "danger" : "primary"}
            onClick={() => close(true)}>
            {options?.confirmLabel ?? "Confirmar"}
          </Button>
        </>
      }>
      {options?.description && <p className="text-[15px] leading-relaxed text-ink-700">{options.description}</p>}
    </Modal>
  );
}
