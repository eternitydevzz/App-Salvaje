-- Central de Maestria Clips v2 · invitar, aprobar, Vault y encargos (F1, tarea A4).
-- Fuente de verdad: central/pruebas/funciones.test.ts.

-- La invitación a un email sin cuenta, o la solicitud aprobada antes de registrarse, guarda
-- cliente y rol en solicitud_acceso; al registrarse, el disparador la convierte en membresía.
alter table public.solicitud_acceso
  add column cliente_id text null references public.cliente (id) on delete cascade,
  add column rol text null check (rol in ('admin', 'director', 'admin_clippers', 'clipper', 'usuario')),
  add column responsable_id uuid null references public.persona (id) on delete set null;
create index solicitud_acceso_email on public.solicitud_acceso (lower(email), estado);

-- anon (y cualquiera) solo pide acceso: pendiente, sin cliente ni rol.
grant insert (id, email, nombre) on public.solicitud_acceso to anon, authenticated;
create policy solicitud_acceso_pedir on public.solicitud_acceso for insert to anon, authenticated
with check (estado = 'pendiente' and cliente_id is null and rol is null and responsable_id is null);

-- ¿Puede quien llama dar ese rol en ese cliente? (plan §5)
create or replace function public.puede_dar_rol(cliente text, rol text) returns boolean
language sql stable security definer
set search_path = public
as $$
  select case public.rol_en(cliente)
    when 'superadmin' then true
    when 'admin' then rol in ('director', 'admin_clippers', 'clipper', 'usuario')
    when 'director' then rol = 'clipper'
    when 'admin_clippers' then rol = 'clipper'
    else false
  end;
$$;

create or replace function public.comprobar_rol_dado(cliente text, rol text) returns void
language plpgsql stable security definer
set search_path = public
as $$
begin
  if rol is null or rol not in ('admin', 'director', 'admin_clippers', 'clipper', 'usuario') then
    raise exception 'Rol no válido: %', rol using errcode = '22023';
  end if;
  if not public.puede_dar_rol(cliente, rol) then
    raise exception 'No puedes dar el rol % en este cliente', rol using errcode = '42501';
  end if;
end;
$$;

-- Crea o reactiva la membresía y deja la persona activa.
create or replace function public.dar_membresia(persona uuid, cliente text, rol text, responsable uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.membresia (persona_id, cliente_id, rol, responsable_id)
  values (dar_membresia.persona, dar_membresia.cliente, dar_membresia.rol, dar_membresia.responsable)
  on conflict (persona_id, cliente_id) do update
    set rol = excluded.rol,
        responsable_id = coalesce(excluded.responsable_id, public.membresia.responsable_id),
        eliminado_en = null;
  update public.persona p set estado = 'activa'
   where p.id = dar_membresia.persona and p.estado = 'pendiente';
end;
$$;

-- Responsable del clipper: quien lo invita, si es su admin de clippers.
create or replace function public.responsable_para(cliente text, rol text) returns uuid
language sql stable security definer
set search_path = public
as $$
  select case when rol = 'clipper' and public.rol_en(cliente) = 'admin_clippers' then auth.uid() end;
$$;

create or replace function public.invitar(email text, cliente text, rol text) returns void
language plpgsql security definer
set search_path = public
as $$
declare
  persona_existente uuid;
  responsable uuid := public.responsable_para(cliente, rol);
begin
  perform public.comprobar_rol_dado(cliente, rol);
  select p.id into persona_existente from public.persona p where lower(p.email) = lower(invitar.email);
  if persona_existente is not null then
    perform public.dar_membresia(persona_existente, cliente, rol, responsable);
  else
    insert into public.solicitud_acceso (email, nombre, estado, cliente_id, rol, responsable_id)
    values (lower(invitar.email), split_part(invitar.email, '@', 1), 'aprobada', cliente, rol, responsable);
  end if;
end;
$$;

create or replace function public.aprobar_solicitud(solicitud text, cliente text, rol text) returns void
language plpgsql security definer
set search_path = public
as $$
declare
  fila public.solicitud_acceso;
  persona_existente uuid;
  responsable uuid := public.responsable_para(cliente, rol);
begin
  perform public.comprobar_rol_dado(cliente, rol);
  select * into fila from public.solicitud_acceso s
   where s.id = solicitud and s.eliminado_en is null
   for update;
  if not found then
    raise exception 'Solicitud no encontrada' using errcode = 'P0002';
  end if;
  if fila.estado <> 'pendiente' then
    raise exception 'La solicitud ya está %', fila.estado using errcode = '22023';
  end if;
  update public.solicitud_acceso
     set estado = 'aprobada', cliente_id = cliente, rol = aprobar_solicitud.rol, responsable_id = responsable
   where id = solicitud;
  select p.id into persona_existente from public.persona p where lower(p.email) = lower(fila.email);
  if persona_existente is not null then
    perform public.dar_membresia(persona_existente, cliente, rol, responsable);
  end if;
end;
$$;

-- Al registrarse: además de la persona, las invitaciones y solicitudes aprobadas pasan a membresía.
create or replace function public.persona_desde_auth() returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  s record;
begin
  insert into public.persona (id, email, nombre)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'nombre', ''), split_part(coalesce(new.email, ''), '@', 1)))
  on conflict (id) do nothing;
  for s in
    select * from public.solicitud_acceso
     where lower(email) = lower(new.email) and estado = 'aprobada'
       and cliente_id is not null and rol is not null and eliminado_en is null
  loop
    perform public.dar_membresia(new.id, s.cliente_id, s.rol, s.responsable_id);
  end loop;
  return new;
