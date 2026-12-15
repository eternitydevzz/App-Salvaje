-- Migración 0004 · umbral de «pegando» configurable por marca (FR-030, regla 31 de api-local.md).
-- Más de este número de vistas en sus primeras 24 h = «pegando». Las marcas que ya existen quedan con 10.000, el valor de antes.
ALTER TABLE marca ADD COLUMN umbral_pegando INTEGER NOT NULL DEFAULT 10000;
