import { describe, expect, it } from "vitest";
import { createSolicitationSchema, maxDiarias } from "../src/services/solicitationService";
import { api, solicitationPayload } from "./helpers";

describe("createSolicitationSchema", () => {
  it("aceita um payload válido e converte tipos", () => {
    const data = createSolicitationSchema.parse(solicitationPayload({ agentIds: ["2", 3], projetoId: "1" }));
    expect(data.agentes.map((a) => a.agentId)).toEqual([2, 3]);
    expect(data.projetoId).toBe(1);
    expect(data.agentes[0].dataIda).toBeInstanceOf(Date);
  });

  it("limita a quantidade de diárias a 3,5", () => {
    const longa = { dataIda: "2030-03-10T08:00", dataVolta: "2030-03-20T18:00" };
    expect(() => createSolicitationSchema.parse(solicitationPayload({ ...longa, qtdDiarias: 4 }))).toThrow();
    expect(() => createSolicitationSchema.parse(solicitationPayload({ ...longa, qtdDiarias: 3.5 }))).not.toThrow();
  });

  it("exige diárias em múltiplos de 0,5", () => {
    expect(() => createSolicitationSchema.parse(solicitationPayload({ qtdDiarias: 1.3 }))).toThrow();
  });

  it("rejeita retorno anterior à saída", () => {
    expect(() =>
      createSolicitationSchema.parse(solicitationPayload({ dataIda: "2030-03-12T08:00", dataVolta: "2030-03-10T08:00" })),
    ).toThrow(/retorno/);
  });

  it("exige ao menos um agente e não aceita agente repetido", () => {
    expect(() => createSolicitationSchema.parse(solicitationPayload({ agentIds: [] }))).toThrow();
    expect(() => createSolicitationSchema.parse(solicitationPayload({ agentIds: [2, 2] }))).toThrow(/repetido/);
  });

  it("cada agente tem suas próprias datas e diárias", () => {
    const sexta = "2026-12-04T07:00";
    const data = createSolicitationSchema.parse(
      solicitationPayload({
        agentes: [
          { agentId: 1, dataIda: sexta, dataVolta: "2026-12-06T17:00", qtdDiarias: 2.5 },
          { agentId: 2, dataIda: sexta, dataVolta: "2026-12-04T17:00", qtdDiarias: 0.5 },
          { agentId: 3, dataIda: sexta, dataVolta: "2026-12-05T17:00", qtdDiarias: 1.5 },
        ],
      }),
    );
    expect(data.agentes.map((a) => a.qtdDiarias)).toEqual([2.5, 0.5, 1.5]);
    // Mais diárias do que o período permite é recusado
    expect(() =>
      createSolicitationSchema.parse(
        solicitationPayload({ agentes: [{ agentId: 2, dataIda: sexta, dataVolta: "2026-12-04T17:00", qtdDiarias: 1 }] }),
      ),
    ).toThrow(/Máximo de 0,5/);
  });
});

describe("maxDiarias", () => {
  const d = (s: string) => new Date(s);
  it("dias de calendário + 0,5 (exemplos do CEAD)", () => {
    expect(maxDiarias(d("2026-12-04T07:00"), d("2026-12-06T17:00"))).toBe(2.5); // sexta → domingo
    expect(maxDiarias(d("2026-12-04T07:00"), d("2026-12-04T17:00"))).toBe(0.5); // sexta → sexta
    expect(maxDiarias(d("2026-12-04T07:00"), d("2026-12-05T17:00"))).toBe(1.5); // sexta → sábado
    expect(maxDiarias(d("2026-12-01T07:00"), d("2026-12-09T17:00"))).toBe(3.5); // limite
  });
});

describe("rotas sem banco", () => {
  it("health responde ok", async () => {
    const res = await api().get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("bloqueia rotas protegidas sem token", async () => {
    const res = await api().get("/api/users");
    expect(res.status).toBe(401);
  });

  it("rejeita token inválido", async () => {
    const res = await api().get("/api/solicitacoes").set("Authorization", "Bearer abc.def.ghi");
    expect(res.status).toBe(401);
  });
});
