-- Migración 0031 · v2, oleada 2 (agente 61, Review Focus 1).
-- `en_prueba` de la membresía en el cliente activo, releído del central al refrescar la sesión y al elegir cliente.
-- 0/1; NULL = no se sabe (aún no se ha leído, o la persona no tiene rol en ese cliente). Lo usan las reglas de publicar
-- (un clipper en prueba no publica directo) también cuando el central no responde.
ALTER TABLE sesion_central ADD COLUMN en_prueba INTEGER CHECK (en_prueba IS NULL OR en_prueba IN (0, 1));
