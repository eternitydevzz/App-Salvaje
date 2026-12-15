-- Central de Maestria Clips v2 · F1b servidor de la agencia (A11, V2-FR-092 y V2-FR-094).
-- 1) version_esquema: lo que «Preparar mi Supabase» ya aplicó en este proyecto (migraciones y funciones, con su huella).
--    Vive en el propio proyecto: así preparar dos veces no repite nada y la app sabe si hay que «Actualizar».
-- 2) La primera persona que se registra en un proyecto vacío queda superadmin y activa.

-- Mismo DDL que manda la app antes de la primera migración (SQL_VERSION_ESQUEMA en app/src/lib/central/servidor.ts):
-- con «if not exists», repetirlo no cambia nada.
create table if not exists public.version_esquema (
  nombre text primary key,
  tipo text not null check (tipo in ('migracion', 'funcion')),
  huella text not null,
  aplicada_en timestamptz not null default now()
);
alter table public.version_esquema enable row level security;
revoke all on public.version_esquema from anon, authenticated;

-- La última migración apuntada (o null): basta con sesión, no da nada más que un nombre de archivo.
create or replace function public.version_esquema_actual() returns text
language sql stable security definer
set search_path = public
as $$
  select max(nombre) from public.version_esquema where tipo = 'migracion';
$$;
revoke all on function public.version_esquema_actual() from public, anon;
grant execute on function public.version_esquema_actual() to authenticated;

-- Primera persona del proyecto → superadmin activa. Disparador aparte (no toca persona_desde_auth, que es de F1/F2).
-- El candado de transacción evita que dos registros a la vez se creen los dos «la primera».
create or replace function public.primera_persona_superadmin() returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('mclips.primera_persona'));
  if not exists (select 1 from public.persona where id <> new.id) then
    update public.persona set es_superadmin = true, estado = 'activa' where id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.primera_persona_superadmin() from public, anon, authenticated;

drop trigger if exists primera_persona_superadmin on public.persona;
create trigger primera_persona_superadmin
  after insert on public.persona
  for each row execute function public.primera_persona_superadmin();
