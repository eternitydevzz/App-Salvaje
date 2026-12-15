-- Migración 0023 · v2, oleada 1 (plan docs/superpowers/plans/2026-12-15-v2-oleada1-central.md, tarea B4).
-- Bandeja de salida hacia el central (solo en modo central): actividad, errores, publicaciones, eventos de clip y
-- métricas se guardan aquí y se envían con upsert por id (el mismo ULID que en local). Si el central no responde o
-- rechaza la fila, se queda con `intentos` + 1 y el último error; se reintenta en la siguiente pasada (cada 60 s).
-- Al enviarse, la fila se borra de la bandeja. `fila` es el JSON con las columnas del contrato del central.
CREATE TABLE bandeja_central (
  id TEXT PRIMARY KEY,
  tabla TEXT NOT NULL CHECK (tabla IN ('actividad','error_app','publicacion','evento_clip','metrica','cliente','cuenta_social')),
  fila TEXT NOT NULL,
  intentos INTEGER NOT NULL DEFAULT 0,
  ultimo_error TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);
