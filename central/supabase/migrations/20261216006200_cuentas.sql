-- F3a · cuentas multi-red (oleada 2, agente 62). Una cuenta viva por cliente, red y usuario (sin mayúsculas):
-- así «crear» responde 23505 (la app: 409 ya_existe) en vez de dejar dos filas que chocarían al bajar a la SQLite,
-- que tiene el mismo índice único (migraciones/0001, uq_cuenta_social). Las borradas no ocupan el usuario.
create unique index cuenta_social_unica on public.cuenta_social (cliente_id, red, lower(usuario)) where eliminado_en is null;
