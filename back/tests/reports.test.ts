import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma";
import { ensureUser, historiaId } from "./fixtures";
import { api, approveAll, hasDb, login, Session, solicitationPayload } from "./helpers";

const PDF = Buffer.from("%PDF-1.4\n%teste\n");

describe.skipIf(!hasDb)("prestação de contas", () => {
  let coord: Session, dir: Session, fin: Session, fadex: Session, agente: Session, outro: Session;
  let agentId: number, erroDoc: number, erroIlegivel: number;

  beforeAll(async () => {
    const curso = await historiaId();
    await ensureUser("coord-r@teste.br", ["AGENTE"], "92000000001", { courseId: curso, coordena: curso });
    await ensureUser("dir-r@teste.br", ["DIRECAO"], "92000000002");
    await ensureUser("fin-r@teste.br", ["FINANCEIRO"], "92000000003");
    await ensureUser("fadex-r@teste.br", ["FADEX"], "92000000004");
    agentId = (await ensureUser("agente-r@teste.br", ["AGENTE"], "92000000005", { courseId: curso, cargo: "TUTOR" })).id;
    await ensureUser("outro-r@teste.br", ["AGENTE"], "92000000006", { courseId: curso });
    coord = await login("coord-r@teste.br", "COORDENACAO");
    dir = await login("dir-r@teste.br", "DIRECAO");
    fin = await login("fin-r@teste.br", "FINANCEIRO");
    fadex = await login("fadex-r@teste.br", "FADEX");
    agente = await login("agente-r@teste.br");
    outro = await login("outro-r@teste.br");
    erroDoc = (await prisma.tipoErro.findUniqueOrThrow({ where: { nome: "Documentação incompleta" } })).id;
    erroIlegivel = (await prisma.tipoErro.findUniqueOrThrow({ where: { nome: "Comprovante ilegível" } })).id;
  });

  const newTrip = async () => {
    const sol = await api().post("/api/solicitacoes").set(coord).send(solicitationPayload({ agentIds: [agentId] }));
    expect(sol.status).toBe(201);
    return sol.body;
  };
  const upload = (s: Session, id: number, file = PDF, name = "comprovante.pdf", type = "application/pdf") =>
    api()
      .post(`/api/relatorios/${id}/comprovante`)
      .set(s)
      .field("atividadesRealizadas", "Ministrei a aula presencial no polo.")
      .attach("file", file, { filename: name, contentType: type });
  const review = (s: Session, id: number, body: object) => api().patch(`/api/relatorios/${id}/status`).set(s).send(body);

  it("relatório só é liberado após o aval final do Financeiro", async () => {
    const sol = await newTrip();
    const id = sol.details[0].report.id;
    expect((await upload(agente, id)).status).toBe(409);
    await approveAll(sol.id, dir, fin);
    expect((await upload(agente, id)).status).toBe(200);
  });

  it("valida arquivo e dono", async () => {
    const sol = await newTrip();
    await approveAll(sol.id, dir, fin);
    const id = sol.details[0].report.id;
    expect((await upload(agente, id, Buffer.from("x"), "a.exe", "application/x-msdownload")).status).toBe(400);
    expect((await upload(agente, id, Buffer.from("<html>"), "falso.pdf")).status).toBe(400);
    expect((await upload(outro, id)).status).toBe(404);
    // Só no perfil Agente
    expect((await upload(coord, id)).status).toBe(403);
  });

  it("Agente → Coordenação → FADEX, com devoluções classificadas e desconto no projeto", async () => {
    const sol = await newTrip();
    await approveAll(sol.id, dir, fin);
    const id = sol.details[0].report.id;
    const before = await prisma.project.findUniqueOrThrow({ where: { id: 1 } });

    expect((await upload(agente, id)).body.status).toBe("ENVIADO");
    // Ainda não analisado: o agente pode trocar os documentos
    expect((await upload(agente, id)).body.status).toBe("ENVIADO");

    // FADEX só recebe depois da Coordenação; Financeiro não confere relatórios
    expect((await review(fadex, id, { action: "APPROVE" })).status).toBe(404);
    expect((await review(fin, id, { action: "APPROVE" })).status).toBe(409);

    // Devolução exige tipos de erro e descrição
    expect((await review(coord, id, { action: "REJECT", tipoErroIds: [erroDoc] })).status).toBe(400);
    const back = await review(coord, id, { action: "REJECT", tipoErroIds: [erroDoc], observacao: "Falta a lista de presença" });
    expect(back.body.status).toBe("EM_CORRECAO");
    expect((await upload(agente, id)).body.status).toBe("ENVIADO"); // volta à Coordenação

    expect((await review(coord, id, { action: "APPROVE" })).body.status).toBe("CONFERIDO_COORDENACAO");
    expect((await review(coord, id, { action: "APPROVE" })).status).toBe(409);

    const fBack = await review(fadex, id, { action: "REJECT", tipoErroIds: [erroIlegivel], observacao: "Bilhete ilegível" });
    expect(fBack.body.status).toBe("EM_CORRECAO_FADEX");
    // Correção pedida pela FADEX volta direto para ela
    expect((await upload(agente, id)).body.status).toBe("CONFERIDO_COORDENACAO");

    const ok = await review(fadex, id, { action: "APPROVE" });
    expect(ok.body.status).toBe("APROVADO");
    expect(ok.body.history.map((h: { acao: string }) => h.acao)).toEqual([
      "APROVADO_FADEX",
      "REENVIADO",
      "DEVOLVIDO_FADEX",
      "CONFERIDO_COORDENACAO",
      "REENVIADO",
      "DEVOLVIDO_COORDENACAO",
      "REENVIADO",
      "ENVIADO",
    ]);

    // Desconto: 2 diárias × valor da diária
    const valor = Number(sol.details[0].valorDiaria) * 2;
    const after = await prisma.project.findUniqueOrThrow({ where: { id: 1 } });
    expect(Number(after.saldo)).toBeCloseTo(Number(before.saldo) - valor);
    const mov = await prisma.projectMovement.findUniqueOrThrow({ where: { reportId: id } });
    expect(Number(mov.valor)).toBeCloseTo(-valor);

    // Único agente conferido: solicitação concluída
    const done = await api().get(`/api/solicitacoes/${sol.id}`).set(fin);
    expect(done.body.status).toBe("CONCLUIDA");

    const statement = await api().get("/api/projetos/1/movimentacoes").set(fin);
    expect(statement.body.some((m: { reportId: number }) => m.reportId === id)).toBe(true);
    expect((await api().get("/api/projetos/1/movimentacoes").set(dir)).status).toBe(200);
    expect((await api().get("/api/projetos/1/movimentacoes").set(agente)).status).toBe(403);
    expect((await api().get("/api/projetos/1/movimentacoes").set(fadex)).status).toBe(200);

    // O saldo do projeto fica só no cadastro de projetos: nunca no histórico nem para agentes
    expect(JSON.stringify(ok.body)).not.toMatch(/saldo/i);
    for (const path of ["/api/relatorios", `/api/solicitacoes/${sol.id}`, "/api/projetos"]) {
      expect(JSON.stringify((await api().get(path).set(agente)).body)).not.toMatch(/saldo/i);
    }
    const asFin = (await api().get("/api/projetos").set(fin)).body;
    expect(asFin[0]).toHaveProperty("saldo");
  });

  it("saldo do projeto pode ficar negativo", async () => {
    await prisma.project.update({ where: { id: 1 }, data: { saldo: 0 } });
    const sol = await newTrip();
    await approveAll(sol.id, dir, fin);
    const id = sol.details[0].report.id;
    await upload(agente, id);
    await review(coord, id, { action: "APPROVE" });
    expect((await review(fadex, id, { action: "APPROVE" })).status).toBe(200);
    expect(Number((await prisma.project.findUniqueOrThrow({ where: { id: 1 } })).saldo)).toBeLessThan(0);
    await prisma.project.update({ where: { id: 1 }, data: { saldo: 50000 } });
  });

  it("bloqueia nova viagem de agente com relatório vencido", async () => {
    const sol = await newTrip();
    await prisma.travelReport.update({ where: { id: sol.details[0].report.id }, data: { prazoLimite: new Date("2020-01-01") } });
    // Ainda não aprovada: não bloqueia
    expect((await api().post("/api/solicitacoes").set(coord).send(solicitationPayload({ agentIds: [agentId] }))).status).toBe(201);
    await approveAll(sol.id, dir, fin);
    const blocked = await api().post("/api/solicitacoes").set(coord).send(solicitationPayload({ agentIds: [agentId] }));
    expect(blocked.status).toBe(422);
    expect(blocked.body.error).toMatch(/Bloqueado/);
    await prisma.travelReport.update({ where: { id: sol.details[0].report.id }, data: { prazoLimite: new Date("2035-01-01") } });
  });
});
