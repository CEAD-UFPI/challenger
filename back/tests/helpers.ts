import { Role } from "@prisma/client";
import request from "supertest";
import { app } from "../src/app";

export const hasDb = !!process.env.TEST_DATABASE_URL;
export const api = () => request(app);

export type Session = { Authorization: string; "X-Perfil": Role };

// Faz login e devolve os cabeçalhos da sessão já com o perfil ativo (use .set(sessao))
export const login = async (email: string, role: Role = "AGENTE", password = "123456"): Promise<Session> => {
  const res = await api().post("/api/login").send({ email, password });
  if (res.status !== 200) throw new Error(`Login falhou para ${email}: ${res.text}`);
  return { Authorization: `Bearer ${res.body.token}`, "X-Perfil": role };
};

// Monta o payload no formato da API (datas e diárias por agente).
// Atalhos: agentIds + dataIda/dataVolta/qtdDiarias aplicam os mesmos valores a todos.
export const solicitationPayload = (overrides: Record<string, unknown> = {}) => {
  const { agentIds = [2], dataIda = "2030-03-10T08:00", dataVolta = "2030-03-12T18:00", qtdDiarias = 2, ...rest } =
    overrides as { agentIds?: unknown[]; dataIda?: string; dataVolta?: string; qtdDiarias?: number } & Record<string, unknown>;
  return {
    motivo: "Participação em congresso nacional",
    origem: "TERESINA - PI",
    destino: "PARNAÍBA - PI",
    agentes: agentIds.map((agentId) => ({ agentId, dataIda, dataVolta, qtdDiarias })),
    projetoId: 1,
    tipoDiariaId: 1,
    objectiveId: 1,
    meioTransporte: "AEREO",
    tipoViagem: "NACIONAL",
    ...rest,
  };
};

export const decide = async (
  id: number,
  s: Session,
  action: "APPROVE" | "REJECT" = "APPROVE",
  reason?: string,
  tipoErroIds?: number[],
) => {
  const res = await api().patch(`/api/solicitacoes/${id}/status`).set(s).send({ action, reason, tipoErroIds });
  if (res.status !== 200) throw new Error(`Decisão ${action} falhou: ${res.text}`);
  return res;
};

// Direção dá o aval → Financeiro dá o aval final (APROVADA)
export const approveAll = async (id: number, dir: Session, fin: Session) => {
  await decide(id, dir);
  await decide(id, fin);
};
