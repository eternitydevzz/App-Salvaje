-- Migración 0014 · Música de la marca (diseño docs/superpowers/specs/2026-12-14-f11-chat-y-musica-design.md, parte B).
-- Tabla propia y no `archivo_marca`: su CHECK de tipo obligaría a rehacer esa tabla. El archivo vive en
-- datos/marca/musica/<id>.<ext> (MP3, M4A o WAV); `ruta` es relativa a la carpeta de datos.
-- Para deshacerla: DROP TABLE pista_musica;

CREATE TABLE pista_musica (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  nombre TEXT NOT NULL,                                -- el del archivo sin extensión (≤ 80)
  ruta TEXT NOT NULL,                                  -- relativa a datos: marca/musica/<id>.<ext>
  duracion_s REAL NOT NULL,                            -- medida con ffprobe (5 s–15 min)
  creado_en TEXT NOT NULL, actualizado_en TEXT NOT NULL, eliminado_en TEXT
);
CREATE INDEX pista_musica_marca ON pista_musica (marca_id, eliminado_en);
