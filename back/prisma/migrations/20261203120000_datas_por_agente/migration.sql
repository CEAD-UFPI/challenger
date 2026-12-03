-- Saída, retorno e diárias passam a ser por agente.
-- A solicitação mantém o período total (primeira saída e último retorno).

ALTER TABLE "detalhes_solicitacao" ADD COLUMN "dataIda" TIMESTAMP(3);
ALTER TABLE "detalhes_solicitacao" ADD COLUMN "dataVolta" TIMESTAMP(3);

-- Agentes já registrados recebem as datas da própria solicitação
UPDATE "detalhes_solicitacao" d
SET "dataIda" = s."dataIda", "dataVolta" = s."dataVolta"
FROM "solicitacoes" s
WHERE s."id" = d."solicitationId";

ALTER TABLE "detalhes_solicitacao" ALTER COLUMN "dataIda" SET NOT NULL;
ALTER TABLE "detalhes_solicitacao" ALTER COLUMN "dataVolta" SET NOT NULL;

-- Prazo do relatório: 5 dias após o retorno DESTE agente
CREATE OR REPLACE FUNCTION generate_travel_report()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO "relatorios_viagem" ("detailId", "createdAt", "prazoLimite", "status")
  VALUES (NEW.id, NOW(), NEW."dataVolta" + INTERVAL '5 days', 'ABERTO')
  ON CONFLICT ("detailId") DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
