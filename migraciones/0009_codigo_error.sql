-- Migración 0009 · hallazgo 7 del recorrido del 12-dic (informe 32 §9).
-- El código del error (p. ej. «sin_audio»), para que Errores lo enseñe en el idioma de la interfaz (regla 45). Lo ya registrado queda vacío.
ALTER TABLE error_app ADD COLUMN codigo TEXT;
