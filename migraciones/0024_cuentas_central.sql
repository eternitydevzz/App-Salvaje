-- Migración 0024 · v2, oleada 2, F3a (cuentas multi-red, V2-FR-020 a 022).
-- En modo central las cuentas viven en el central y bajan a esta SQLite con el mismo id (lib/central/cuentas-central.ts).
-- clipper_id: el clipper asignado (uuid del central; sin clave foránea: puede no tener persona en este equipo).
-- compartida: 1 si la cuenta está compartida con el equipo. sincronizada_en: cuándo bajó del central por última vez;
-- NULL = cuenta solo de este equipo (modo local), que la sincronización nunca toca.
-- Para deshacerla: ALTER TABLE cuenta_social DROP COLUMN clipper_id (y compartida y sincronizada_en).
ALTER TABLE cuenta_social ADD COLUMN clipper_id TEXT;
ALTER TABLE cuenta_social ADD COLUMN compartida INTEGER NOT NULL DEFAULT 0 CHECK (compartida IN (0, 1));
ALTER TABLE cuenta_social ADD COLUMN sincronizada_en TEXT;
