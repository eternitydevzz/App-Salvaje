-- Migración 0016 · Carruseles (F7, decisión del dueño del 14-dic; diseño docs/superpowers/specs/2026-12-14-carruseles-design.md §2).
-- `carrusel` gana lo que necesita el motor de Carrusel Creator Pro (copiado en motores/carrusel/kit). La columna
-- `estado` de la 0001 se queda (borrador/listo/fallido); la fase de trabajo va en `fase`.
-- `marca_carrusel`: kit de marca del carrusel (handle, color, ángulo, ropa, fotos del personaje y referencias de estilo).
-- Los archivos viven en datos/carruseles/perfiles/m_<marca>/marca/{fotos,estilo}/.
-- Para deshacerla: DROP TABLE marca_carrusel; DROP INDEX uq_carrusel_nombre; y reconstruir carrusel sin las columnas nuevas.

ALTER TABLE carrusel ADD COLUMN nombre TEXT;                                  -- c_<id en minúsculas> (nombre en el kit)
ALTER TABLE carrusel ADD COLUMN titulo TEXT NOT NULL DEFAULT '';
ALTER TABLE carrusel ADD COLUMN enlace_origen TEXT;
ALTER TABLE carrusel ADD COLUMN slides INTEGER NOT NULL DEFAULT 0;
ALTER TABLE carrusel ADD COLUMN cta TEXT NOT NULL DEFAULT '';
ALTER TABLE carrusel ADD COLUMN fondo TEXT NOT NULL DEFAULT 'oscuro' CHECK (fondo IN ('oscuro','claro'));
ALTER TABLE carrusel ADD COLUMN fase TEXT NOT NULL DEFAULT 'ficha' CHECK (fase IN ('ficha','generando','revision','elegir','cerrado','fallido'));
ALTER TABLE carrusel ADD COLUMN descripcion TEXT;
ALTER TABLE carrusel ADD COLUMN variaciones_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE carrusel ADD COLUMN trabajo_id TEXT;                               -- último trabajo del motor
CREATE UNIQUE INDEX uq_carrusel_nombre ON carrusel(nombre) WHERE nombre IS NOT NULL;
CREATE INDEX carrusel_marca ON carrusel (marca_id, eliminado_en, creado_en);

CREATE TABLE marca_carrusel (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),                          -- quien la creó
  handle TEXT NOT NULL DEFAULT '',
  azul TEXT NOT NULL DEFAULT '#1A79FB',
  angulo TEXT NOT NULL DEFAULT '',
  ropa TEXT NOT NULL DEFAULT '',
  tope_imagenes_dia INTEGER NOT NULL DEFAULT 60,
  fotos_json TEXT NOT NULL DEFAULT '[]',                                      -- nombres en marca/fotos/ (máx. 2)
  estilos_json TEXT NOT NULL DEFAULT '[]',                                    -- nombres en marca/estilo/ (máx. 3)
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);
CREATE UNIQUE INDEX uq_marca_carrusel ON marca_carrusel(marca_id) WHERE eliminado_en IS NULL;
