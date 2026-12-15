-- Central de Maestria Clips v2 · F7 estilos compartidos (agente 69, V2-FR-060).
-- Un estilo validado se publica: su carpeta pequeña (spec, transcripción, análisis, capturas; nunca vídeos) va al
-- bucket privado «estilos» en <global|cliente_id>/<estilo>/v<version>/ y su ficha a estilo_publicado.
-- Global: solo superadmin. De cliente: superadmin, admin y director de ese cliente (permiso crear_estilos).
-- Leer: los globales, quien tenga alguna membresía (o sea superadmin); los de cliente, los miembros de ese cliente.
-- Fuente de verdad: central/pruebas/estilos.test.ts.

create table public.estilo_publicado (
  id text primary key default public.nuevo_ulid(),
  cliente_id text null references public.cliente (id) on delete cascade,
  ambito text not null check (ambito in ('global', 'cliente')),
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  carpeta text not null check (length(btrim(carpeta)) between 1 and 120),
  ruta_storage text not null,
  version int not null default 1 check (version >= 1),
  publicado_por uuid not null references public.persona (id) on delete restrict,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  eliminado_en timestamptz null,
  check ((ambito = 'global') = (cliente_id is null))
);
-- Mismo nombre en la misma carpeta y el mismo ámbito: se vuelve a publicar subiendo la versión, no se duplica.
create unique index estilo_publicado_unico
  on public.estilo_publicado (coalesce(cliente_id, ''), lower(carpeta), lower(nombre))
  where eliminado_en is null;
create index estilo_publicado_cliente on public.estilo_publicado (cliente_id);

create or replace function public.estilo_publicado_al_dia() returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;
create trigger estilo_publicado_al_dia before update on public.estilo_publicado
for each row execute function public.estilo_publicado_al_dia();

-- ¿Puede la persona que llama publicar en este ámbito? (null = global)
create or replace function public.puede_publicar_estilo(cliente text) returns boolean
language sql stable security definer
set search_path = public
as $$
  select case
    when cliente is null or cliente = 'global' then public.es_superadmin()
    else coalesce(public.rol_en(cliente) in ('superadmin', 'admin', 'director'), false)
  end;
$$;

-- ¿Ve la persona que llama los estilos de este ámbito? (null = global: quien tenga una membresía activa o sea superadmin)
create or replace function public.ve_estilos_de(cliente text) returns boolean
language sql stable security definer
set search_path = public
as $$
  select case
    when cliente is null or cliente = 'global' then public.es_superadmin() or exists (
      select 1 from public.membresia m
        join public.persona p on p.id = m.persona_id
       where m.persona_id = auth.uid() and m.eliminado_en is null and p.estado = 'activa')
    else public.rol_en(cliente) is not null
  end;
$$;

alter table public.estilo_publicado enable row level security;
revoke all on public.estilo_publicado from anon;

create policy estilo_publicado_leer on public.estilo_publicado for select to authenticated
using (public.ve_estilos_de(cliente_id));
create policy estilo_publicado_crear on public.estilo_publicado for insert to authenticated
with check (publicado_por = auth.uid() and public.puede_publicar_estilo(cliente_id));
create policy estilo_publicado_editar on public.estilo_publicado for update to authenticated
using (public.puede_publicar_estilo(cliente_id))
with check (publicado_por = auth.uid() and public.puede_publicar_estilo(cliente_id));
revoke delete on public.estilo_publicado from authenticated;
-- No se cambia de ámbito ni de cliente al volver a publicar.
revoke update on public.estilo_publicado from authenticated;
grant update (nombre, carpeta, ruta_storage, version, publicado_por, eliminado_en) on public.estilo_publicado to authenticated;

-- Storage: bucket privado, 20 MB por archivo (el validador de la app pone el tope de 20 MB a toda la carpeta) y sin vídeos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('estilos', 'estilos', false, 20 * 1024 * 1024,
        array['application/json', 'image/png', 'image/jpeg', 'image/webp', 'text/plain'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy estilos_storage_leer on storage.objects for select to authenticated
using (bucket_id = 'estilos' and public.ve_estilos_de((storage.foldername(name))[1]));
create policy estilos_storage_subir on storage.objects for insert to authenticated
with check (bucket_id = 'estilos' and public.puede_publicar_estilo((storage.foldername(name))[1]));
create policy estilos_storage_cambiar on storage.objects for update to authenticated
using (bucket_id = 'estilos' and public.puede_publicar_estilo((storage.foldername(name))[1]))
with check (bucket_id = 'estilos' and public.puede_publicar_estilo((storage.foldername(name))[1]));
create policy estilos_storage_borrar on storage.objects for delete to authenticated
using (bucket_id = 'estilos' and public.puede_publicar_estilo((storage.foldername(name))[1]));
