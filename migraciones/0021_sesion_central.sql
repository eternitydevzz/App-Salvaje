-- Migración 0021 · v2, oleada 1 (plan docs/superpowers/plans/2026-12-15-v2-oleada1-central.md, tarea B2).
-- Sesiones abiertas con el central (Supabase), solo en modo central. Como `sesion` (0008), la clave es la huella SHA-256
-- del token local de la cookie (nunca el token). El access y el refresh token de Supabase van cifrados con lib/cifrado.ts.
-- `email` es el de la cuenta del central (la persona local puede llevar otro si ya había una cuenta v1 con ese email).
-- `persona_id` es el uuid de Supabase, que también es el id de la persona local. Salir o un refresh rechazado borran la fila.
CREATE TABLE sesion_central (
  token_local_hash TEXT PRIMARY KEY,
  persona_id TEXT NOT NULL REFERENCES persona(id),
  email TEXT NOT NULL,
  access_cifrado TEXT NOT NULL,
  refresh_cifrado TEXT NOT NULL,
  caduca_en TEXT NOT NULL,
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);
CREATE INDEX idx_sesion_central_persona ON sesion_central(persona_id);
