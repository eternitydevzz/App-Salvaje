-- Migración 0008 · regla 8 cambiada por el dueño el 2026-12-12 (hallazgo 2 del recorrido, informe 32 §9).
-- Las sesiones se guardan en la base para que reiniciar o actualizar la app no obligue a volver a entrar.
-- Solo la huella SHA-256 del token (nunca el token). Salir, recuperar la cuenta o caducar la marcan como borrada (eliminado_en).
CREATE TABLE sesion (
  id TEXT PRIMARY KEY,
  marca_id TEXT NOT NULL REFERENCES marca(id),
  persona_id TEXT NOT NULL REFERENCES persona(id),
  huella TEXT NOT NULL UNIQUE,
  caduca_en TEXT NOT NULL,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  eliminado_en TEXT
);
CREATE INDEX idx_sesion_persona ON sesion(persona_id);
