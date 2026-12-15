-- Central de Maestria Clips v2 · esquema base (F1, tarea A2).
-- Contrato: specs/002-maestria-clips-v2/contracts/central.md.
-- Todas las tablas: id text (ULID; en persona, el uuid de auth.users), creado_en, eliminado_en.

-- ULID en SQL (Crockford base32: 10 caracteres de tiempo en ms + 16 aleatorios).
create or replace function public.nuevo_ulid() returns text
language plpgsql volatile
set search_path = public, extensions
as $$
declare
  alfabeto constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  ms bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  azar bytea := extensions.gen_random_bytes(10);
  salida text := '';
  bits bigint;
  i int;
begin
  for i in reverse 9..0 loop
    salida := salida || substr(alfabeto, ((ms >> (i * 5)) & 31)::int + 1, 1);
  end loop;
  -- 80 bits aleatorios = 2 bloques de 40 bits = 16 caracteres.
  for i in 0..1 loop
    bits := (get_byte(azar, i * 5)::bigint << 32) | (get_byte(azar, i * 5 + 1)::bigint << 24)
          | (get_byte(azar, i * 5 + 2)::bigint << 16) | (get_byte(azar, i * 5 + 3)::bigint << 8)
          | get_byte(azar, i * 5 + 4)::bigint;
    for j in reverse 7..0 loop
      salida := salida || substr(alfabeto, ((bits >> (j * 5)) & 31)::int + 1, 1);
    end loop;
  end loop;
  return salida;
end;
$$;

-- Personas (una por usuario de Supabase Auth).
create table public.persona (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  nombre text not null,
  carpeta_drive text null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'activa', 'bloqueada')),
  es_superadmin boolean not null default false,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);
create unique index persona_email_unico on public.persona (lower(email));

create table public.cliente (
  id text primary key default public.nuevo_ulid(),
  nombre text not null,
  logo_url text null,
  datos_marca jsonb not null default '{}'::jsonb,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);

create table public.membresia (
  id text primary key default public.nuevo_ulid(),
  persona_id uuid not null references public.persona (id) on delete cascade,
  cliente_id text not null references public.cliente (id) on delete cascade,
  rol text not null check (rol in ('admin', 'director', 'admin_clippers', 'clipper', 'usuario')),
  responsable_id uuid null references public.persona (id) on delete set null,
  en_prueba boolean not null default true,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null,
  unique (persona_id, cliente_id)
);
create index membresia_cliente on public.membresia (cliente_id);

create table public.ajuste_global (
  id text primary key default 'global' check (id = 'global'),
  tarifa_por_mil numeric not null default 1,
  umbral_pegando int not null default 10000,
  meta_clips_dia int not null default 5,
  meta_trials_dia int not null default 10,
  ubicacion_modo text not null default 'por_cuenta',
  trials_cuentan_pago boolean not null default true,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);
insert into public.ajuste_global (id) values ('global');

create table public.cuenta_social (
  id text primary key default public.nuevo_ulid(),
  cliente_id text not null references public.cliente (id) on delete cascade,
  red text not null check (red in ('instagram', 'tiktok', 'youtube', 'facebook')),
  usuario text not null,
  clipper_id uuid null references public.persona (id) on delete set null,
  compartida boolean not null default false,
  ubicacion jsonb null,
  zernio_cuenta_id text null,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);
create index cuenta_social_cliente on public.cuenta_social (cliente_id);

create table public.publicacion (
  id text primary key,
  cliente_id text not null references public.cliente (id) on delete cascade,
  cuenta_social_id text not null references public.cuenta_social (id) on delete cascade,
  persona_id uuid not null references public.persona (id) on delete cascade,
  version_id text not null,
  huella_dhash text not null,
  tipo text not null check (tipo in ('trial', 'feed', 'carrusel', 'fijado')),
  estado text not null,
  zernio_post_id text null,
  publicada_en timestamptz null,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);
create index publicacion_cliente on public.publicacion (cliente_id);
create index publicacion_persona on public.publicacion (persona_id);

