-- Migración 0018 · FR-040 (diseño docs/superpowers/specs/2026-12-14-fr040-fr016-design.md §1, aprobado el 14-dic).
-- ubicacion era la única tabla de negocio sin persona_id. Admite vacío, como marca_id en la 0005.
-- Relleno: en la v1 no hay tabla que una persona y marca y hay una sola persona (la que creó la cuenta junto con la
-- marca): las filas que ya hay toman la primera persona no borrada. Sin ninguna, quedan vacías.
-- Para deshacerla: ALTER TABLE ubicacion DROP COLUMN persona_id;
ALTER TABLE ubicacion ADD COLUMN persona_id TEXT REFERENCES persona(id);
UPDATE ubicacion SET persona_id = (SELECT id FROM persona WHERE eliminado_en IS NULL ORDER BY creado_en, id LIMIT 1);
