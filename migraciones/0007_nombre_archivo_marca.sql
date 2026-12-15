-- Migración 0007 · hallazgo 3 del recorrido del 12-dic (informe 32 §9): Mi marca enseña los documentos ya subidos.
-- El nombre real del documento (p. ej. «oferta.pdf»), como en la maqueta. Lo ya subido queda vacío (la app enseña el tipo y el formato).
ALTER TABLE archivo_marca ADD COLUMN nombre TEXT;
