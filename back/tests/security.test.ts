import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma";
import { computacaoId, ensureUser, historiaId } from "./fixtures";
import { api, decide, hasDb, login, Session, solicitationPayload } from "./helpers";

describe.skipIf(!hasDb)("perfis, permissões e segurança", () => {
  let admin: Session, fin: Session, dir: Session, fadex: Session, coord: Session, agente: Session;
  let historia: number, computacao: number;
  let tutorH: number, tutorC: number, professorC: number, erroId: number;

  beforeAll(async () => {
    historia = await historiaId();
    computacao = await computacaoId();
    await ensureUser("admin-s@teste.br", ["ADMIN"], "93000000001");
    await ensureUser("fin-s@teste.br", ["FINANCEIRO"], "93000000002");
    await ensureUser("dir-s@teste.br", ["DIRECAO"], "93000000003");
    await ensureUser("fadex-s@teste.br", ["FADEX"], "93000000004");
    await ensureUser("coord-s@teste.br", ["AGENTE"], "93000000005", { courseId: historia, coordena: historia });
    tutorH = (await ensureUser("tutor-hs@teste.br", ["AGENTE"], "93000000006", { courseId: historia, cargo: "TUTOR" })).id;
    tutorC = (await ensureUser("tutor-cs@teste.br", ["AGENTE"], "93000000007", { courseId: computacao, cargo: "TUTOR" })).id;
    professorC = (await ensureUser("prof-cs@teste.br", ["AGENTE"], "93000000008", { courseId: computacao, cargo: "PROFESSOR" })).id;
    admin = await login("admin-s@teste.br", "ADMIN");
    fin = await login("fin-s@teste.br", "FINANCEIRO");
    dir = await login("dir-s@teste.br", "DIRECAO");
    fadex = await login("fadex-s@teste.br", "FADEX");
    coord = await login("coord-s@teste.br", "COORDENACAO");
    agente = await login("tutor-hs@teste.br");
    erroId = (await prisma.tipoErro.findUniqueOrThrow({ where: { nome: "Datas inconsistentes" } })).id;
  });

  const create = (s: Session, agentIds: number[]) =>
    api().post("/api/solicitacoes").set(s).send(solicitationPayload({ agentIds }));

  describe("troca de perfil", () => {
    it("todo usuário é Agente e só usa as funções do perfil ativo", async () => {
      const res = await api().post("/api/login").send({ email: "dir-s@teste.br", password: "123456" });
      expect(res.body.user.roles).toEqual(["AGENTE", "DIRECAO"]);
      expect(res.body.user.role).toBe("AGENTE");

      const sol = (await create(coord, [tutorH])).body;
      const asAgent = { ...dir, "X-Perfil": "AGENTE" as const };
      expect((await api().patch(`/api/solicitacoes/${sol.id}/status`).set(asAgent).send({ action: "APPROVE" })).status).toBe(404);
      expect((await api().patch(`/api/solicitacoes/${sol.id}/status`).set(dir).send({ action: "APPROVE" })).status).toBe(200);
    });

    it("recusa perfil que o usuário não possui", async () => {
      expect((await api().get("/api/me").set({ ...agente, "X-Perfil": "ADMIN" })).status).toBe(403);
    });

    it("vínculo de coordenação habilita o perfil Coordenação", async () => {
      const me = await api().get("/api/me").set(coord);
      expect(me.body.roles).toContain("COORDENACAO");
      expect(me.body.coordCourseId).toBe(historia);
    });
  });

  describe("cargos e elegibilidade", () => {
    it("Coordenação inclui agentes do seu curso ou de cargo liberado para qualquer curso", async () => {
      const list = await api().get("/api/agentes-elegiveis").set(coord);
      const ids = list.body.map((u: { id: number }) => u.id);
      expect(ids).toContain(tutorH);
      expect(ids).toContain(professorC); // PROFESSOR: qualquer curso
      expect(ids).not.toContain(tutorC); // TUTOR de outro curso

      expect((await create(coord, [tutorC])).status).toBe(422);
      expect((await create(coord, [professorC])).status).toBe(201);
    });

    it("cadastro de cargos: nome e se pode ir para outro curso", async () => {
      const res = await api().post("/api/cargos").set(fin).send({ nome: "COORDENADOR DE POLO", qualquerCurso: "true" });
      expect(res.status).toBe(201);
      expect(res.body.qualquerCurso).toBe(true);
      expect((await api().post("/api/cargos").set(coord).send({ nome: "X" })).status).toBe(403);
    });
  });

  describe("visões por perfil", () => {
    it("Agente não lista usuários; Coordenação vê só o seu curso; Direção vê todos", async () => {
      expect((await api().get("/api/users").set(agente)).body).toEqual([]);
      const asCoord = (await api().get("/api/users").set(coord)).body;
      expect(asCoord.every((u: { courseId: number }) => u.courseId === historia)).toBe(true);
      expect(asCoord.every((u: { canManage: boolean }) => !u.canManage)).toBe(true);
      const asDir = (await api().get("/api/users").set(dir)).body;
      expect(asDir.some((u: { id: number }) => u.id === tutorC)).toBe(true);
    });

    it("Coordenação só vê solicitações do seu curso", async () => {
      await ensureUser("coord-c@teste.br", ["AGENTE"], "93000000009", { courseId: computacao, coordena: computacao });
      const coordC = await login("coord-c@teste.br", "COORDENACAO");
      const sol = (await create(coord, [tutorH])).body;
      expect((await api().get(`/api/solicitacoes/${sol.id}`).set(coordC)).status).toBe(404);
      expect((await api().put(`/api/solicitacoes/${sol.id}`).set(coordC).send(solicitationPayload({ agentIds: [tutorH] }))).status).toBe(403);
    });

    it("FADEX consulta solicitações, mas não altera nem decide", async () => {
      const sol = (await create(coord, [tutorH])).body;
      expect((await api().get(`/api/solicitacoes/${sol.id}`).set(fadex)).status).toBe(200);
      expect((await api().patch(`/api/solicitacoes/${sol.id}/status`).set(fadex).send({ action: "APPROVE" })).status).toBe(409);
      expect((await api().delete(`/api/solicitacoes/${sol.id}`).set(fadex).send({ motivo: "Teste FADEX" })).status).toBe(403);
    });

    it("Financeiro não altera solicitações", async () => {
      const sol = (await create(coord, [tutorH])).body;
      const res = await api().put(`/api/solicitacoes/${sol.id}`).set(fin).send(solicitationPayload({ agentIds: [tutorH] }));
      expect(res.status).toBe(403);
    });
  });

  describe("gestão de usuários", () => {
    it("Financeiro altera dados de agentes, mas não perfis, e-mail de conta ativa nem administradores", async () => {
      expect((await api().put(`/api/users/${tutorH}`).set(fin).send({ agencia: "1234-5" })).status).toBe(200);
      expect((await api().put(`/api/users/${tutorH}`).set(fin).send({ roles: ["DIRECAO"] })).status).toBe(403);
      expect((await api().put(`/api/users/${tutorH}`).set(fin).send({ email: "novo@teste.br" })).status).toBe(403);
      const adm = await prisma.user.findUniqueOrThrow({ where: { email: "admin-s@teste.br" } });
      expect((await api().put(`/api/users/${adm.id}`).set(fin).send({ agencia: "1" })).status).toBe(403);
      // Admin concede perfis (AGENTE sempre incluso)
      const granted = await api().put(`/api/users/${tutorC}`).set(admin).send({ roles: ["FADEX"] });
      expect(granted.body.user.roles.sort()).toEqual(["AGENTE", "FADEX"]);
    });

    it("bloquear é do Admin e encerra a sessão na hora", async () => {
      await ensureUser("bloq@teste.br", ["AGENTE"], "93000000010");
      const s = await login("bloq@teste.br");
      const target = await prisma.user.findUniqueOrThrow({ where: { email: "bloq@teste.br" } });
      expect((await api().patch(`/api/users/${target.id}/status`).set(fin).send({ status: "BLOQUEADO" })).status).toBe(403);
      expect((await api().patch(`/api/users/${target.id}/status`).set(admin).send({ status: "BLOQUEADO" })).status).toBe(200);
      expect((await api().get("/api/me").set(s)).status).toBe(401);
    });

    it("trocar a senha invalida sessões antigas; senha fraca é recusada", async () => {
      await ensureUser("senha-s@teste.br", ["AGENTE"], "93000000011");
      const old = await login("senha-s@teste.br");
      expect((await api().put("/api/me/senha").set(old).send({ senhaAtual: "123456", novaSenha: "abcdefgh" })).status).toBe(400);
      const res = await api().put("/api/me/senha").set(old).send({ senhaAtual: "123456", novaSenha: "NovaSenha2026" });
      expect(res.status).toBe(200);
      expect((await api().get("/api/me").set(old)).status).toBe(401);
      expect((await api().get("/api/me").set({ ...old, Authorization: `Bearer ${res.body.token}` })).status).toBe(200);
    });
  });

  describe("fluxo e auditoria", () => {
    it("quem participa da viagem não decide sobre ela", async () => {
      await ensureUser("dir-viaja@teste.br", ["DIRECAO"], "93000000012", { courseId: historia });
      const dirViaja = await login("dir-viaja@teste.br", "DIRECAO");
      const id = (await prisma.user.findUniqueOrThrow({ where: { email: "dir-viaja@teste.br" } })).id;
      const sol = (await create(coord, [id])).body;
      expect((await api().patch(`/api/solicitacoes/${sol.id}/status`).set(dirViaja).send({ action: "APPROVE" })).status).toBe(403);
    });

    it("duas decisões simultâneas: só uma vale", async () => {
      const sol = (await create(coord, [tutorH])).body;
      const send = () => api().patch(`/api/solicitacoes/${sol.id}/status`).set(dir).send({ action: "APPROVE" });
      const results = await Promise.all([send(), send()]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    });

    it("indicadores contam as devoluções por tipo e etapa; FAQ aberto a todos", async () => {
      const sol = (await create(coord, [tutorH])).body;
      await api()
        .patch(`/api/solicitacoes/${sol.id}/status`)
        .set(dir)
        .send({ action: "REJECT", reason: "Volta antes da ida", tipoErroIds: [erroId] });

      const ind = await api().get("/api/indicadores/erros").set(fin);
      expect(ind.status).toBe(200);
      expect(ind.body.porTipo.find((t: { nome: string }) => t.nome === "Datas inconsistentes").solicitacoes).toBeGreaterThan(0);
      expect(ind.body.porEtapa.some((e: { etapa: string }) => e.etapa === "Direção")).toBe(true);
      expect((await api().get("/api/indicadores/erros").set(agente)).status).toBe(403);

      const faq = await api().get("/api/erros-frequentes").set(agente);
      expect(faq.status).toBe(200);
      expect(faq.body[0]).toHaveProperty("orientacao");
      expect(faq.body[0].ocorrencias).toBeGreaterThanOrEqual(faq.body.at(-1).ocorrencias);
    });

    it("tipo de erro que não vale para solicitação é recusado", async () => {
      const sol = (await create(coord, [tutorH])).body;
      const soRelatorio = (await prisma.tipoErro.findUniqueOrThrow({ where: { nome: "Comprovante ilegível" } })).id;
      const res = await api()
        .patch(`/api/solicitacoes/${sol.id}/status`)
        .set(dir)
        .send({ action: "REJECT", reason: "Teste de tipo", tipoErroIds: [soRelatorio] });
      expect(res.status).toBe(422);
    });

    it("congela o valor da diária; Agente não vê dados bancários", async () => {
      const sol = (await create(coord, [tutorH])).body;
      const rate = await prisma.dailyRateType.findUniqueOrThrow({ where: { id: 1 } });
      expect(Number(sol.details[0].valorDiaria)).toBe(Number(rate.valor));
      await decide(sol.id, dir);
      const asAgent = await api().get(`/api/solicitacoes/${sol.id}`).set(agente);
      expect(asAgent.body.details[0].agent).not.toHaveProperty("conta");
    });
  });

  it("API envia cabeçalhos de segurança", async () => {
    const res = await api().get("/api/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-security-policy"]).toContain("default-src 'none'");
  });
});
