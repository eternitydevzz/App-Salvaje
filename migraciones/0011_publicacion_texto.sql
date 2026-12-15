-- Migración 0011 · revisión de Q2-2 (13-dic).
-- El texto que se mandó de verdad a Zernio (el propio de la pantalla o la descripción de entonces; también al reintentar).
-- Con él se busca la publicación dudosa en Zernio. Vacío en las publicaciones de antes: esas nunca pasan solas a «fallida».
-- Para deshacerla: ALTER TABLE publicacion DROP COLUMN texto;
ALTER TABLE publicacion ADD COLUMN texto TEXT;
