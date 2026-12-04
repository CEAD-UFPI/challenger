import { describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma";
import { computacaoId, ensureUser, historiaId } from "./fixtures";
import { api, hasDb, login } from "./helpers";

const liberar = (id: number, s: Record<string, string>) =>
  api().patch(`/api/users/${id}/liberacao`).set(s).send({ decisao: "LIBERAR" });

describe.skipIf(!hasDb)("autocadastro com chancela", () => {
  it("lista cursos e cargos sem login", async () => {
    const res = await api().get("/api/auth/cadastro/opcoes");
    expect(res.status).toBe(200);
    expect(res.body.cursos.map((c: { nome: string }) => c.nome)).toContain("HISTÓRIA");
    expect(Object.keys(res.body.cursos[0]).sort()).toEqual(["id", "nome"]);
  });

  it("cadastra sempre como AGENTE aguardando liberação e bloqueia o login", async () => {
    const res = await api()
      .post("/api/auth/cadastro")
      .send({
        firstName: "Nova",
        lastName: "Pessoa",
        email: "Nova.Pessoa@ufpi.edu.br",
        cpf: "910.000.000-01",
        courseId: await historiaId(),
        password: "senha1234",
        // Tentativas de escalar privilégio são descartadas
        roles: ["ADMIN"],
        status: "ATIVO",
      });
    expect(res.status).toBe(201);

    const user = await prisma.user.findUniqueOrThrow({ where: { email: "nova.pessoa@ufpi.edu.br" } });
    expect(user.roles).toEqual(["AGENTE"]);
    expect(user.status).toBe("AGUARDANDO_LIBERACAO");

    const denied = await api()
      .post("/api/login")
      .send({ email: "nova.pessoa@ufpi.edu.br", password: "senha1234" });
    expect(denied.status).toBe(403);
    expect(denied.body.error).toMatch(/aguarda liberação/);
  });

  it("recusa e-mail já cadastrado", async () => {
    const res = await api()
      .post("/api/auth/cadastro")
      .send({ firstName: "X", lastName: "Y", email: "admin@ufpi.edu.br", cpf: "91000000099", password: "senha1234" });
    expect(res.status).toBe(409);
  });

  it("Coordenação só libera cadastros do seu curso; o liberado passa a entrar", async () => {
    const pendente = await ensureUser("pend.hist@ufpi.edu.br", ["AGENTE"], "91000000002", {
      courseId: await historiaId(),
      status: "AGUARDANDO_LIBERACAO",
    });
    await ensureUser("coord.hist.lib@ufpi.edu.br", ["AGENTE"], "91000000003", { coordena: await historiaId() });
    await ensureUser("coord.comp.lib@ufpi.edu.br", ["AGENTE"], "91000000004", { coordena: await computacaoId() });

    const outroCurso = await login("coord.comp.lib@ufpi.edu.br", "COORDENACAO");
    expect((await liberar(pendente.id, outroCurso)).status).toBe(403);

    const agente = await login("professor@ufpi.edu.br", "AGENTE");
    expect((await liberar(pendente.id, agente)).status).toBe(403);

    const coord = await login("coord.hist.lib@ufpi.edu.br", "COORDENACAO");
    const lista = await api().get("/api/users").set(coord);
    expect(lista.body.find((u: { id: number }) => u.id === pendente.id)?.canApprove).toBe(true);

    const ok = await liberar(pendente.id, coord);
    expect(ok.status).toBe(200);
    const liberado = await prisma.user.findUniqueOrThrow({ where: { id: pendente.id } });
    expect(liberado.status).toBe("ATIVO");
    expect(liberado.liberadoEm).toBeTruthy();
    expect(liberado.roles).toEqual(["AGENTE"]);

    await login("pend.hist@ufpi.edu.br", "AGENTE");
    // Segunda decisão sobre o mesmo cadastro
    expect((await liberar(pendente.id, coord)).status).toBe(409);
  });

  it("Direção libera qualquer cadastro, inclusive sem curso", async () => {
    const pendente = await ensureUser("pend.semcurso@ufpi.edu.br", ["AGENTE"], "91000000005", {
      status: "AGUARDANDO_LIBERACAO",
    });
    await ensureUser("diretor.lib@ufpi.edu.br", ["AGENTE", "DIRECAO"], "91000000006");
    const dir = await login("diretor.lib@ufpi.edu.br", "DIRECAO");
    const res = await liberar(pendente.id, dir);
    expect(res.status).toBe(200);
    expect(res.body.user.liberadoPor.firstName).toBe("diretor.lib");
  });

  it("recusar exclui o cadastro pendente; bloqueio/ativação direta não serve para pendentes", async () => {
    const pendente = await ensureUser("pend.recusa@ufpi.edu.br", ["AGENTE"], "91000000007", {
      status: "AGUARDANDO_LIBERACAO",
    });
    const admin = await login("admin@ufpi.edu.br", "ADMIN");
    const direto = await api().patch(`/api/users/${pendente.id}/status`).set(admin).send({ status: "ATIVO" });
    expect(direto.status).toBe(409);

    const fin = await ensureUser("fin.lib@ufpi.edu.br", ["AGENTE", "FINANCEIRO"], "91000000008");
    const s = await login(fin.email, "FINANCEIRO");
    const res = await api()
      .patch(`/api/users/${pendente.id}/liberacao`)
      .set(s)
      .send({ decisao: "RECUSAR", motivo: "Não pertence ao CEAD" });
    expect(res.status).toBe(200);
    expect(await prisma.user.findUnique({ where: { id: pendente.id } })).toBeNull();
  });
});
