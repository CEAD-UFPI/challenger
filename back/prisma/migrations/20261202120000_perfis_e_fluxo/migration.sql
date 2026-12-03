-- Perfis e fluxo definidos pelo CEAD (dez/2026).
-- Solicitação: Coordenação → Direção → Financeiro (ciclo de correções) → Aprovada.
-- Prestação de contas: Agente → Coordenação → FADEX (Ok da FADEX desconta do projeto).

-- Status da solicitação: renomeados (os dados existentes acompanham o novo nome)
ALTER TYPE "SolicitationStatus" RENAME VALUE 'APROVADO_PARA_PAGAMENTO' TO 'APROVADA';
ALTER TYPE "SolicitationStatus" RENAME VALUE 'PAGO' TO 'CONCLUIDA';
ALTER TYPE "SolicitationStatus" RENAME VALUE 'CANCELADO' TO 'EXCLUIDA';

-- Status do relatório: "FECHADO" (enviado) passa a aguardar a Coordenação
ALTER TYPE "ReportStatus" RENAME VALUE 'FECHADO' TO 'ENVIADO';
ALTER TYPE "ReportStatus" ADD VALUE 'CONFERIDO_COORDENACAO';
ALTER TYPE "ReportStatus" ADD VALUE 'EM_CORRECAO_FADEX';

-- Cargos
CREATE TABLE "cargos" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "qualquerCurso" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "cargos_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cargos_nome_key" ON "cargos"("nome");

ALTER TABLE "users" ADD COLUMN "cargoId" INTEGER;
ALTER TABLE "users" ADD CONSTRAINT "users_cargoId_fkey" FOREIGN KEY ("cargoId") REFERENCES "cargos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Curso da solicitação (antes deduzido de quem a criou)
ALTER TABLE "solicitacoes" ADD COLUMN "courseId" INTEGER;
ALTER TABLE "solicitacoes" ADD CONSTRAINT "solicitacoes_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "cursos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "solicitacoes" s
SET "courseId" = COALESCE(sol."courseId", u."courseId")
FROM "users" u
LEFT JOIN "solicitantes" sol ON sol."userId" = u."id"
WHERE u."id" = s."requesterId";

-- Registro do que mudou em cada correção
ALTER TABLE "historico_solicitacoes" ADD COLUMN "alteracoes" JSONB;

