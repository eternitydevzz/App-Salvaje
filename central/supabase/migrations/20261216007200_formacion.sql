-- Central de Maestria Clips v2 · Formación y onboarding (oleada 2, F9, agente A12).
-- Fuente de verdad: central/pruebas/formacion.test.ts.
--
-- leccion: cliente_id null = para todos los clientes. El vídeo es el enlace de Bunny que se pega (nunca se llama a Bunny).
-- leccion_vista: una fila por persona y lección; id = '<persona>:<lección>' para que marcarla dos veces no duplique.
-- onboarding_progreso: una fila por persona (id = su uuid en texto) con la plataforma, los pasos hechos y si dijo «Luego».
--
-- Quién ve Formación (como el menú de la maqueta v2): superadmin, admin, admin_clippers y clipper. El director y el
-- usuario no. Crean lecciones: el superadmin (para todos o para un cliente); admin y admin_clippers, de su cliente.

create table public.leccion (
  id text primary key default public.nuevo_ulid(),
  cliente_id text null references public.cliente (id) on delete cascade,
  titulo text not null check (length(btrim(titulo)) between 1 and 200),
  duracion text not null default '' check (length(duracion) <= 40),
  video_url text null check (video_url is null or (video_url ~ '^https://' and length(video_url) <= 2000)),
  resumen text not null default '' check (length(resumen) <= 4000),
  pasos jsonb not null default '[]'::jsonb check (jsonb_typeof(pasos) = 'array'),
  mapa jsonb not null default '[]'::jsonb check (jsonb_typeof(mapa) = 'array'),
  orden int not null default 0,
  creado_por uuid null default auth.uid() references public.persona (id) on delete set null,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);
create index leccion_cliente on public.leccion (cliente_id, orden);

create table public.leccion_vista (
  id text primary key,
  persona_id uuid not null default auth.uid() references public.persona (id) on delete cascade,
  leccion_id text not null references public.leccion (id) on delete cascade,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null,
  unique (persona_id, leccion_id),
  check (id = persona_id::text || ':' || leccion_id)
);

create table public.onboarding_progreso (
  id text primary key,
  persona_id uuid not null unique default auth.uid() references public.persona (id) on delete cascade,
  plataforma text not null default 'mac' check (plataforma in ('mac', 'windows')),
  hechos jsonb not null default '[]'::jsonb check (jsonb_typeof(hechos) = 'array'),
  pospuesto boolean not null default false,
  actualizado_en timestamptz not null default now(),
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null,
  check (id = persona_id::text)
);

-- ¿Ve Formación quien llama, para una lección de este cliente (o de todos, con null)? Persona activa y con un rol de
-- Formación en ese cliente (o en alguno, si la lección es para todos).
create or replace function public.ve_formacion(cliente text) returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.es_superadmin() or exists (
    select 1 from public.membresia m
      join public.persona p on p.id = m.persona_id
     where m.persona_id = auth.uid()
       and m.eliminado_en is null
       and p.estado = 'activa' and p.eliminado_en is null
       and m.rol in ('admin', 'admin_clippers', 'clipper')
       and (ve_formacion.cliente is null or m.cliente_id = ve_formacion.cliente));
$$;

-- ¿Puede crear o editar una lección de este cliente? Para todos (null), solo el superadmin.
create or replace function public.crea_lecciones(cliente text) returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.es_superadmin()
      or (crea_lecciones.cliente is not null and public.rol_en(crea_lecciones.cliente) in ('admin', 'admin_clippers'));
$$;

revoke execute on function public.ve_formacion(text) from public, anon;
revoke execute on function public.crea_lecciones(text) from public, anon;
grant execute on function public.ve_formacion(text) to authenticated;
grant execute on function public.crea_lecciones(text) to authenticated;

alter table public.leccion enable row level security;
alter table public.leccion_vista enable row level security;
alter table public.onboarding_progreso enable row level security;
revoke all on public.leccion, public.leccion_vista, public.onboarding_progreso from anon;

create policy leccion_leer on public.leccion for select to authenticated
using (public.ve_formacion(cliente_id));
create policy leccion_crear on public.leccion for insert to authenticated
with check (public.crea_lecciones(cliente_id) and creado_por = auth.uid());
create policy leccion_editar on public.leccion for update to authenticated
using (public.crea_lecciones(cliente_id)) with check (public.crea_lecciones(cliente_id));
revoke delete on public.leccion from authenticated;

-- Cada uno ve y marca lo suyo, y solo lecciones que ve (la subconsulta pasa por la RLS de leccion).
create policy leccion_vista_leer on public.leccion_vista for select to authenticated
using (persona_id = auth.uid());
create policy leccion_vista_crear on public.leccion_vista for insert to authenticated
with check (
  persona_id = auth.uid()
  and exists (select 1 from public.leccion l where l.id = leccion_id and l.eliminado_en is null)
);
revoke update, delete on public.leccion_vista from authenticated;

create policy onboarding_leer on public.onboarding_progreso for select to authenticated
using (persona_id = auth.uid());
create policy onboarding_crear on public.onboarding_progreso for insert to authenticated
with check (persona_id = auth.uid());
create policy onboarding_editar on public.onboarding_progreso for update to authenticated
using (persona_id = auth.uid()) with check (persona_id = auth.uid());
revoke delete on public.onboarding_progreso from authenticated;
