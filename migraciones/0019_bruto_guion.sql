-- Migración 0019 · FR-016 (diseño docs/superpowers/specs/2026-12-14-fr040-fr016-design.md §2, aprobado el 14-dic).
-- De qué guion salió un bruto (el que se leyó con el teleprompter). Admite vacío: lo ya subido queda sin guion.
-- Para deshacerla: ALTER TABLE bruto DROP COLUMN guion_id;
ALTER TABLE bruto ADD COLUMN guion_id TEXT REFERENCES guion(id);
