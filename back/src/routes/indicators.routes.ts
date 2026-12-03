import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireRoles } from "../middlewares/auth";

export const indicatorsRouter = Router();

// Quem devolveu, a partir da ação registrada no histórico
const ETAPA: Record<string, string> = {
  DEVOLVIDA_DIRECAO: "Direção",
  DEVOLVIDA_FINANCEIRO: "Financeiro",
  DEVOLVIDO_COORDENACAO: "Coordenação",
  DEVOLVIDO_FADEX: "FADEX",
};

const filtersSchema = z.object({
  de: z.coerce.date().optional(),
  ate: z.coerce.date().optional(),
  cursoId: z.coerce.number().int().positive().optional(),
});

// Indicadores de erros: devoluções classificadas por tipo, etapa e período.
// Coordenação vê só o seu curso; Admin, Financeiro e Direção veem tudo (ou filtram por curso).
indicatorsRouter.get(
  "/indicadores/erros",
  requireRoles(["ADMIN", "FINANCEIRO", "DIRECAO", "COORDENACAO"]),
  async (req, res) => {
    const user = req.user!;
    const f = filtersSchema.parse(req.query);
    const cursoId = user.role === "COORDENACAO" ? (user.coordCourseId ?? -1) : f.cursoId;

    const where = (alias: string) => {
      const parts: Prisma.Sql[] = [];
      if (f.de) parts.push(Prisma.sql`h."data" >= ${f.de}`);
      if (f.ate) parts.push(Prisma.sql`h."data" < ${new Date(f.ate.getTime() + 86_400_000)}`);
      if (cursoId) parts.push(Prisma.sql`${Prisma.raw(alias)}."courseId" = ${cursoId}`);
      return parts.length ? Prisma.sql`AND ${Prisma.join(parts, " AND ")}` : Prisma.empty;
    };

    const [porEtapa, solicitacoes, relatorios] = await Promise.all([
      prisma.$queryRaw<{ acao: string; total: bigint }[]>`
        SELECT h."acao", COUNT(*) AS total FROM "historico_solicitacoes" h
        JOIN "solicitacoes" s ON s."id" = h."solicitationId"
        WHERE h."acao" IN ('DEVOLVIDA_DIRECAO', 'DEVOLVIDA_FINANCEIRO') ${where("s")}
        GROUP BY h."acao"
        UNION ALL
        SELECT h."acao", COUNT(*) AS total FROM "historico_relatorios" h
        JOIN "relatorios_viagem" r ON r."id" = h."reportId"
        JOIN "detalhes_solicitacao" d ON d."id" = r."detailId"
        JOIN "solicitacoes" s ON s."id" = d."solicitationId"
        WHERE h."acao" IN ('DEVOLVIDO_COORDENACAO', 'DEVOLVIDO_FADEX') ${where("s")}
        GROUP BY h."acao"`,
      prisma.$queryRaw<{ id: number; total: bigint }[]>`
        SELECT e."tipoErroId" AS id, COUNT(*) AS total FROM "erros_solicitacao" e
        JOIN "historico_solicitacoes" h ON h."id" = e."historyId"
        JOIN "solicitacoes" s ON s."id" = h."solicitationId"
        WHERE TRUE ${where("s")}
        GROUP BY e."tipoErroId"`,
      prisma.$queryRaw<{ id: number; total: bigint }[]>`
        SELECT e."tipoErroId" AS id, COUNT(*) AS total FROM "erros_relatorio" e
        JOIN "historico_relatorios" h ON h."id" = e."historyId"
        JOIN "relatorios_viagem" r ON r."id" = h."reportId"
        JOIN "detalhes_solicitacao" d ON d."id" = r."detailId"
        JOIN "solicitacoes" s ON s."id" = d."solicitationId"
        WHERE TRUE ${where("s")}
        GROUP BY e."tipoErroId"`,
    ]);

    const tipos = await prisma.tipoErro.findMany({ select: { id: true, nome: true, aplicaA: true } });
    const sol = new Map(solicitacoes.map((r) => [r.id, Number(r.total)]));
    const rel = new Map(relatorios.map((r) => [r.id, Number(r.total)]));

    const porTipo = tipos
      .map((t) => {
        const s = sol.get(t.id) ?? 0;
        const r = rel.get(t.id) ?? 0;
        return { ...t, solicitacoes: s, relatorios: r, total: s + r };
      })
      .filter((t) => t.total > 0)
      .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));

    res.json({
      totalDevolucoes: porEtapa.reduce((acc, r) => acc + Number(r.total), 0),
      porEtapa: porEtapa.map((r) => ({ etapa: ETAPA[r.acao] ?? r.acao, total: Number(r.total) })),
      porTipo,
    });
  },
);

// Erros frequentes (FAQ): tipos ativos com orientação, dos mais aos menos recorrentes.
// Aberto a todos os perfis, inclusive agentes; só contagens agregadas.
indicatorsRouter.get("/erros-frequentes", async (_req, res) => {
  const tipos = await prisma.tipoErro.findMany({
    where: { ativo: true },
    select: {
      id: true,
      nome: true,
      aplicaA: true,
      orientacao: true,
      _count: { select: { solicitacoes: true, relatorios: true } },
    },
  });
  res.json(
    tipos
      .map(({ _count, ...t }) => ({ ...t, ocorrencias: _count.solicitacoes + _count.relatorios }))
      .sort((a, b) => b.ocorrencias - a.ocorrencias || a.nome.localeCompare(b.nome)),
  );
});
