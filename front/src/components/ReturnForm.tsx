import { useEffect, useState } from "react";
import api from "../services/api";
import type { ErroAplicaA, TipoErro } from "../types";
import { Field, Textarea } from "./ui";

export interface ReturnValue {
  tipoErroIds: number[];
  descricao: string;
}

export const isReturnValid = (v: ReturnValue) => v.tipoErroIds.length > 0 && v.descricao.trim().length >= 5;

/**
 * Devolução classificada: quem devolve marca os tipos de erro e descreve o problema.
 * Fica no histórico e alimenta os indicadores de erros.
 */
export function ReturnForm({
  alvo,
  value,
  onChange,
}: {
  alvo: Exclude<ErroAplicaA, "AMBOS">;
  value: ReturnValue;
  onChange: (v: ReturnValue) => void;
}) {
  const [tipos, setTipos] = useState<TipoErro[]>([]);

  useEffect(() => {
    api
      .get<TipoErro[]>("/tipos-erro")
      .then((r) => setTipos(r.data.filter((t) => t.ativo && (t.aplicaA === alvo || t.aplicaA === "AMBOS"))))
      .catch(() => setTipos([]));
  }, [alvo]);

  const toggle = (id: number) =>
    onChange({
      ...value,
      tipoErroIds: value.tipoErroIds.includes(id)
        ? value.tipoErroIds.filter((x) => x !== id)
        : [...value.tipoErroIds, id],
    });

  return (
    <div className="space-y-4 rounded-lg border border-red-200 bg-red-50/40 p-4">
      <fieldset>
        <legend className="text-sm font-medium text-ink-900">
          Tipos de erro <span className="text-red-700">*</span>
        </legend>
        <p className="mb-2 mt-0.5 text-xs text-ink-600">
          Marque um ou mais. A classificação gera os indicadores dos erros mais frequentes.
        </p>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {tipos.map((t) => (
            <label
              key={t.id}
              title={t.orientacao ?? undefined}
              className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm text-ink-800 hover:bg-white">
              <input
                type="checkbox"
                checked={value.tipoErroIds.includes(t.id)}
                onChange={() => toggle(t.id)}
                className="mt-0.5 h-4 w-4 rounded border-ink-300 text-red-700 focus:ring-red-500"
              />
              {t.nome}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Descrição do erro" required hint="Explique o que está errado e o que precisa ser corrigido.">
        <Textarea
          value={value.descricao}
          onChange={(e) => onChange({ ...value, descricao: e.target.value })}
          rows={3}
          placeholder="Ex.: a data de volta é anterior ao fim do evento informado na justificativa."
          autoFocus
        />
      </Field>
    </div>
  );
}
