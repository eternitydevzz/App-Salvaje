-- Migración 0005 · regla 43 de api-local.md (informe 17, punto 7).
-- 1) Índices para las lecturas frecuentes de métricas y publicaciones. trabajo(estado) ya lo sirve idx_trabajo_estado de 0001,
--    que es (estado, pesado) y empieza por estado: otro índice solo con estado sería un duplicado que se paga en cada escritura.
CREATE INDEX idx_metrica_marca_publicacion ON metrica(marca_id, publicacion_id, leida_en);
CREATE INDEX idx_publicacion_cuenta_estado ON publicacion(cuenta_social_id, estado);

-- 2) ubicacion.marca_id: admite vacío y se rellena con la única marca de la v1 (la primera no borrada, como marcaActual).
ALTER TABLE ubicacion ADD COLUMN marca_id TEXT REFERENCES marca(id);
UPDATE ubicacion SET marca_id = (SELECT id FROM marca WHERE eliminado_en IS NULL ORDER BY id LIMIT 1);

-- 3) archivo_marca.tipo admite 'tono' (FR-007). SQLite no cambia un CHECK en su sitio: tabla nueva, copia de las filas,
--    borrado de la vieja y cambio de nombre. Ninguna tabla apunta a archivo_marca, así que no hace falta apagar las claves foráneas.
CREATE TABLE archivo_marca_nueva (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('cliente_ideal','oferta','competencia','tono')),
  ruta TEXT NOT NULL,
  texto_extraido TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

INSERT INTO archivo_marca_nueva (id, marca_id, persona_id, tipo, ruta, texto_extraido, creado_en, actualizado_en, eliminado_en)
  SELECT id, marca_id, persona_id, tipo, ruta, texto_extraido, creado_en, actualizado_en, eliminado_en FROM archivo_marca;

DROP TABLE archivo_marca;
ALTER TABLE archivo_marca_nueva RENAME TO archivo_marca;
