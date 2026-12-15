-- Central de Maestria Clips v2 · F5b (agente 67): metas diarias, pagos por clipper y mes, Ajustes globales.
-- Fuente de verdad: central/pruebas/pagos.test.ts.
--
-- Pago de un mes = vistas GANADAS en el mes por las publicaciones del clipper en ese cliente
--   (por publicación: última lectura del mes − última lectura anterior al mes, nunca negativa)
--   × tarifa por 1.000 vistas. Feed (y fijados y carruseles) siempre; Trial Reels si ajuste_global.trials_cuentan_pago.
-- Un mes abierto usa la tarifa vigente; cerrar_mes la fija y desde entonces ese mes no cambia nunca (Review Focus 4).
-- Los meses van en UTC: mes = primer día del mes.

-- Ajustes globales: valores válidos (la RLS de la oleada 1 ya deja editar solo al superadmin).
alter table public.ajuste_global
  add constraint ajuste_global_tarifa_ok check (tarifa_por_mil >= 0),
  add constraint ajuste_global_umbral_ok check (umbral_pegando >= 0),
  add constraint ajuste_global_metas_ok check (meta_clips_dia >= 0 and meta_trials_dia >= 0),
  add constraint ajuste_global_ubicacion_ok check (ubicacion_modo in ('por_cuenta', 'global'));

create table public.pago_mes (
  id text primary key default public.nuevo_ulid(),
  cliente_id text not null references public.cliente (id) on delete cascade,
  clipper_id uuid not null references public.persona (id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),
  vistas bigint not null default 0,
  publicaciones int not null default 0,
  tarifa_por_mil numeric not null,
  importe numeric not null default 0,
  estado text not null default 'abierto' check (estado in ('abierto', 'cerrado', 'pagado')),
  cerrado_en timestamptz null,
  pagado_en timestamptz null,
  creado_en timestamptz not null default now(),
  eliminado_en timestamptz null,
  unique (cliente_id, clipper_id, mes)
);
create index pago_mes_mes on public.pago_mes (mes, cliente_id);

alter table public.pago_mes enable row level security;
revoke all on public.pago_mes from anon;
revoke insert, update, delete on public.pago_mes from authenticated;
-- Lo ven superadmin, admin, director y admin_clippers del cliente; el clipper, solo lo suyo; el usuario, nada.
create policy pago_mes_leer on public.pago_mes for select to authenticated
using (
  public.rol_en(cliente_id) in ('superadmin', 'admin', 'director', 'admin_clippers')
  or (public.rol_en(cliente_id) = 'clipper' and clipper_id = auth.uid())
);

-- Primer día del mes (valida la entrada).
create or replace function public.primer_dia(mes date) returns date
language sql immutable
as $$ select date_trunc('month', mes)::date $$;

-- ¿Llama el servidor (JWT de service_role) y no una persona? Por el JWT, no por current_user: dentro de una función
-- security definer current_user es siempre el dueño.
create or replace function public.llama_servicio() returns boolean
language sql stable
as $$ select coalesce(auth.role() = 'service_role', false) $$;

-- Recalcula los pagos abiertos de un mes en los clientes que ve quien llama (o en todos, con service_role).
-- Un (cliente, mes) con alguna fila cerrada o pagada no se toca. Es determinista: cualquiera que lea pagos puede
-- recalcular sin poder falsear nada (solo escribe lo que dicen las lecturas guardadas).
create or replace function public.calcular_pagos(mes date) returns void
language plpgsql volatile security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  m date := public.primer_dia(mes);
  inicio timestamptz := (public.primer_dia(mes)::timestamp at time zone 'UTC');
  fin timestamptz := ((public.primer_dia(mes) + interval '1 month')::timestamp at time zone 'UTC');
  aj public.ajuste_global;
  servicio boolean := public.llama_servicio();
  yo uuid := auth.uid();
begin
  if mes is null then
    raise exception 'Falta el mes' using errcode = '22023';
  end if;
  if not servicio and yo is null then
    raise exception 'Sin sesión' using errcode = '42501';
  end if;
  select * into aj from public.ajuste_global where id = 'global';

  with alcance as (
    select c.id as cliente_id, public.rol_en(c.id) as rol
      from public.cliente c
     where c.eliminado_en is null
       and (servicio or public.rol_en(c.id) in ('superadmin', 'admin', 'director', 'admin_clippers', 'clipper'))
       and not exists (select 1 from public.pago_mes x
                        where x.cliente_id = c.id and x.mes = m and x.estado <> 'abierto')
  ),
  pubs as (
    select p.id, p.cliente_id, p.persona_id
      from public.publicacion p
      join alcance a on a.cliente_id = p.cliente_id
     where p.eliminado_en is null
       and (p.tipo <> 'trial' or aj.trials_cuentan_pago)
       and (servicio or a.rol <> 'clipper' or p.persona_id = yo)
       and (p.publicada_en is null or p.publicada_en < fin)
  ),
  ganadas as (
    select pb.cliente_id, pb.persona_id, pb.id,
           greatest(0,
             coalesce((select mt.vistas from public.metrica mt
                        where mt.publicacion_id = pb.id and mt.eliminado_en is null
                          and mt.leida_en >= inicio and mt.leida_en < fin
                        order by mt.leida_en desc limit 1), null)
             - coalesce((select mt.vistas from public.metrica mt
                          where mt.publicacion_id = pb.id and mt.eliminado_en is null
                            and mt.leida_en < inicio
                          order by mt.leida_en desc limit 1), 0)) as vistas,
           exists (select 1 from public.publicacion q where q.id = pb.id
                    and q.publicada_en >= inicio and q.publicada_en < fin) as del_mes
      from pubs pb
  ),
  totales as (
    select cliente_id, persona_id,
           coalesce(sum(vistas), 0)::bigint as vistas,
           count(*) filter (where del_mes)::int as publicaciones
      from ganadas
     group by cliente_id, persona_id
  )
  insert into public.pago_mes as pm (cliente_id, clipper_id, mes, vistas, publicaciones, tarifa_por_mil, importe, estado)
  select t.cliente_id, t.persona_id, m, t.vistas, t.publicaciones, aj.tarifa_por_mil,
         round(t.vistas * aj.tarifa_por_mil / 1000.0, 2), 'abierto'
    from totales t
  on conflict (cliente_id, clipper_id, mes) do update
     set vistas = excluded.vistas,
         publicaciones = excluded.publicaciones,
         tarifa_por_mil = excluded.tarifa_por_mil,
         importe = excluded.importe
   where pm.estado = 'abierto';
