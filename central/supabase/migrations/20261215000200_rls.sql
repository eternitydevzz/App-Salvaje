-- Central de Maestria Clips v2 · RLS de los 6 roles (F1, tarea A3).
-- Fuente de verdad: central/pruebas/rls-roles.test.ts. Los permisos se deciden con rol_en(cliente),
-- que devuelve 'superadmin' para el superadmin y null si no hay membresía activa.

alter table public.persona enable row level security;
alter table public.cliente enable row level security;
alter table public.membresia enable row level security;
alter table public.ajuste_global enable row level security;
alter table public.cuenta_social enable row level security;
alter table public.publicacion enable row level security;
alter table public.metrica enable row level security;
alter table public.evento_clip enable row level security;
alter table public.bruto_enlace enable row level security;
alter table public.encargo enable row level security;
alter table public.solicitud_acceso enable row level security;
alter table public.actividad enable row level security;
alter table public.error_app enable row level security;
alter table public.conexion_zernio enable row level security;

-- anon no toca ninguna tabla (solo inserta solicitud_acceso, en A4).
revoke all on all tables in schema public from anon;

-- ¿Ve la persona que llama todo lo del cliente? (todos los roles menos el clipper).
create or replace function public.ve_todo_el_cliente(cliente text) returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce(public.rol_en(cliente) in ('superadmin', 'admin', 'director', 'admin_clippers', 'usuario'), false);
$$;

-- persona ---------------------------------------------------------------------------------------
-- Se ve a sí misma; el superadmin ve a todas; admin, director y admin_clippers ven a las personas
-- de sus clientes. Cada uno solo cambia su nombre y su carpeta de Drive.
create policy persona_leer on public.persona for select to authenticated
using (
  id = auth.uid()
  or public.es_superadmin()
  or exists (
    select 1 from public.membresia m
     where m.persona_id = persona.id
       and m.eliminado_en is null
       and public.rol_en(m.cliente_id) in ('admin', 'director', 'admin_clippers'))
);
create policy persona_editar_propia on public.persona for update to authenticated
using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete on public.persona from authenticated;
grant update (nombre, carpeta_drive) on public.persona to authenticated;

-- cliente ---------------------------------------------------------------------------------------
create policy cliente_leer on public.cliente for select to authenticated
using (public.rol_en(id) is not null);
create policy cliente_crear on public.cliente for insert to authenticated
with check (public.es_superadmin());
create policy cliente_editar on public.cliente for update to authenticated
using (public.rol_en(id) in ('superadmin', 'admin'))
with check (public.rol_en(id) in ('superadmin', 'admin'));
revoke delete on public.cliente from authenticated;

-- membresia: leer la propia o las de un cliente que se gestiona; escribir solo por funciones (A4).
create policy membresia_leer on public.membresia for select to authenticated
using (
  persona_id = auth.uid()
  or public.rol_en(cliente_id) in ('superadmin', 'admin', 'director', 'admin_clippers')
);
revoke insert, update, delete on public.membresia from authenticated;

-- ajuste_global ---------------------------------------------------------------------------------
create policy ajuste_global_leer on public.ajuste_global for select to authenticated using (true);
create policy ajuste_global_editar on public.ajuste_global for update to authenticated
using (public.es_superadmin()) with check (public.es_superadmin());
revoke insert, delete on public.ajuste_global from authenticated;

-- cuenta_social ---------------------------------------------------------------------------------
create policy cuenta_social_leer on public.cuenta_social for select to authenticated
using (
  public.ve_todo_el_cliente(cliente_id)
  or (public.rol_en(cliente_id) = 'clipper' and (clipper_id = auth.uid() or compartida))
);
create policy cuenta_social_crear on public.cuenta_social for insert to authenticated
with check (
  public.rol_en(cliente_id) in ('superadmin', 'admin', 'director', 'admin_clippers')
  or (public.rol_en(cliente_id) = 'clipper' and clipper_id = auth.uid())
);
create policy cuenta_social_editar on public.cuenta_social for update to authenticated
using (
  public.rol_en(cliente_id) in ('superadmin', 'admin', 'director', 'admin_clippers')
  or (public.rol_en(cliente_id) = 'clipper' and clipper_id = auth.uid())
)
with check (
  public.rol_en(cliente_id) in ('superadmin', 'admin', 'director', 'admin_clippers')
  or (public.rol_en(cliente_id) = 'clipper' and clipper_id = auth.uid())
);
revoke delete on public.cuenta_social from authenticated;

-- publicacion y evento_clip ---------------------------------------------------------------------
-- Leer: todo el cliente salvo el clipper, que ve las suyas. Escribir: las propias y con un rol
-- que no sea usuario. El update hace falta para el upsert por id (reintentos de la bandeja).
create policy publicacion_leer on public.publicacion for select to authenticated
using (public.ve_todo_el_cliente(cliente_id) or (public.rol_en(cliente_id) = 'clipper' and persona_id = auth.uid()));
create policy publicacion_crear on public.publicacion for insert to authenticated
with check (persona_id = auth.uid() and public.rol_en(cliente_id) <> 'usuario');
create policy publicacion_editar on public.publicacion for update to authenticated
using (persona_id = auth.uid() and public.rol_en(cliente_id) <> 'usuario')
with check (persona_id = auth.uid() and public.rol_en(cliente_id) <> 'usuario');
revoke delete on public.publicacion from authenticated;

