-- Migración 0015 · Conexión Pixabay (B-roll de stock gratis; Pexels no le dio clave al dueño, 14-dic).
-- Diseño docs/superpowers/specs/2026-12-14-broll-design.md §4. SQLite no cambia un CHECK en su sitio: se reconstruye
-- `conexion` con las mismas columnas y filas, y se vuelve a crear su índice único.
-- Para deshacerla: la misma reconstrucción con la lista de servicios de la 0013 (borrando antes las filas pixabay).
-- mclips: sin-claves-foraneas

CREATE TABLE conexion_0015 (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  servicio TEXT NOT NULL CHECK (servicio IN ('claude','codex','zernio','scrapecreators','elevenlabs','heygen','voicestudio','pexels','blender','pixabay')),
  estado TEXT NOT NULL DEFAULT 'sin_configurar' CHECK (estado IN ('sin_configurar','configurada','probada','error')),
  secreto_cifrado TEXT,
  comprobada_en TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

INSERT INTO conexion_0015 (id, marca_id, persona_id, servicio, estado, secreto_cifrado, comprobada_en, creado_en, actualizado_en, eliminado_en)
  SELECT id, marca_id, persona_id, servicio, estado, secreto_cifrado, comprobada_en, creado_en, actualizado_en, eliminado_en FROM conexion;

DROP TABLE conexion;
ALTER TABLE conexion_0015 RENAME TO conexion;
CREATE UNIQUE INDEX uq_conexion_servicio ON conexion(marca_id, servicio) WHERE eliminado_en IS NULL;
