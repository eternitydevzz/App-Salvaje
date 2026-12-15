-- Migración 0020 · Etiquetas de gancho con IA (diseño docs/superpowers/specs/2026-12-14-etiquetas-gancho-design.md).
-- El tipo de gancho que Claude pone a cada vídeo de la competencia y a cada versión publicada tuya (una llamada por vídeo,
-- solo cuando la persona lo pide). NULL = sin etiquetar. Para deshacerla:
--   ALTER TABLE video_competencia DROP COLUMN gancho_tipo; ALTER TABLE version DROP COLUMN gancho_tipo;
ALTER TABLE video_competencia ADD COLUMN gancho_tipo TEXT
  CHECK (gancho_tipo IS NULL OR gancho_tipo IN ('pregunta','dato','polemica','historia','promesa','error','lista','otro'));
ALTER TABLE version ADD COLUMN gancho_tipo TEXT
  CHECK (gancho_tipo IS NULL OR gancho_tipo IN ('pregunta','dato','polemica','historia','promesa','error','lista','otro'));
