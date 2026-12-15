-- Migración 0017 · Metas del mes (diseño docs/superpowers/specs/2026-12-14-metas-design.md).
-- Una meta fija por marca y métrica que vale para todos los meses (no hay historial de metas pasadas).
-- engagement en fracción 0–1; el resto, cantidades. Quitar una meta la marca como borrada (eliminado_en); volver a
-- ponerla reaprovecha la misma fila. Para deshacerla: DROP TABLE objetivo_mensual;

CREATE TABLE objetivo_mensual (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  metrica TEXT NOT NULL CHECK (metrica IN ('vistas','interacciones','engagement','publicadas')),
  objetivo REAL NOT NULL CHECK (objetivo > 0),
  creado_en TEXT NOT NULL, actualizado_en TEXT NOT NULL, eliminado_en TEXT,
  UNIQUE (marca_id, metrica)
);
