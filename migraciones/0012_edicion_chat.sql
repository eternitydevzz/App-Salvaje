-- Migración 0012 · Versiones v2 y chat de edición (diseño docs/superpowers/specs/2026-12-13-versiones-chat-design.md §2).
-- La edición pasa a ser una cosa con nombre: cada render de reelkit de un clip es una fila `edicion` (numerada 1, 2, 3… por
-- clip original), y el chat con Claude guarda sus mensajes en `chat_mensaje`.
-- Para deshacerla: DROP TABLE chat_mensaje; DROP TABLE edicion;

CREATE TABLE edicion (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  clip_origen_id TEXT NOT NULL REFERENCES clip(id),   -- el clip recortado (sin editar)
  padre_id TEXT REFERENCES edicion(id),               -- edición de la que sale (NULL = primera)
  numero INTEGER NOT NULL,                             -- 1, 2, 3… por clip_origen_id
  estilo_id TEXT REFERENCES estilo(id),
  carpeta TEXT NOT NULL,                               -- relativa a datos: ediciones/<id>
  cambios_json TEXT,                                   -- lo que cambió respecto al padre (lista de cambios, §4)
  pedido TEXT,                                         -- lo que pidió la persona (≤ 500), NULL si fue un botón
  origen TEXT NOT NULL CHECK (origen IN ('estilo','chat','cambio_directo')),
  trabajo_id TEXT REFERENCES trabajo(id),
  clip_id TEXT REFERENCES clip(id),                    -- el clip editado que sale (NULL hasta que termina)
  estado TEXT NOT NULL CHECK (estado IN ('en_cola','en_curso','hecha','fallida')),
  calidad_json TEXT,                                   -- salida del control de calidad (Q1), si lo hay
  creado_en TEXT NOT NULL, actualizado_en TEXT NOT NULL, eliminado_en TEXT
);
CREATE UNIQUE INDEX edicion_numero ON edicion (clip_origen_id, numero);
CREATE INDEX edicion_clip ON edicion (clip_id);

CREATE TABLE chat_mensaje (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  clip_origen_id TEXT NOT NULL REFERENCES clip(id),
  edicion_base_id TEXT NOT NULL REFERENCES edicion(id),  -- sobre qué edición se pidió
  edicion_nueva_id TEXT REFERENCES edicion(id),           -- la que salió (NULL si no hubo cambio)
  rol TEXT NOT NULL CHECK (rol IN ('persona','claude')),
  texto TEXT NOT NULL,                                    -- ≤ 500 la persona, ≤ 600 Claude
  resultado TEXT CHECK (resultado IN ('cambio','no_se_puede','invalido','error')),
  no_se_puede_json TEXT,
  creado_en TEXT NOT NULL, actualizado_en TEXT NOT NULL, eliminado_en TEXT
);
CREATE INDEX chat_mensaje_clip ON chat_mensaje (clip_origen_id, creado_en);
CREATE INDEX chat_mensaje_dia ON chat_mensaje (marca_id, rol, creado_en);

