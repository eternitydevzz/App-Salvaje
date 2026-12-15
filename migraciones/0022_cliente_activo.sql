-- Migración 0022 · v2, oleada 1 (plan docs/superpowers/plans/2026-12-15-v2-oleada1-central.md, tarea B3).
-- Cliente activo de cada sesión central (el selector de cliente sustituye a la marca única de la v1) y el rol que la
-- persona tiene en él, para que el contexto de las rutas lo sepa sin preguntar al central en cada llamada.
-- NULL = aún no hay cliente elegido (o la persona no tiene ninguno): las rutas con sesión responden 409 sin_cliente.
-- El cliente activo existe también como fila local de `marca`, con el mismo id (ULID) y nombre.
ALTER TABLE sesion_central ADD COLUMN cliente_activo TEXT REFERENCES marca(id);
ALTER TABLE sesion_central ADD COLUMN rol_activo TEXT CHECK (rol_activo IS NULL OR rol_activo IN ('superadmin','admin','director','admin_clippers','clipper','usuario'));