create table public.metrica (
  id text primary key,
  publicacion_id text not null references public.publicacion (id) on delete cascade,
  leida_en timestamptz not null,
  vistas int not null default 0,
  likes int not null default 0,
  comentarios int not null default 0,
  compartidos int not null default 0,
  guardados int null,
  retencion numeric null,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);
create index metrica_publicacion on public.metrica (publicacion_id, leida_en);

create table public.evento_clip (
  id text primary key,
  cliente_id text not null references public.cliente (id) on delete cascade,
  persona_id uuid not null references public.persona (id) on delete cascade,
  clip_id text not null,
  tipo text not null check (tipo in ('editado', 'subido')),
  ocurrido_en timestamptz not null default now(),
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);
create index evento_clip_cliente on public.evento_clip (cliente_id, ocurrido_en);

create table public.bruto_enlace (
  id text primary key default public.nuevo_ulid(),
  cliente_id text not null references public.cliente (id) on delete cascade,
  persona_id uuid not null references public.persona (id) on delete cascade,
  url text not null,
  titulo text null,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);

create table public.encargo (
  id text primary key default public.nuevo_ulid(),
  cliente_id text not null references public.cliente (id) on delete cascade,
  pedido_por uuid not null references public.persona (id) on delete cascade,
  ejecuta uuid not null references public.persona (id) on delete cascade,
  tipo text not null check (tipo in ('publicar', 'crear_versiones')),
  datos jsonb not null default '{}'::jsonb,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'en_curso', 'hecho', 'fallido')),
  resultado jsonb null,
  actualizado_en timestamptz not null default now(),
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);
create index encargo_ejecuta on public.encargo (ejecuta, estado);

create table public.solicitud_acceso (
  id text primary key default public.nuevo_ulid(),
  email text not null,
  nombre text not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);

create table public.actividad (
  id text primary key default public.nuevo_ulid(),
  cliente_id text null references public.cliente (id) on delete set null,
  persona_id uuid null references public.persona (id) on delete set null,
  rol text null,
  quien text not null,
  clave_nombre text null,
  tipo text not null,
  donde text not null,
  resultado text not null,
  detalle jsonb null,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);
create index actividad_cliente on public.actividad (cliente_id, creado_en);

create table public.error_app (
  id text primary key default public.nuevo_ulid(),
  cliente_id text null references public.cliente (id) on delete set null,
  persona_id uuid null references public.persona (id) on delete set null,
  sitio text not null,
  texto text not null,
  codigo text null,
  arreglado_en timestamptz null,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);
create index error_app_cliente on public.error_app (cliente_id, creado_en);

create table public.conexion_zernio (
  id text primary key default public.nuevo_ulid(),
  persona_id uuid not null unique references public.persona (id) on delete cascade,
  secreto_id uuid not null,
  actualizado_en timestamptz not null default now(),
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);

-- Funciones de rol. security definer: leen persona y membresia sin pasar por la RLS.
create or replace function public.es_superadmin() returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce(
    (select p.es_superadmin from public.persona p
      where p.id = auth.uid() and p.estado = 'activa' and p.eliminado_en is null),
    false);
$$;

create or replace function public.rol_en(cliente text) returns text
language sql stable security definer
set search_path = public
as $$
  select case
    when public.es_superadmin() then 'superadmin'
    else (
      select m.rol from public.membresia m
        join public.persona p on p.id = m.persona_id
       where m.persona_id = auth.uid()
         and m.cliente_id = rol_en.cliente
         and m.eliminado_en is null
         and p.estado = 'activa'
         and p.eliminado_en is null)
  end;
$$;

-- Al registrarse en Auth nace su persona, pendiente de aprobar.
create or replace function public.persona_desde_auth() returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.persona (id, email, nombre)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'nombre', ''), split_part(coalesce(new.email, ''), '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger persona_desde_auth
  after insert on auth.users
  for each row execute function public.persona_desde_auth();

-- actualizado_en al día en cada cambio.
create or replace function public.tocar_actualizado_en() returns trigger
language plpgsql
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

create trigger encargo_actualizado_en before update on public.encargo
  for each row execute function public.tocar_actualizado_en();
create trigger conexion_zernio_actualizado_en before update on public.conexion_zernio
  for each row execute function public.tocar_actualizado_en();
