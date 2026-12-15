-- mclips: sin-claves-foraneas
-- Migración 0003 · version.formato admite «base» (la versión sin título; el motor `versiones` la devuelve así).
-- SQLite no cambia un CHECK en su sitio: se crea la tabla nueva, se copian las filas, se borra la vieja y se renombra (procedimiento de
-- SQLite). La línea de arriba hace que el ejecutor desactive las claves foráneas durante la migración y compruebe todas antes de confirmar.
CREATE TABLE version_nueva (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  clip_id TEXT NOT NULL REFERENCES clip(id),
  estilo_id TEXT REFERENCES estilo(id),
  formato TEXT NOT NULL CHECK (formato IN ('base','vertical_completo','franjas_titulo','titulo_subrayado','titulo_desaparece')),
  gancho TEXT,
  descripcion TEXT,
  huella_dhash TEXT,
  ruta TEXT,
  limpio INTEGER NOT NULL DEFAULT 0 CHECK (limpio IN (0,1)),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

INSERT INTO version_nueva (id, marca_id, persona_id, clip_id, estilo_id, formato, gancho, descripcion, huella_dhash, ruta, limpio, creado_en, actualizado_en, eliminado_en)
  SELECT id, marca_id, persona_id, clip_id, estilo_id, formato, gancho, descripcion, huella_dhash, ruta, limpio, creado_en, actualizado_en, eliminado_en FROM version;

DROP TABLE version;
ALTER TABLE version_nueva RENAME TO version;
CREATE INDEX idx_version_huella ON version(huella_dhash);