end;
$$;

-- Clave de Zernio de la persona que llama, en Vault. Nunca se devuelve en claro a un authenticated.
create or replace function public.guardar_clave_zernio(clave text) returns void
language plpgsql security definer
set search_path = public
as $$
declare
  yo uuid := auth.uid();
  secreto uuid;
begin
  if yo is null then
    raise exception 'Hace falta sesión' using errcode = '42501';
  end if;
  if clave is null or length(trim(clave)) = 0 then
    raise exception 'La clave está vacía' using errcode = '22023';
  end if;
  select c.secreto_id into secreto from public.conexion_zernio c where c.persona_id = yo;
  if secreto is null then
    -- Puede quedar el secreto de una conexión borrada: se reutiliza por su nombre.
    select s.id into secreto from vault.secrets s where s.name = 'zernio:' || yo::text;
  end if;
  if secreto is null then
    secreto := vault.create_secret(clave, 'zernio:' || yo::text, 'Clave de Zernio de la persona ' || yo::text);
  else
    perform vault.update_secret(secreto, clave);
  end if;
  insert into public.conexion_zernio (persona_id, secreto_id) values (yo, secreto)
  on conflict (persona_id) do update set secreto_id = excluded.secreto_id, eliminado_en = null;
end;
$$;
revoke execute on function public.guardar_clave_zernio(text) from public, anon;
grant execute on function public.guardar_clave_zernio(text) to authenticated;

-- Lectura en claro: solo service_role (función de métricas de F5).
create or replace function public.leer_clave_zernio(persona uuid) returns text
language sql stable security definer
set search_path = public
as $$
  select d.decrypted_secret
    from public.conexion_zernio c
    join vault.decrypted_secrets d on d.id = c.secreto_id
   where c.persona_id = leer_clave_zernio.persona and c.eliminado_en is null;
$$;
revoke execute on function public.leer_clave_zernio(uuid) from public, anon, authenticated;
grant execute on function public.leer_clave_zernio(uuid) to service_role;

-- Encargos pendientes de quien llama: los marca en_curso y los devuelve (una sola vez).
create or replace function public.tomar_encargos() returns setof public.encargo
language sql security definer
set search_path = public
as $$
  update public.encargo e
     set estado = 'en_curso'
   where e.id in (
     select x.id from public.encargo x
      where x.ejecuta = auth.uid() and x.estado = 'pendiente' and x.eliminado_en is null
      order by x.creado_en
      for update skip locked)
  returning e.*;
$$;
revoke execute on function public.tomar_encargos() from public, anon;
grant execute on function public.tomar_encargos() to authenticated;

-- Ayudas internas: no se llaman desde fuera.
revoke execute on function public.dar_membresia(uuid, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.persona_desde_auth() from public, anon, authenticated;
revoke execute on function public.invitar(text, text, text) from public, anon;
revoke execute on function public.aprobar_solicitud(text, text, text) from public, anon;
grant execute on function public.invitar(text, text, text) to authenticated;
grant execute on function public.aprobar_solicitud(text, text, text) to authenticated;