create policy evento_clip_leer on public.evento_clip for select to authenticated
using (public.ve_todo_el_cliente(cliente_id) or (public.rol_en(cliente_id) = 'clipper' and persona_id = auth.uid()));
create policy evento_clip_crear on public.evento_clip for insert to authenticated
with check (persona_id = auth.uid() and public.rol_en(cliente_id) <> 'usuario');
create policy evento_clip_editar on public.evento_clip for update to authenticated
using (persona_id = auth.uid() and public.rol_en(cliente_id) <> 'usuario')
with check (persona_id = auth.uid() and public.rol_en(cliente_id) <> 'usuario');
revoke delete on public.evento_clip from authenticated;

-- metrica: se lee como su publicación; la escribe el dueño de la publicación (y service_role).
create policy metrica_leer on public.metrica for select to authenticated
using (exists (select 1 from public.publicacion p where p.id = metrica.publicacion_id));
create policy metrica_crear on public.metrica for insert to authenticated
with check (exists (
  select 1 from public.publicacion p
   where p.id = metrica.publicacion_id and p.persona_id = auth.uid() and public.rol_en(p.cliente_id) <> 'usuario'));
create policy metrica_editar on public.metrica for update to authenticated
using (exists (
  select 1 from public.publicacion p
   where p.id = metrica.publicacion_id and p.persona_id = auth.uid() and public.rol_en(p.cliente_id) <> 'usuario'))
with check (exists (
  select 1 from public.publicacion p
   where p.id = metrica.publicacion_id and p.persona_id = auth.uid() and public.rol_en(p.cliente_id) <> 'usuario'));
revoke delete on public.metrica from authenticated;

-- bruto_enlace: lo ven los miembros del cliente; lo comparte quien no es usuario, a su nombre.
create policy bruto_enlace_leer on public.bruto_enlace for select to authenticated
using (public.rol_en(cliente_id) is not null);
create policy bruto_enlace_crear on public.bruto_enlace for insert to authenticated
with check (persona_id = auth.uid() and public.rol_en(cliente_id) <> 'usuario');
create policy bruto_enlace_editar on public.bruto_enlace for update to authenticated
using (persona_id = auth.uid()) with check (persona_id = auth.uid() and public.rol_en(cliente_id) <> 'usuario');
revoke delete on public.bruto_enlace from authenticated;

-- encargo ---------------------------------------------------------------------------------------
-- Leer: quien lo pide, quien lo ejecuta y el admin del cliente. Crear: superadmin, admin y director
-- para cualquiera; el clipper solo para sí mismo. Cambiar: solo quien lo ejecuta, y solo estado,
-- resultado y actualizado_en (permisos por columna).
create policy encargo_leer on public.encargo for select to authenticated
using (pedido_por = auth.uid() or ejecuta = auth.uid() or public.rol_en(cliente_id) in ('superadmin', 'admin'));
create policy encargo_crear on public.encargo for insert to authenticated
with check (
  pedido_por = auth.uid()
  and estado = 'pendiente'
  and (
    public.rol_en(cliente_id) in ('superadmin', 'admin', 'director')
    or (public.rol_en(cliente_id) = 'clipper' and ejecuta = auth.uid())
  )
);
create policy encargo_estado on public.encargo for update to authenticated
using (ejecuta = auth.uid()) with check (ejecuta = auth.uid());
revoke update, delete on public.encargo from authenticated;
grant update (estado, resultado, actualizado_en) on public.encargo to authenticated;

-- solicitud_acceso: la lee el superadmin y quien gestiona algún cliente; nadie la cambia a mano.
create policy solicitud_acceso_leer on public.solicitud_acceso for select to authenticated
using (
  public.es_superadmin()
  or exists (
    select 1 from public.membresia m
     where m.persona_id = auth.uid() and m.eliminado_en is null
       and m.rol in ('admin', 'director', 'admin_clippers'))
);
revoke insert, update, delete on public.solicitud_acceso from authenticated;

-- actividad y error_app -------------------------------------------------------------------------
-- Leer: superadmin todo; admin, sus clientes; y cada persona lo suyo (PostgREST hace el upsert con
-- RETURNING y Postgres exige entonces que la fila nueva se pueda leer). Insertar: cualquiera
-- autenticado, a su nombre. La bandeja sube con upsert ignoreDuplicates (on conflict do nothing).
create policy actividad_leer on public.actividad for select to authenticated
using (
  persona_id = auth.uid()
  or public.es_superadmin()
  or (cliente_id is not null and public.rol_en(cliente_id) = 'admin')
);
create policy actividad_crear on public.actividad for insert to authenticated
with check (persona_id = auth.uid());
revoke update, delete on public.actividad from authenticated;

create policy error_app_leer on public.error_app for select to authenticated
using (
  persona_id = auth.uid()
  or public.es_superadmin()
  or (cliente_id is not null and public.rol_en(cliente_id) = 'admin')
);
create policy error_app_crear on public.error_app for insert to authenticated
with check (persona_id = auth.uid());
create policy error_app_arreglar on public.error_app for update to authenticated
using (public.es_superadmin() or (cliente_id is not null and public.rol_en(cliente_id) = 'admin'))
with check (public.es_superadmin() or (cliente_id is not null and public.rol_en(cliente_id) = 'admin'));
revoke update, delete on public.error_app from authenticated;
grant update (arreglado_en) on public.error_app to authenticated;

-- conexion_zernio: nadie autenticado (solo service_role y guardar_clave_zernio en A4).
revoke all on public.conexion_zernio from authenticated;