end;
$$;

-- Cierra un mes ya acabado en los clientes donde quien llama es superadmin o admin: recalcula y fija la tarifa.
create or replace function public.cerrar_mes(mes date) returns void
language plpgsql volatile security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  m date := public.primer_dia(mes);
begin
  if mes is null or m >= date_trunc('month', now() at time zone 'UTC')::date then
    raise exception 'Solo se cierra un mes que ya ha acabado' using errcode = '22023';
  end if;
  if not public.llama_servicio() and not exists (
    select 1 from public.cliente c where c.eliminado_en is null and public.rol_en(c.id) in ('superadmin', 'admin')
  ) then
    raise exception 'Solo superadmin o admin cierran un mes' using errcode = '42501';
  end if;
  perform public.calcular_pagos(m);
  update public.pago_mes pm
     set estado = 'cerrado', cerrado_en = now()
   where pm.mes = m and pm.estado = 'abierto'
     and (public.llama_servicio() or public.rol_en(pm.cliente_id) in ('superadmin', 'admin'));
end;
$$;

-- Marca como pagada una fila cerrada (la app no mueve dinero: lo anota una persona).
create or replace function public.marcar_pagado(pago text) returns void
language plpgsql volatile security definer
set search_path = public
as $$
declare
  f public.pago_mes;
begin
  select * into f from public.pago_mes where id = pago and eliminado_en is null;
  if not found then
    raise exception 'No existe ese pago' using errcode = 'P0002';
  end if;
  if not public.llama_servicio() and coalesce(public.rol_en(f.cliente_id), '') not in ('superadmin', 'admin') then
    raise exception 'Solo superadmin o admin marcan pagos' using errcode = '42501';
  end if;
  if f.estado <> 'cerrado' then
    raise exception 'Solo se marca pagado un mes cerrado' using errcode = '22023';
  end if;
  update public.pago_mes set estado = 'pagado', pagado_en = now() where id = f.id;
end;
$$;

-- Metas de hoy de una persona (globales, todos sus clientes). «Hoy» en la zona horaria que pide la app.
-- clips = clips distintos con un evento «editado» hoy; trials = Trial Reels publicados hoy.
create or replace function public.metas_hoy(persona uuid, zona text default 'UTC')
returns table (clips int, trials int, meta_clips int, meta_trials int)
language plpgsql stable security definer
set search_path = public
as $$
declare
  z text := coalesce(nullif(zona, ''), 'UTC');
  dia date;
begin
  if not exists (select 1 from pg_timezone_names where name = z) then
    z := 'UTC';
  end if;
  if not (
    public.llama_servicio()
    or persona = auth.uid()
    or public.es_superadmin()
    or exists (select 1 from public.membresia m
                where m.persona_id = metas_hoy.persona and m.eliminado_en is null
                  and public.rol_en(m.cliente_id) in ('admin', 'director', 'admin_clippers'))
  ) then
    raise exception 'No puedes ver las metas de esa persona' using errcode = '42501';
  end if;
  dia := (now() at time zone z)::date;
  return query
  select
    (select count(distinct e.clip_id)::int from public.evento_clip e
      where e.persona_id = metas_hoy.persona and e.tipo = 'editado' and e.eliminado_en is null
        and (e.ocurrido_en at time zone z)::date = dia),
    (select count(*)::int from public.publicacion p
      where p.persona_id = metas_hoy.persona and p.tipo = 'trial' and p.eliminado_en is null
        and (coalesce(p.publicada_en, p.creado_en) at time zone z)::date = dia),
    a.meta_clips_dia, a.meta_trials_dia
  from public.ajuste_global a where a.id = 'global';
end;
$$;

revoke all on function public.calcular_pagos(date) from public, anon;
revoke all on function public.cerrar_mes(date) from public, anon;
revoke all on function public.marcar_pagado(text) from public, anon;
revoke all on function public.metas_hoy(uuid, text) from public, anon;
grant execute on function public.calcular_pagos(date) to authenticated, service_role;
grant execute on function public.cerrar_mes(date) to authenticated, service_role;
grant execute on function public.marcar_pagado(text) to authenticated, service_role;
grant execute on function public.metas_hoy(uuid, text) to authenticated, service_role;
