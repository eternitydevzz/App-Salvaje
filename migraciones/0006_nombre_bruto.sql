-- Migración 0006 · hallazgo 4 del ensayo R3-11 (aprobado por el dueño el 2026-12-11).
-- El nombre real del archivo subido (archivo o carpeta), para no enseñar «original.mp4». Lo ya subido queda vacío
-- (la app enseña la fecha de subida) y lo descargado por enlace también (se enseña la URL).
ALTER TABLE bruto ADD COLUMN nombre TEXT;
