-- Migración 0010 · hallazgo 1 del ensayo real R3-11 (informe 32 §10).
-- Cuándo detectó Zernio que el Reel ya no está en la plataforma (borrado en Instagram o retirado por ella:
-- platforms[].removedFromPlatformAt). El estado sigue «publicada», como en Zernio; lo ya publicado queda vacío.
ALTER TABLE publicacion ADD COLUMN retirada_en TEXT;
