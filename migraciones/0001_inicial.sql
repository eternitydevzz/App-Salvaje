-- Migración 0001 · esquema inicial de Maestria Clips v1 (ver specs/001-maestria-clips-v1/data-model.md)
-- Reglas: ULID de texto, fechas ISO 8601 UTC, borrado lógico, marca_id y persona_id en toda tabla de negocio.

CREATE TABLE migracion (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  actualizado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  eliminado_en TEXT
);

CREATE TABLE persona (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  hash_contrasena TEXT NOT NULL,
  hash_recuperacion TEXT NOT NULL,
  idioma_interfaz TEXT NOT NULL DEFAULT 'es' CHECK (idioma_interfaz IN ('es','en')),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE ubicacion (
  id TEXT PRIMARY KEY,
  ciudad TEXT NOT NULL,
  estado TEXT,
  pais TEXT NOT NULL,
  codigo TEXT,
  latitud REAL,
  longitud REAL,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE marca (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  logo_ruta TEXT,
  tono TEXT,
  cliente_ideal TEXT,
  oferta TEXT,
  competencia TEXT,
  idioma_textos TEXT NOT NULL DEFAULT 'neutro' CHECK (idioma_textos IN ('neutro','latino','es-ES','en')),
  ubicacion_defecto_id TEXT REFERENCES ubicacion(id),
  tope_creditos_mes INTEGER,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE archivo_marca (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('cliente_ideal','oferta','competencia')),
  ruta TEXT NOT NULL,
  texto_extraido TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE conexion (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  servicio TEXT NOT NULL CHECK (servicio IN ('claude','codex','zernio','scrapecreators','elevenlabs','heygen','voicestudio')),
  estado TEXT NOT NULL DEFAULT 'sin_configurar' CHECK (estado IN ('sin_configurar','configurada','probada','error')),
  secreto_cifrado TEXT,
  comprobada_en TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE cuenta_social (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  red TEXT NOT NULL CHECK (red IN ('instagram','tiktok','youtube','facebook')),
  usuario TEXT NOT NULL,
  zernio_cuenta_id TEXT,
  ubicacion_id TEXT REFERENCES ubicacion(id),
  estado TEXT NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa','pausada','desconectada')),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE cuenta_competencia (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  red TEXT NOT NULL CHECK (red IN ('instagram','tiktok','youtube','facebook')),
  usuario TEXT NOT NULL,
  media_vistas REAL,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE video_competencia (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  cuenta_competencia_id TEXT NOT NULL REFERENCES cuenta_competencia(id),
  url TEXT NOT NULL,
  vistas INTEGER,
  veces_sobre_media REAL,
  duracion_s REAL,
  transcripcion TEXT,
  creditos_gastados INTEGER NOT NULL DEFAULT 0,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE estructura (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  video_competencia_id TEXT REFERENCES video_competencia(id),
  nombre TEXT NOT NULL,
  pasos_json TEXT NOT NULL,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE guion (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  estructura_id TEXT REFERENCES estructura(id),
  tema TEXT NOT NULL,
  texto TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE bruto (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  origen TEXT NOT NULL CHECK (origen IN ('archivo','youtube','url','grabacion')),
  ruta TEXT,
  url TEXT,
  duracion_s REAL,
  bytes INTEGER,
  transcripcion_ruta TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE clip (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  bruto_id TEXT NOT NULL REFERENCES bruto(id),
  inicio_s REAL NOT NULL,
  fin_s REAL NOT NULL CHECK (fin_s > inicio_s),
  puntuacion REAL,
  ruta TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE estilo (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  nombre TEXT NOT NULL,
  carpeta TEXT NOT NULL,
  motor TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','validado','roto')),
  validado_en TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE version (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  clip_id TEXT NOT NULL REFERENCES clip(id),
  estilo_id TEXT REFERENCES estilo(id),
  formato TEXT NOT NULL CHECK (formato IN ('vertical_completo','franjas_titulo','titulo_subrayado','titulo_desaparece')),
  gancho TEXT,
  descripcion TEXT,
  huella_dhash TEXT,
  ruta TEXT,
  limpio INTEGER NOT NULL DEFAULT 0 CHECK (limpio IN (0,1)),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE carrusel (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  origen TEXT NOT NULL CHECK (origen IN ('instagram','guion')),
  guion_id TEXT REFERENCES guion(id),
  ficha_ruta TEXT,
  estado TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador','listo','fallido')),
  zip_ruta TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE error_app (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  sitio TEXT NOT NULL,
  texto TEXT NOT NULL,
  veces INTEGER NOT NULL DEFAULT 1,
  primero_en TEXT NOT NULL,
  ultimo_en TEXT NOT NULL,
  arreglado_en TEXT,
  arreglado_por TEXT CHECK (arreglado_por IS NULL OR arreglado_por IN ('persona','claude_mcp','claude_cli','sistema')),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE publicacion (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  version_id TEXT REFERENCES version(id),
  carrusel_id TEXT REFERENCES carrusel(id),
  cuenta_social_id TEXT NOT NULL REFERENCES cuenta_social(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('trial','normal')),
  zernio_post_id TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','publicada','fallida')),
  publicada_en TEXT,
  error_id TEXT REFERENCES error_app(id),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT,
  CHECK (version_id IS NOT NULL OR carrusel_id IS NOT NULL)
);

CREATE TABLE metrica (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  publicacion_id TEXT NOT NULL REFERENCES publicacion(id),
  leida_en TEXT NOT NULL,
  vistas INTEGER,
  likes INTEGER,
  comentarios INTEGER,
  compartidos INTEGER,
  guardados INTEGER,
  retencion REAL,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE ganador (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  huella_dhash TEXT NOT NULL,
  motivo TEXT NOT NULL CHECK (motivo IN ('p80','manual')),
  marcado_en TEXT NOT NULL,
  pegando INTEGER NOT NULL DEFAULT 0 CHECK (pegando IN (0,1)),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE trabajo (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  tipo TEXT NOT NULL,
  pesado INTEGER NOT NULL DEFAULT 0 CHECK (pesado IN (0,1)),
  estado TEXT NOT NULL DEFAULT 'en_cola' CHECK (estado IN ('en_cola','en_curso','hecho','fallido')),
  entrada_json TEXT NOT NULL,
  progreso REAL NOT NULL DEFAULT 0,
  resultado_json TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE actividad (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  quien TEXT NOT NULL CHECK (quien IN ('persona','claude_mcp','claude_cli','sistema')),
  tipo TEXT NOT NULL,
  donde TEXT,
  resultado TEXT,
  nota TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE clave_cli (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  huella TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  anulada_en TEXT,
  ultimo_uso TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

CREATE TABLE credito_gasto (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  servicio TEXT NOT NULL,
  creditos INTEGER NOT NULL CHECK (creditos >= 0),
  mes TEXT NOT NULL,
  referencia TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);

-- Unicidad solo entre filas no borradas, para poder volver a crear lo que se borró lógicamente.
CREATE UNIQUE INDEX uq_persona_email ON persona(email) WHERE eliminado_en IS NULL;
CREATE UNIQUE INDEX uq_conexion_servicio ON conexion(marca_id, servicio) WHERE eliminado_en IS NULL;
CREATE UNIQUE INDEX uq_cuenta_social ON cuenta_social(marca_id, red, usuario) WHERE eliminado_en IS NULL;
CREATE UNIQUE INDEX uq_cuenta_competencia ON cuenta_competencia(marca_id, red, usuario) WHERE eliminado_en IS NULL;
CREATE UNIQUE INDEX uq_video_competencia_url ON video_competencia(marca_id, url) WHERE eliminado_en IS NULL;
CREATE UNIQUE INDEX uq_error_app ON error_app(marca_id, sitio, texto) WHERE eliminado_en IS NULL;
CREATE UNIQUE INDEX uq_ganador_huella ON ganador(marca_id, huella_dhash) WHERE eliminado_en IS NULL;

CREATE INDEX idx_publicacion_cuenta ON publicacion(cuenta_social_id, publicada_en);
CREATE INDEX idx_metrica_publicacion ON metrica(publicacion_id, leida_en);
CREATE INDEX idx_version_huella ON version(huella_dhash);
CREATE INDEX idx_actividad_creado ON actividad(marca_id, creado_en);
CREATE INDEX idx_credito_mes ON credito_gasto(marca_id, mes);
CREATE INDEX idx_trabajo_estado ON trabajo(estado, pesado);