-- Relleno: una edición (origen 'estilo') por cada trabajo reelkit de un clip que ya terminó (hecho o fallido). Las
-- validaciones de estilo (dominio.validar_estilo_id, sin clip_id) no son ediciones. Lo que aún está en cola no se rellena.
--  · clip_origen_id: el clip del dominio; si ese clip salió de otra edición (se editó un clip ya editado), se sube por la
--    cadena hasta el clip recortado de verdad.
--  · id y carpeta: la carpeta de entradas.spec (POST /api/clips/:id/editar la guarda absoluta: …/datos/ediciones/<id>/spec.json).
--    Cuenta solo la carpeta que hay justo antes de spec.json, y solo si cuelga de «ediciones/» (la ÚLTIMA de la ruta: la carpeta
--    de datos puede llamarse «Mis ediciones/…»). Si no la hay, o sale vacía o repetida, el id del trabajo y su carpeta de entrada.
--    rtrim(x, replace(x, '/', '')) quita lo que hay tras la última «/»: así se parte la ruta sin funciones de cadena que SQLite no tiene.
--  · numero: por fecha de creación dentro de cada clip original.
--  · estilo_id y clip_id solo si existen (las claves foráneas no se rompen).
WITH RECURSIVE
  ed0 AS (
    SELECT t.id AS trabajo_id, t.marca_id, t.persona_id, t.estado, t.creado_en, t.actualizado_en,
           json_extract(t.entrada_json, '$.dominio.clip_id') AS clip_editado,
           json_extract(t.entrada_json, '$.dominio.estilo_id') AS estilo_id,
           CASE WHEN t.estado = 'hecho' AND json_valid(t.resultado_json) THEN json_extract(t.resultado_json, '$.datos.clip_id') END AS clip_salida,
           coalesce(json_extract(t.entrada_json, '$.entradas.spec'), '') AS spec
      FROM trabajo t
     WHERE t.tipo = 'reelkit' AND t.estado IN ('hecho','fallido') AND t.eliminado_en IS NULL
       AND json_valid(t.entrada_json) AND json_extract(t.entrada_json, '$.dominio.clip_id') IS NOT NULL
  ),
  ed1 AS (  -- dir: la carpeta de spec.json, sin la «/» final
    SELECT *, substr(rtrim(spec, replace(spec, '/', '')), 1, length(rtrim(spec, replace(spec, '/', ''))) - 1) AS dir FROM ed0
  ),
  ed AS (   -- padre: lo que hay antes del último tramo de dir, con su «/» final
    SELECT *, rtrim(dir, replace(dir, '/', '')) AS padre FROM ed1
  ),
  cadena (trabajo_id, origen, paso) AS (
    SELECT trabajo_id, clip_editado, 0 FROM ed
    UNION ALL
    SELECT c.trabajo_id, p.clip_editado, c.paso + 1 FROM cadena c JOIN ed p ON p.clip_salida = c.origen WHERE c.paso < 50
  ),
  raiz AS (
    SELECT c.trabajo_id, c.origen FROM cadena c
     WHERE c.paso = (SELECT max(c2.paso) FROM cadena c2 WHERE c2.trabajo_id = c.trabajo_id)
  ),
  listo AS (
    SELECT e.*, r.origen AS clip_origen_id,
           CASE WHEN (e.padre = 'ediciones/' OR substr(e.padre, -11) = '/ediciones/') AND length(e.dir) > length(e.padre)
                THEN substr(e.dir, length(e.padre) + 1) END AS carpeta_id
      FROM ed e JOIN raiz r ON r.trabajo_id = e.trabajo_id
     WHERE EXISTS (SELECT 1 FROM clip k WHERE k.id = r.origen)
  ),
  unico AS (  -- carpeta_id solo si nadie más la usa (ni como carpeta ni como id de trabajo)
    SELECT l.*,
           CASE WHEN l.carpeta_id IS NOT NULL
                 AND count(*) OVER (PARTITION BY l.carpeta_id) = 1
                 AND NOT EXISTS (SELECT 1 FROM listo o WHERE o.trabajo_id = l.carpeta_id AND o.trabajo_id <> l.trabajo_id)
                THEN l.carpeta_id END AS carpeta_ok
      FROM listo l
  )
INSERT INTO edicion (id, marca_id, persona_id, clip_origen_id, padre_id, numero, estilo_id, carpeta, cambios_json, pedido, origen,
                     trabajo_id, clip_id, estado, calidad_json, creado_en, actualizado_en, eliminado_en)
SELECT coalesce(l.carpeta_ok, l.trabajo_id), l.marca_id, l.persona_id, l.clip_origen_id, NULL,
       ROW_NUMBER() OVER (PARTITION BY l.clip_origen_id ORDER BY l.creado_en, l.trabajo_id),
       CASE WHEN EXISTS (SELECT 1 FROM estilo s WHERE s.id = l.estilo_id) THEN l.estilo_id END,
       CASE WHEN l.carpeta_ok IS NOT NULL THEN 'ediciones/' || l.carpeta_ok ELSE 'trabajos/' || l.trabajo_id || '/entrada' END,
       NULL, NULL, 'estilo', l.trabajo_id,
       CASE WHEN EXISTS (SELECT 1 FROM clip k WHERE k.id = l.clip_salida) THEN l.clip_salida END,
       CASE l.estado WHEN 'hecho' THEN 'hecha' ELSE 'fallida' END,
       NULL, l.creado_en, l.actualizado_en, NULL
  FROM unico l;
