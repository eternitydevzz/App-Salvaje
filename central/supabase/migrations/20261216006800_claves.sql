-- F6 · claves de Claude (CLI y MCP remoto) · agente 68 de la oleada 2.
-- La clave (mc_live_…) se enseña una sola vez: en la base solo su hash SHA-256 y sus 4 últimos caracteres (para
-- enseñarla como mc_live_••••XXXX). Solo el superadmin crea, ve y revoca claves (V2-FR-050). La función `mcp`
-- (Edge Function) la comprueba con usar_clave_mcp, que solo puede llamar service_role (V2-FR-051).

create table public.clave_mcp (
  id text primary key default public.nuevo_ulid(),
  persona_id uuid not null references public.persona (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 80),
  hash text not null unique,
  final text not null,
  permisos text[] not null check (
    cardinality(permisos) > 0
    and permisos <@ array['leer_metricas', 'leer_clippers', 'crear_versiones', 'publicar', 'gestionar_cuentas', 'ver_logs']::text[]
  ),
  caduca_en timestamptz null,
  revocada_en timestamptz null,
  ultimo_uso timestamptz null,
  creada_por uuid null references public.persona (id) on delete set null,
  -- Límite de peticiones (60 por minuto): ventana fija de un minuto.
  ventana_inicio timestamptz null,
  ventana_usos int not null default 0,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null
);
create index clave_mcp_persona on public.clave_mcp (persona_id);

alter table public.clave_mcp enable row level security;
create policy clave_mcp_leer on public.clave_mcp for select to authenticated using (public.es_superadmin());
revoke all on public.clave_mcp from anon, authenticated;
-- El hash y la ventana nunca salen por la API: se lee columna a columna.
grant select (id, persona_id, nombre, final, permisos, caduca_en, revocada_en, ultimo_uso, creada_por, creado_en, eliminado_en)
  on public.clave_mcp to authenticated;

create or replace function public.crear_clave_mcp(persona uuid, nombre text, permisos text[], dias int default null)
returns text
language plpgsql volatile security definer
set search_path = public, extensions
as $$
declare
  alfabeto constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  azar bytea := extensions.gen_random_bytes(40);
  cuerpo text := '';
  clave text;
  validos constant text[] := array['leer_metricas', 'leer_clippers', 'crear_versiones', 'publicar', 'gestionar_cuentas', 'ver_logs'];
  i int;
begin
  if not public.es_superadmin() then
    raise exception 'Solo el superadmin crea claves' using errcode = '42501';
  end if;
  if nombre is null or length(trim(nombre)) = 0 or length(trim(nombre)) > 80 then
    raise exception 'Ponle un nombre a la clave (hasta 80 caracteres)' using errcode = '22023';
  end if;
  if permisos is null or cardinality(permisos) = 0 or not (permisos <@ validos) then
    raise exception 'Permisos no válidos' using errcode = '22023';
  end if;
  if dias is not null and (dias < 1 or dias > 3650) then
    raise exception 'La caducidad va de 1 a 3650 días' using errcode = '22023';
  end if;
  if not exists (select 1 from public.persona p where p.id = crear_clave_mcp.persona and p.eliminado_en is null) then
    raise exception 'No existe esa persona' using errcode = 'P0002';
  end if;
  -- 40 bytes al azar → 40 caracteres de [A-Za-z0-9] (el sesgo del módulo 62 es despreciable aquí).
  for i in 0..39 loop
    cuerpo := cuerpo || substr(alfabeto, (get_byte(azar, i) % 62) + 1, 1);
  end loop;
  clave := 'mc_live_' || cuerpo;
  insert into public.clave_mcp (persona_id, nombre, hash, final, permisos, caduca_en, creada_por)
  values (
    crear_clave_mcp.persona,
    trim(crear_clave_mcp.nombre),
    encode(extensions.digest(clave, 'sha256'), 'hex'),
    right(clave, 4),
    (select array_agg(distinct x order by x) from unnest(crear_clave_mcp.permisos) x),
    case when dias is null then null else now() + make_interval(days => dias) end,
    auth.uid()
  );
  return clave;
end;
$$;

create or replace function public.revocar_clave_mcp(id text) returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.es_superadmin() then
    raise exception 'Solo el superadmin revoca claves' using errcode = '42501';
  end if;
  update public.clave_mcp c set revocada_en = coalesce(c.revocada_en, now())
   where c.id = revocar_clave_mcp.id and c.eliminado_en is null;
  if not found then
    raise exception 'No existe esa clave' using errcode = 'P0002';
  end if;
end;
$$;

-- La usa la función mcp (service_role) en cada petición. Desconocida → null. Revocada o caducada → su estado, sin
-- contar el uso. Activa → anota el último uso y cuenta la petición en la ventana del minuto (usos_minuto).
create or replace function public.usar_clave_mcp(clave text) returns jsonb
language plpgsql volatile security definer
set search_path = public, extensions
as $$
declare
  c public.clave_mcp;
begin
  select * into c from public.clave_mcp k
   where k.hash = encode(extensions.digest(coalesce(usar_clave_mcp.clave, ''), 'sha256'), 'hex') and k.eliminado_en is null;
  if not found then
    return null;
  end if;
  if c.revocada_en is not null or (c.caduca_en is not null and c.caduca_en <= now()) then
    return jsonb_build_object('id', c.id, 'persona_id', c.persona_id, 'nombre', c.nombre, 'permisos', to_jsonb(c.permisos),
      'estado', case when c.revocada_en is not null then 'revocada' else 'caducada' end, 'usos_minuto', 0);
  end if;
  update public.clave_mcp k
     set ultimo_uso = now(),
         ventana_inicio = case when k.ventana_inicio is null or k.ventana_inicio <= now() - interval '1 minute' then now() else k.ventana_inicio end,
         ventana_usos = case when k.ventana_inicio is null or k.ventana_inicio <= now() - interval '1 minute' then 1 else k.ventana_usos + 1 end
   where k.id = c.id
  returning * into c;
  return jsonb_build_object('id', c.id, 'persona_id', c.persona_id, 'nombre', c.nombre, 'permisos', to_jsonb(c.permisos),
    'estado', 'activa', 'usos_minuto', c.ventana_usos);
end;
$$;

revoke execute on function public.crear_clave_mcp(uuid, text, text[], int) from public, anon;
grant execute on function public.crear_clave_mcp(uuid, text, text[], int) to authenticated;
revoke execute on function public.revocar_clave_mcp(text) from public, anon;
grant execute on function public.revocar_clave_mcp(text) to authenticated;
revoke execute on function public.usar_clave_mcp(text) from public, anon, authenticated;
grant execute on function public.usar_clave_mcp(text) to service_role;
