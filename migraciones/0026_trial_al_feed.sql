-- Migración 0026 · v2, oleada 2 (A5, F4b, V2-FR-028): «Al feed» de un Trial Reel lo decide y lo marca una persona.
-- Zernio no pasa un Trial Reel al feed por API ([sin comprobar] en la spec): la persona lo hace en Instagram y lo marca
-- aquí. Desde entonces deja «Trials activos» y cuenta como reel de feed en el aviso 6:1 (V2-FR-027).
-- Para deshacerla: ALTER TABLE publicacion DROP COLUMN al_feed_por; ALTER TABLE publicacion DROP COLUMN al_feed_en;
ALTER TABLE publicacion ADD COLUMN al_feed_en TEXT;
ALTER TABLE publicacion ADD COLUMN al_feed_por TEXT REFERENCES persona(id);
