-- Migración 0028 · v2, oleada 2, F8 (agente A10): fijados estilo YouTube (V2-FR-063).
-- Una fila por imagen que deja el motor `fijado_youtube` (frame + una frase del bloc). `trabajo_id` agrupa las de una
-- misma tanda; `ruta` es relativa a datos/ (fijados/<trabajo_id>/fijado-NN.jpg).
-- Al publicarlo por Zernio (una imagen suelta en el feed) se guardan aquí la cuenta, el id del post y la hora. No va a la
-- tabla `publicacion` de la v1: su CHECK pide versión o carrusel, y rehacerla tocaría lo de otros. Al central sí va
-- como `publicacion` con `tipo = 'fijado'` (contracts/central.md), por la bandeja de la oleada 1 tal como está.
-- Para deshacerla: DROP TABLE fijado;
CREATE TABLE fijado (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  trabajo_id TEXT NOT NULL,
  n INTEGER NOT NULL CHECK (n BETWEEN 1 AND 100),
  frase TEXT NOT NULL,
  ruta TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'generado' CHECK (estado IN ('generado','publicada','fallida')),
  cuenta_social_id TEXT REFERENCES cuenta_social(id),
  zernio_post_id TEXT,
  publicada_en TEXT,
  error TEXT,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);
CREATE INDEX fijado_marca ON fijado (marca_id, eliminado_en, creado_en);
