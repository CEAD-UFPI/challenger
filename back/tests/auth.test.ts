import { describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { api, hasDb, login } from "./helpers";

describe.skipIf(!hasDb)("autenticação", () => {
  it("faz login e devolve perfis do usuário", async () => {
    const res = await api()
      .post("/api/login")
      .send({ email: "ADMIN@ufpi.edu.br", password: "123456" });
    expect(res.status).toBe(200);
    expect(res.body.user.roles).toContain("ADMIN");
    expect(res.body.token).toBeTruthy();
  });

  it("recusa senha errada", async () => {
    const res = await api()
      .post("/api/login")
      .send({ email: "admin@ufpi.edu.br", password: "errada" });
    expect(res.status).toBe(401);
  });

  it("nunca expõe o hash da senha", async () => {
    const token = await login("admin@ufpi.edu.br", "ADMIN");
    const me = await api().get("/api/me").set(token);
    const users = await api().get("/api/users").set(token);
    expect(JSON.stringify(me.body)).not.toContain("passwordHash");
    expect(JSON.stringify(users.body)).not.toContain("passwordHash");
  });

  it("troca a senha do próprio usuário", async () => {
    const token = await login("professor@ufpi.edu.br");

    const wrong = await api()
      .put("/api/me/senha")
      .set(token)
      .send({ senhaAtual: "errada", novaSenha: "nova1234" });
    expect(wrong.status).toBe(400);

    const ok = await api()
      .put("/api/me/senha")
      .set(token)
      .send({ senhaAtual: "123456", novaSenha: "nova1234" });
    expect(ok.status).toBe(200);

    await login("professor@ufpi.edu.br", "AGENTE", "nova1234");

    // Restaura a senha para os demais testes
    await prisma.user.update({
      where: { email: "professor@ufpi.edu.br" },
      data: { passwordHash: await bcrypt.hash("123456", 4) },
    });
  });

  it("não aceita token de sessão como link de redefinição", async () => {
    const token = await login("admin@ufpi.edu.br");
    const res = await api()
      .post("/api/auth/reset-password")
      .send({ token: token.Authorization.replace("Bearer ", ""), password: "qualquer123" });
    expect(res.status).toBe(401);
  });
});
