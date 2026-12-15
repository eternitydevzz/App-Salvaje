-- Central de Maestria Clips v2 · F4a: Revisión y brutos compartidos (oleada 2, agente 64).
-- Fuente de verdad: central/pruebas/revision.test.ts. V2-FR-029 (brutos), V2-FR-030 (envío) y V2-FR-031 (revisar).

-- envio_revision ----------------------------------------------------------------------------------
-- Lo que un clipper en prueba manda a revisar: sus versiones (ids locales de su equipo), la cuenta donde irán y el
-- enlace de Drive donde el director las ve. El director pide cambios, aprueba (encargos «publicar») o da el check.
create table public.envio_revision (
  id text primary key default public.nuevo_ulid(),
  cliente_id text not null references public.cliente (id) on delete cascade,
  clipper_id uuid not null references public.persona (id) on delete cascade,
  cuenta_social_id text not null references public.cuenta_social (id) on delete cascade,
  version_ids text[] not null check (cardinality(version_ids) between 1 and 20),
  enlace_drive text not null check (enlace_drive ~* '^https?://'),
  -- Cómo se publica cuando se apruebe (Trial Reel o Reel normal al feed). Desvío: no estaba en el plan.
  tipo text not null default 'trial' check (tipo in ('trial', 'feed')),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'cambios', 'aprobado')),
  comentario text null,
  revisado_por uuid null references public.persona (id) on delete set null,
  revisado_en timestamptz null,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);
create index envio_revision_cliente on public.envio_revision (cliente_id, estado, creado_en);
create index envio_revision_clipper on public.envio_revision (clipper_id, creado_en);

-- ¿Puede quien llama revisar en ese cliente? Solo superadmin, admin y director (plan §5, «Revisar»).
create or replace function public.puede_revisar(cliente text) returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce(public.rol_en(cliente) in ('superadmin', 'admin', 'director'), false);
$$;
revoke execute on function public.puede_revisar(text) from public, anon;
grant execute on function public.puede_revisar(text) to authenticated;

alter table public.envio_revision enable row level security;
-- Leer: el propio clipper y quien revisa en ese cliente.
create policy envio_revision_leer on public.envio_revision for select to authenticated
using (clipper_id = auth.uid() or public.puede_revisar(cliente_id));
-- Crear: a su nombre, siendo miembro que edita (no usuario), pendiente y sin revisar, con una cuenta del mismo cliente.
create policy envio_revision_crear on public.envio_revision for insert to authenticated
with check (
  clipper_id = auth.uid()
  and public.rol_en(cliente_id) in ('superadmin', 'admin', 'director', 'clipper')
  and estado = 'pendiente'
  and comentario is null
  and revisado_por is null
  and revisado_en is null
  and exists (
    select 1 from public.cuenta_social c
     where c.id = envio_revision.cuenta_social_id and c.cliente_id = envio_revision.cliente_id and c.eliminado_en is null)
);
-- Cambiar: solo por pedir_cambios / aprobar_envio. Nadie borra.
revoke update, delete on public.envio_revision from authenticated;
revoke all on public.envio_revision from anon;

-- Lee el envío (bloqueado) y comprueba que quien llama puede revisarlo y que sigue pendiente.
create or replace function public.envio_para_revisar(envio text) returns public.envio_revision
language plpgsql security definer
set search_path = public
as $$
declare
  e public.envio_revision;
begin
  select * into e from public.envio_revision x where x.id = envio and x.eliminado_en is null for update;
  if not found then
    raise exception 'No existe ese envío' using errcode = 'P0002';
  end if;
  if not public.puede_revisar(e.cliente_id) then
    raise exception 'No puedes revisar en este cliente' using errcode = '42501';
  end if;
  if e.estado <> 'pendiente' then
    raise exception 'Este envío ya está revisado (%)', e.estado using errcode = '22023';
  end if;
  return e;
end;
$$;
revoke execute on function public.envio_para_revisar(text) from public, anon, authenticated;

-- «Pedir cambios»: el clipper lo ve con el comentario y manda otro envío.
create or replace function public.pedir_cambios(envio text, comentario text) returns void
language plpgsql security definer
set search_path = public
as $$
declare
  e public.envio_revision;
begin
  e := public.envio_para_revisar(envio);
  update public.envio_revision x
     set estado = 'cambios',
         comentario = nullif(btrim(pedir_cambios.comentario), ''),
         revisado_por = auth.uid(),
         revisado_en = now()
   where x.id = e.id;
end;
$$;
revoke execute on function public.pedir_cambios(text, text) from public, anon;
grant execute on function public.pedir_cambios(text, text) to authenticated;

-- «Aprobar y publicar»: un encargo «publicar» por versión, que ejecuta la app del clipper (el central nunca publica).
create or replace function public.aprobar_envio(envio text) returns setof public.encargo
language plpgsql security definer
set search_path = public
as $$
declare
  e public.envio_revision;
begin
  e := public.envio_para_revisar(envio);
  update public.envio_revision x
     set estado = 'aprobado', revisado_por = auth.uid(), revisado_en = now()
   where x.id = e.id;
  return query
    insert into public.encargo (cliente_id, pedido_por, ejecuta, tipo, datos)
    select e.cliente_id, auth.uid(), e.clipper_id, 'publicar',
           jsonb_build_object('version_id', v.version_id, 'cuenta_social_id', e.cuenta_social_id, 'tipo', e.tipo, 'envio_id', e.id)
      from unnest(e.version_ids) with ordinality as v(version_id, n)
     order by v.n
    returning *;
end;
$$;
revoke execute on function public.aprobar_envio(text) from public, anon;
grant execute on function public.aprobar_envio(text) to authenticated;

-- «Dar el check»: el clipper deja de estar en prueba y publica sin revisión.
create or replace function public.dar_check(persona uuid, cliente text) returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.puede_revisar(cliente) then
    raise exception 'No puedes dar el check en este cliente' using errcode = '42501';
  end if;
  update public.membresia m
     set en_prueba = false
   where m.persona_id = dar_check.persona and m.cliente_id = dar_check.cliente
     and m.rol = 'clipper' and m.eliminado_en is null;
  if not found then
    raise exception 'Esa persona no es clipper de este cliente' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.dar_check(uuid, text) from public, anon;
grant execute on function public.dar_check(uuid, text) to authenticated;

-- bruto_enlace (V2-FR-029): cualquiera con acceso al cliente, también el usuario, comparte un enlace a su nombre.
drop policy bruto_enlace_crear on public.bruto_enlace;
create policy bruto_enlace_crear on public.bruto_enlace for insert to authenticated
with check (persona_id = auth.uid() and public.rol_en(cliente_id) is not null);
