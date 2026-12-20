-- SentAlert exists so the same alert never goes out twice. Its unique index
-- didn't manage that when "occurrenceId" was NULL, because Postgres counts two
-- NULLs as different values: the rule covered every case except the one it was
-- most needed for.
--
-- NULL is exactly what an alert about a shiur rather than one of its dates
-- has ("a shul you follow posted a new shiur", FR-15), so without this two of
-- those could be written for the same user and the same shiur.
--
-- NULLS NOT DISTINCT makes two NULLs count as equal. It needs Postgres 15 or
-- later; ours is 16 locally (docker-compose.yml) and 16.15 on AWS RDS.
-- Prisma can't say this in schema.prisma, so the index is written out here.

DROP INDEX IF EXISTS "SentAlert_userId_occurrenceId_kind_key";

CREATE UNIQUE INDEX "SentAlert_userId_occurrenceId_kind_key"
  ON "SentAlert" ("userId", "occurrenceId", "kind") NULLS NOT DISTINCT;
