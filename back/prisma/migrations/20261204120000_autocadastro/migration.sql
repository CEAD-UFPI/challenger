-- Autocadastro com chancela de liberação
ALTER TYPE "UserStatus" ADD VALUE 'AGUARDANDO_LIBERACAO' BEFORE 'ATIVO';

ALTER TABLE "users" ADD COLUMN "liberadoPorId" INTEGER,
ADD COLUMN "liberadoEm" TIMESTAMP(3);

ALTER TABLE "users" ADD CONSTRAINT "users_liberadoPorId_fkey" FOREIGN KEY ("liberadoPorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
