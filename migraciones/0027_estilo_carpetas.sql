-- Migración 0027 · v2, oleada 2, F7 (agente 69, V2-FR-060): estilos en carpetas y estilos compartidos por el central.
-- carpeta_menu: ruta de la carpeta del menú («Viral», «Talking head/Entrevistas», «Clientes/<cliente>»). Los que ya hay, a Viral.
-- origen: «local» (hecho en este equipo) o «central» (bajado de estilo_publicado; no se edita aquí).
-- publicado_id y publicado_version: la fila de estilo_publicado del central (al publicarlo o al bajarlo) y su versión.
ALTER TABLE estilo ADD COLUMN carpeta_menu TEXT NOT NULL DEFAULT 'Viral';
ALTER TABLE estilo ADD COLUMN origen TEXT NOT NULL DEFAULT 'local' CHECK (origen IN ('local','central'));
ALTER TABLE estilo ADD COLUMN publicado_id TEXT;
ALTER TABLE estilo ADD COLUMN publicado_version INTEGER;
CREATE INDEX estilo_publicado ON estilo (marca_id, publicado_id);
