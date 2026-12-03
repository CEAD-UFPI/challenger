-- Auditoria de solicitações, status do usuário tipado e versão de sessão.
-- Ajustada à mão para preservar os dados existentes.
-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('PENDENTE', 'ATIVO', 'BLOQUEADO');

-- AlterTable
ALTER TABLE "detalhes_solicitacao" ADD COLUMN     "valorDiaria" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- Solicitações antigas recebem o valor atual da tabela de diárias
UPDATE "detalhes_solicitacao" d
SET "valorDiaria" = t."valor"
FROM "tipos_de_diaria" t
WHERE t."id" = d."dailyRateTypeId";

-- AlterTable
ALTER TABLE "historico_relatorios" ADD COLUMN     "userId" INTEGER;

-- AlterTable
ALTER TABLE "users" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;

-- Converte o status (texto) para o enum, preservando o valor; desconhecidos viram PENDENTE
ALTER TABLE "users" ALTER COLUMN "status" DROP DEFAULT;
UPDATE "users" SET "status" = 'PENDENTE' WHERE "status" NOT IN ('PENDENTE', 'ATIVO', 'BLOQUEADO');
ALTER TABLE "users" ALTER COLUMN "status" TYPE "UserStatus" USING "status"::"UserStatus";
ALTER TABLE "users" ALTER COLUMN "status" SET DEFAULT 'PENDENTE';

-- CreateTable
CREATE TABLE "historico_solicitacoes" (
    "id" SERIAL NOT NULL,
    "data" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acao" TEXT NOT NULL,
    "deStatus" "SolicitationStatus",
    "paraStatus" "SolicitationStatus" NOT NULL,
    "observacao" TEXT,
    "solicitationId" INTEGER NOT NULL,
    "userId" INTEGER,

    CONSTRAINT "historico_solicitacoes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "historico_solicitacoes_solicitationId_idx" ON "historico_solicitacoes"("solicitationId");

-- AddForeignKey
ALTER TABLE "historico_solicitacoes" ADD CONSTRAINT "historico_solicitacoes_solicitationId_fkey" FOREIGN KEY ("solicitationId") REFERENCES "solicitacoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historico_solicitacoes" ADD CONSTRAINT "historico_solicitacoes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historico_relatorios" ADD CONSTRAINT "historico_relatorios_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
