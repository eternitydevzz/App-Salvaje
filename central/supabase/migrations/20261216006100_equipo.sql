-- Central de Maestria Clips v2 · F2 equipo y clientes (oleada 2, agente 61).
-- Fuente de verdad: central/pruebas/equipo.test.ts.

-- Nuevo cliente: solo el superadmin. Devuelve el id (ULID).
create or replace function public.crear_cliente(nombre text) returns text
language plpgsql security definer
set search_path = public
as $$
declare
  nuevo text;
begin
  if not public.es_superadmin() then
    raise exception 'Solo el superadmin crea clientes' using errcode = '42501';
  end if;
  if nombre is null or length(trim(nombre)) = 0 then
    raise exception 'Falta el nombre del cliente' using errcode = '22023';
  end if;
  insert into public.cliente (nombre) values (trim(crear_cliente.nombre)) returning id into nuevo;
  return nuevo;
end;
$$;
revoke execute on function public.crear_cliente(text) from public, anon;
grant execute on function public.crear_cliente(text) to authenticated;

-- Invitar (o aprobar) a quien ya tiene membresía cambia su rol: solo si quien llama también podría darle el rol que
-- tiene ahora. Así un director no baja a un admin a clipper con «invitar». Sin sesión (disparador de registro), sin
-- comprobación: la invitación ya se comprobó al crearla.
create or replace function public.dar_membresia(persona uuid, cliente text, rol text, responsable uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  actual text;
begin
  if auth.uid() is not null then
    select m.rol into actual from public.membresia m
     where m.persona_id = dar_membresia.persona and m.cliente_id = dar_membresia.cliente and m.eliminado_en is null;
    if actual is not null and actual <> dar_membresia.rol and not public.puede_dar_rol(dar_membresia.cliente, actual) then
      raise exception 'No puedes cambiar el rol de esta persona (%)', actual using errcode = '42501';
    end if;
  end if;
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
revoke execute on function public.dar_membresia(uuid, text, text, uuid) from public, anon, authenticated;

-- Quitar a alguien de un cliente (borrado suave de su membresía): quien podría darle su rol. Nunca a uno mismo.
create or replace function public.quitar_de_cliente(persona uuid, cliente text) returns void
language plpgsql security definer
set search_path = public
as $$
declare
  actual text;
begin
  if persona = auth.uid() then
    raise exception 'No puedes quitarte a ti mismo' using errcode = '22023';
  end if;
  select m.rol into actual from public.membresia m
   where m.persona_id = quitar_de_cliente.persona and m.cliente_id = quitar_de_cliente.cliente and m.eliminado_en is null;
  if actual is null then
    raise exception 'Esta persona no está en este cliente' using errcode = 'P0002';
  end if;
  if not public.puede_dar_rol(cliente, actual) then
    raise exception 'No puedes quitar a esta persona (%)', actual using errcode = '42501';
  end if;
  update public.membresia m set eliminado_en = now()
   where m.persona_id = quitar_de_cliente.persona and m.cliente_id = quitar_de_cliente.cliente and m.eliminado_en is null;
end;
$$;
revoke execute on function public.quitar_de_cliente(uuid, text) from public, anon;
grant execute on function public.quitar_de_cliente(uuid, text) to authenticated;

-- Rechazar una solicitud pendiente: quien puede aprobar a alguien (superadmin, o admin/director/admin_clippers en algún
-- cliente).
create or replace function public.rechazar_solicitud(solicitud text) returns void
language plpgsql security definer
set search_path = public
as $$
declare
  fila public.solicitud_acceso;
begin
  if not (public.es_superadmin() or exists (
    select 1 from public.membresia m join public.persona p on p.id = m.persona_id
     where m.persona_id = auth.uid() and m.eliminado_en is null and p.estado = 'activa'
       and m.rol in ('admin', 'director', 'admin_clippers'))) then
    raise exception 'No puedes rechazar solicitudes' using errcode = '42501';
  end if;
  select * into fila from public.solicitud_acceso s where s.id = solicitud and s.eliminado_en is null for update;
  if not found then
    raise exception 'Solicitud no encontrada' using errcode = 'P0002';
  end if;
  if fila.estado <> 'pendiente' then
    raise exception 'La solicitud ya está %', fila.estado using errcode = '22023';
  end if;
  update public.solicitud_acceso set estado = 'rechazada' where id = solicitud;
end;
$$;
revoke execute on function public.rechazar_solicitud(text) from public, anon;
grant execute on function public.rechazar_solicitud(text) to authenticated;
