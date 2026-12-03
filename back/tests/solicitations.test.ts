import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma";
import { ensureUser, historiaId } from "./fixtures";
import { api, decide, hasDb, login, Session, solicitationPayload } from "./helpers";

describe.skipIf(!hasDb)("fluxo da solicitação", () => {
  let coord: Session, dir: Session, fin: Session, agentId: number;
  let erroId: number;

  beforeAll(async () => {
    const curso = await historiaId();
    await ensureUser("coord@teste.br", ["AGENTE"], "90000000001", { courseId: curso, coordena: curso });
    await ensureUser("direcao@teste.br", ["DIRECAO"], "90000000002");
    await ensureUser("financeiro@teste.br", ["FINANCEIRO"], "90000000003");
    agentId = (await ensureUser("tutor-h@teste.br", ["AGENTE"], "90000000004", { courseId: curso, cargo: "TUTOR" })).id;
    coord = await login("coord@teste.br", "COORDENACAO");
    dir = await login("direcao@teste.br", "DIRECAO");
    fin = await login("financeiro@teste.br", "FINANCEIRO");
    erroId = (await prisma.tipoErro.findUniqueOrThrow({ where: { nome: "Justificativa insuficiente" } })).id;
  });

  const create = async (overrides: Record<string, unknown> = {}) => {
    const res = await api().post("/api/solicitacoes").set(coord).send(solicitationPayload({ agentIds: [agentId], ...overrides }));
    expect(res.status).toBe(201);
    return res.body;
  };
  const reject = (s: Session, id: number, extra: object = {}) =>
    api().patch(`/api/solicitacoes/${id}/status`).set(s).send({ action: "REJECT", ...extra });
  const correct = (id: number, overrides: Record<string, unknown> = {}) =>
    api().put(`/api/solicitacoes/${id}`).set(coord).send(solicitationPayload({ agentIds: [agentId], ...overrides }));

  it("Coordenação cria: vai para a Direção, com o curso da coordenação", async () => {
    const sol = await create();
    expect(sol.status).toBe("AGUARDANDO_DIRECAO");
    expect(sol.courseId).toBe(await historiaId());
    expect(sol.details[0].report.status).toBe("ABERTO");
  });

  it("perfil ativo é obrigatório e conferido", async () => {
    const asAgent = { ...coord, "X-Perfil": "AGENTE" as const };
    expect((await api().post("/api/solicitacoes").set(asAgent).send(solicitationPayload())).status).toBe(403);
    const forged = { ...coord, "X-Perfil": "DIRECAO" as const };
    expect((await api().get("/api/solicitacoes").set(forged)).status).toBe(403);
  });

  it("Direção → devolve → correção vai ao Financeiro → ciclo até o Ok", async () => {
    const sol = await create();

    // Devolver exige classificar e descrever o erro
    expect((await reject(dir, sol.id, { reason: "Falta programação" })).status).toBe(400);
    expect((await reject(dir, sol.id, { tipoErroIds: [erroId] })).status).toBe(400);
    const back = await reject(dir, sol.id, { reason: "Falta a programação do evento", tipoErroIds: [erroId] });
    expect(back.body.status).toBe("PENDENTE_CORRECAO");
    expect(back.body.history.at(-1).erros[0].tipoErro.nome).toBe("Justificativa insuficiente");

    // Correção sem alterar nada é recusada
    expect((await correct(sol.id)).status).toBe(400);

    const fixed = await correct(sol.id, { motivo: "Congresso com programação anexa", observacao: "Incluída a programação" });
    expect(fixed.status).toBe(200);
    expect(fixed.body.status).toBe("AGUARDANDO_FINANCEIRO"); // não volta para a Direção
    const corr = fixed.body.history.at(-1);
    expect(corr.acao).toBe("CORRIGIDA");
    expect(corr.alteracoes).toEqual([
      { campo: "Motivo", de: "Participação em congresso nacional", para: "Congresso com programação anexa" },
    ]);

    // Ciclo Coordenação ↔ Financeiro
    const finBack = await reject(fin, sol.id, { reason: "Diárias acima do período", tipoErroIds: [erroId] });
    expect(finBack.body.status).toBe("PENDENTE_CORRECAO");
    const fixed2 = await correct(sol.id, { motivo: "Congresso com programação anexa", qtdDiarias: 1.5 });
    expect(fixed2.body.status).toBe("AGUARDANDO_FINANCEIRO");

    const ok = await decide(sol.id, fin);
    expect(ok.body.status).toBe("APROVADA");
    expect(ok.body.details[0].autorizada).toBe(true);
    expect(ok.body.history.map((h: { acao: string }) => h.acao)).toEqual([
      "CRIADA",
      "DEVOLVIDA_DIRECAO",
      "CORRIGIDA",
      "DEVOLVIDA_FINANCEIRO",
      "CORRIGIDA",
      "APROVADA_FINANCEIRO",
    ]);
  });

  it("ninguém age fora da sua etapa", async () => {
    const sol = await create();
    expect((await api().patch(`/api/solicitacoes/${sol.id}/status`).set(fin).send({ action: "APPROVE" })).status).toBe(409);
    await decide(sol.id, dir);
    expect((await api().patch(`/api/solicitacoes/${sol.id}/status`).set(dir).send({ action: "APPROVE" })).status).toBe(409);
  });

  it("Coordenação altera só antes da análise ou quando devolvida", async () => {
    const sol = await create();
    const edit = await correct(sol.id, { motivo: "Ajuste antes da análise" });
    expect(edit.status).toBe(200);
    expect(edit.body.status).toBe("AGUARDANDO_DIRECAO");
    expect(edit.body.history.at(-1).acao).toBe("ALTERADA");

    await decide(sol.id, dir);
    expect((await correct(sol.id, { motivo: "Tarde demais" })).status).toBe(409);
  });

  it("cada agente tem saída, retorno, diárias e prazo do relatório próprios", async () => {
    const curso = await historiaId();
    const a2 = (await ensureUser("tutor-h2@teste.br", ["AGENTE"], "90000000011", { courseId: curso, cargo: "TUTOR" })).id;
    const a3 = (await ensureUser("tutor-h3@teste.br", ["AGENTE"], "90000000012", { courseId: curso, cargo: "TUTOR" })).id;
    const sexta = "2030-12-06T07:00";
    const agentes = [
      { agentId, dataIda: sexta, dataVolta: "2030-12-08T17:00", qtdDiarias: 2.5 },
      { agentId: a2, dataIda: sexta, dataVolta: "2030-12-06T17:00", qtdDiarias: 0.5 },
      { agentId: a3, dataIda: sexta, dataVolta: "2030-12-07T17:00", qtdDiarias: 1.5 },
    ];
    const res = await api().post("/api/solicitacoes").set(coord).send(solicitationPayload({ agentes }));
    expect(res.status).toBe(201);
    const sol = res.body;
    expect(sol.details.map((d: { qtdDiarias: string }) => Number(d.qtdDiarias))).toEqual([2.5, 0.5, 1.5]);
    // Período total: primeira saída e último retorno
    expect(new Date(sol.dataVolta).getTime()).toBe(new Date("2030-12-08T17:00").getTime());
    // Prazo do relatório: 5 dias após o retorno de cada agente
    for (const d of sol.details) {
      expect(new Date(d.report.prazoLimite).getTime() - new Date(d.dataVolta).getTime()).toBe(5 * 86_400_000);
    }

    // Diárias acima do período do agente são recusadas
    const tooMany = await api()
      .post("/api/solicitacoes")
      .set(coord)
      .send(solicitationPayload({ agentes: [{ ...agentes[1], qtdDiarias: 1.5 }] }));
    expect(tooMany.status).toBe(400);

    // Correção de um agente aparece individualmente no histórico
    await decide(sol.id, dir, "REJECT", "Retorno do segundo agente errado", [erroId]);
    const fixed = await api()
      .put(`/api/solicitacoes/${sol.id}`)
      .set(coord)
      .send(solicitationPayload({ agentes: [agentes[0], { ...agentes[1], dataVolta: "2030-12-07T17:00", qtdDiarias: 1.5 }, agentes[2]] }));
    expect(fixed.status).toBe(200);
    const changes = fixed.body.history.at(-1).alteracoes;
    expect(changes).toHaveLength(1);
    expect(changes[0].campo).toBe("Agente: tutor-h2");
    expect(changes[0].para).toContain("1,5 diária(s)");
  });

  it("exclusão lógica antes da viagem, com motivo", async () => {
    const sol = await create();
    expect((await api().delete(`/api/solicitacoes/${sol.id}`).set(coord).send({})).status).toBe(400);
    const del = await api().delete(`/api/solicitacoes/${sol.id}`).set(coord).send({ motivo: "Evento adiado" });
    expect(del.status).toBe(200);
    expect(del.body.status).toBe("EXCLUIDA");
    expect(del.body.details[0].report.status).toBe("ARQUIVADO");
    expect(del.body.history.at(-1).acao).toBe("EXCLUIDA");

    const past = await create({ dataIda: "2024-06-01T08:00", dataVolta: "2024-06-02T18:00", qtdDiarias: 1.5 });
    const late = await api().delete(`/api/solicitacoes/${past.id}`).set(coord).send({ motivo: "Tentativa" });
    expect(late.status).toBe(409);
  });
});