-- Extrato dos projetos
CREATE TABLE "movimentacoes_projeto" (
    "id" SERIAL NOT NULL,
    "data" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valor" DECIMAL(14,2) NOT NULL,
    "saldoApos" DECIMAL(14,2) NOT NULL,
    "descricao" TEXT NOT NULL,
    "projectId" INTEGER NOT NULL,
    "reportId" INTEGER,
    "userId" INTEGER,
    CONSTRAINT "movimentacoes_projeto_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "movimentacoes_projeto_reportId_key" ON "movimentacoes_projeto"("reportId");
CREATE INDEX "movimentacoes_projeto_projectId_idx" ON "movimentacoes_projeto"("projectId");
ALTER TABLE "movimentacoes_projeto" ADD CONSTRAINT "movimentacoes_projeto_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projetos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "movimentacoes_projeto" ADD CONSTRAINT "movimentacoes_projeto_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "relatorios_viagem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "movimentacoes_projeto" ADD CONSTRAINT "movimentacoes_projeto_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Tipos de erro (classificação das devoluções) e seus vínculos com o histórico
CREATE TYPE "ErroAplicaA" AS ENUM ('SOLICITACAO', 'RELATORIO', 'AMBOS');

CREATE TABLE "tipos_erro" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "aplicaA" "ErroAplicaA" NOT NULL DEFAULT 'AMBOS',
    "orientacao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "tipos_erro_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tipos_erro_nome_key" ON "tipos_erro"("nome");

CREATE TABLE "erros_solicitacao" (
    "historyId" INTEGER NOT NULL,
    "tipoErroId" INTEGER NOT NULL,
    CONSTRAINT "erros_solicitacao_pkey" PRIMARY KEY ("historyId","tipoErroId")
);
CREATE INDEX "erros_solicitacao_tipoErroId_idx" ON "erros_solicitacao"("tipoErroId");
ALTER TABLE "erros_solicitacao" ADD CONSTRAINT "erros_solicitacao_historyId_fkey" FOREIGN KEY ("historyId") REFERENCES "historico_solicitacoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "erros_solicitacao" ADD CONSTRAINT "erros_solicitacao_tipoErroId_fkey" FOREIGN KEY ("tipoErroId") REFERENCES "tipos_erro"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "erros_relatorio" (
    "historyId" INTEGER NOT NULL,
    "tipoErroId" INTEGER NOT NULL,
    CONSTRAINT "erros_relatorio_pkey" PRIMARY KEY ("historyId","tipoErroId")
);
CREATE INDEX "erros_relatorio_tipoErroId_idx" ON "erros_relatorio"("tipoErroId");
ALTER TABLE "erros_relatorio" ADD CONSTRAINT "erros_relatorio_historyId_fkey" FOREIGN KEY ("historyId") REFERENCES "historico_relatorios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "erros_relatorio" ADD CONSTRAINT "erros_relatorio_tipoErroId_fkey" FOREIGN KEY ("tipoErroId") REFERENCES "tipos_erro"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Tipos iniciais (o Financeiro pode editar, desativar e criar outros)
INSERT INTO "tipos_erro" ("nome", "aplicaA", "orientacao") VALUES
  ('Justificativa insuficiente', 'SOLICITACAO', 'Descreva o objetivo da viagem, o evento ou a atividade e sua relação com o curso.'),
  ('Datas inconsistentes', 'SOLICITACAO', 'Confira se ida e volta correspondem ao período da atividade e à vigência do projeto.'),
  ('Projeto ou TED incorreto', 'SOLICITACAO', 'Selecione o projeto que custeia a atividade e confira o número do TED.'),
  ('Quantidade de diárias incorreta', 'SOLICITACAO', 'Calcule as diárias pelo período da viagem (máximo de 3,5, em múltiplos de 0,5).'),
  ('Agente ou dados do agente incorretos', 'SOLICITACAO', 'Confira os agentes incluídos e se o cadastro deles (banco, agência e conta) está completo.'),
  ('Dados de transporte incompletos', 'SOLICITACAO', 'Informe meio de transporte, tipo de veículo, condutor e placa quando houver veículo.'),
  ('Documentação incompleta', 'RELATORIO', 'Anexe todos os documentos exigidos em um único arquivo PDF.'),
  ('Dados incorretos', 'AMBOS', 'Revise os dados informados e corrija o que estiver divergente.'),
  ('Falta de comprovantes', 'RELATORIO', 'Anexe os comprovantes de deslocamento e de participação na atividade.'),
  ('Comprovante ilegível', 'RELATORIO', 'Digitalize os documentos com boa resolução; fotos tremidas ou cortadas não são aceitas.'),
  ('Atividades realizadas insuficientes', 'RELATORIO', 'Descreva as atividades realizadas em cada dia da viagem.'),
  ('Outros', 'AMBOS', NULL);

-- Devoluções antigas de relatório: o motivo fixo vira o tipo de erro correspondente
INSERT INTO "erros_relatorio" ("historyId", "tipoErroId")
SELECT h."id", t."id"
FROM "historico_relatorios" h
JOIN "tipos_erro" t ON t."nome" = CASE h."motivoRecusa"::text
  WHEN 'DOCUMENTACAO_INCOMPLETA' THEN 'Documentação incompleta'
  WHEN 'DADOS_INCORRETOS' THEN 'Dados incorretos'
  WHEN 'FALTA_DE_COMPROVANTES' THEN 'Falta de comprovantes'
  ELSE 'Outros' END
WHERE h."motivoRecusa" IS NOT NULL;

ALTER TABLE "historico_relatorios" DROP COLUMN "motivoRecusa";
DROP TYPE "RefusalReason";
