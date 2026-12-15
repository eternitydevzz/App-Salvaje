-- F5a (agente 66): métricas cada hora desde el central y KPIs de Inicio por rol.
-- · kpis(cliente, desde, hasta): los 8 KPIs de Inicio. security invoker: la RLS de cada tabla pone el alcance del rol.
-- · metricas_por(cliente, desde, hasta, por): el desglose de los filtros (red, clipper, cuenta, publicación).
-- · lanzar_metricas_hora(): la llama pg_cron cada hora; pide (pg_net) a la Edge Function metricas-hora que lea Zernio.
--   La dirección y la clave de la función van en Vault (fijar_destino_metricas): sin ellas, no hace nada.
-- «Ganado» en una ventana = última lectura antes de `hasta` − última lectura antes de `desde` (0 si no hay), nunca < 0.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Lo ganado por cada publicación en la ventana (vistas, likes, comentarios, compartidos). Sin permisos propios:
-- security invoker, así que cada llamada ve solo las publicaciones y métricas que su RLS le deja.
create or replace function public.ganado_en(cliente text, desde timestamptz, hasta timestamptz)
returns table (publicacion_id text, cliente_id text, persona_id uuid, cuenta_social_id text, tipo text,
               publicada_en timestamptz, vistas bigint, likes bigint, comentarios bigint, compartidos bigint)
language sql stable security invoker
set search_path = public
as $$
  select p.id, p.cliente_id, p.persona_id, p.cuenta_social_id, p.tipo, p.publicada_en,
         greatest(coalesce(d.vistas, 0) - coalesce(a.vistas, 0), 0)::bigint,
         greatest(coalesce(d.likes, 0) - coalesce(a.likes, 0), 0)::bigint,
         greatest(coalesce(d.comentarios, 0) - coalesce(a.comentarios, 0), 0)::bigint,
         greatest(coalesce(d.compartidos, 0) - coalesce(a.compartidos, 0), 0)::bigint
    from public.publicacion p
    left join lateral (
      select m.vistas, m.likes, m.comentarios, m.compartidos from public.metrica m
       where m.publicacion_id = p.id and m.eliminado_en is null and m.leida_en < ganado_en.desde
       order by m.leida_en desc limit 1) a on true
    left join lateral (
      select m.vistas, m.likes, m.comentarios, m.compartidos from public.metrica m
       where m.publicacion_id = p.id and m.eliminado_en is null and m.leida_en < ganado_en.hasta
       order by m.leida_en desc limit 1) d on true
   where p.eliminado_en is null
     and (ganado_en.cliente is null or p.cliente_id = ganado_en.cliente);
$$;
revoke execute on function public.ganado_en(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.ganado_en(text, timestamptz, timestamptz) to authenticated, service_role;

create or replace function public.kpis(cliente text, desde timestamptz, hasta timestamptz)
returns table (subidos int, editados int, pegando int, vistas bigint, likes bigint, comentarios bigint,
               compartidos bigint, cuentas_activas int)
language sql stable security invoker
set search_path = public
as $$
  with g as (select * from public.ganado_en(kpis.cliente, kpis.desde, kpis.hasta)),
  ev as (
    select e.tipo from public.evento_clip e
     where e.eliminado_en is null and (kpis.cliente is null or e.cliente_id = kpis.cliente)
       and e.ocurrido_en >= kpis.desde and e.ocurrido_en < kpis.hasta),
  umbral as (select coalesce((select a.umbral_pegando from public.ajuste_global a where a.id = 'global'), 10000) as u)
  select
    (select count(*) from ev where ev.tipo = 'subido')::int,
    (select count(*) from ev where ev.tipo = 'editado')::int,
    (select count(*) from g, umbral where g.vistas > 0 and g.vistas >= umbral.u)::int,
    (select coalesce(sum(g.vistas), 0) from g)::bigint,
    (select coalesce(sum(g.likes), 0) from g)::bigint,
    (select coalesce(sum(g.comentarios), 0) from g)::bigint,
    (select coalesce(sum(g.compartidos), 0) from g)::bigint,
    (select count(*) from public.cuenta_social c
      where c.eliminado_en is null and (kpis.cliente is null or c.cliente_id = kpis.cliente))::int;
$$;
revoke execute on function public.kpis(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.kpis(text, timestamptz, timestamptz) to authenticated, service_role;

-- Desglose para los filtros de Inicio y Contenido publicado. security definer para poder dar el nombre del clipper y de
-- la cuenta a quien no lee `persona` (el usuario), pero solo de las publicaciones que su rol ve (el mismo filtro que la
-- RLS de `publicacion`). Entran las publicaciones publicadas en la ventana o que ganaron algo en ella.
create or replace function public.metricas_por(cliente text, desde timestamptz, hasta timestamptz, por text)
returns table (clave text, nombre text, red text, tipo text, publicada_en timestamptz, publicados int,
               vistas bigint, likes bigint, comentarios bigint, compartidos bigint)
language plpgsql stable security definer
set search_path = public
as $$
begin
  if por is null or por not in ('red', 'clipper', 'cuenta', 'publicacion') then
    raise exception 'Desglose desconocido: %', por using errcode = '22023';
  end if;
  return query
  with g as (
    select x.*, c.red as c_red, c.usuario as c_usuario, pe.nombre as p_nombre
      from public.ganado_en(metricas_por.cliente, metricas_por.desde, metricas_por.hasta) x
      join public.cuenta_social c on c.id = x.cuenta_social_id
      join public.persona pe on pe.id = x.persona_id
     where (public.ve_todo_el_cliente(x.cliente_id)
            or (public.rol_en(x.cliente_id) = 'clipper' and x.persona_id = auth.uid()))
       and (x.vistas > 0 or x.likes > 0 or x.comentarios > 0 or x.compartidos > 0
            or (x.publicada_en >= metricas_por.desde and x.publicada_en < metricas_por.hasta))),
  k as (
    select case por when 'red' then g.c_red when 'clipper' then g.persona_id::text
                    when 'cuenta' then g.cuenta_social_id else g.publicacion_id end as k_clave,
           case por when 'red' then g.c_red when 'clipper' then g.p_nombre else g.c_usuario end as k_nombre,
           g.*
      from g)
  select k.k_clave, min(k.k_nombre),
         case when por in ('cuenta', 'publicacion') then min(k.c_red) end,
         case when por = 'publicacion' then min(k.tipo) end,
         case when por = 'publicacion' then min(k.publicada_en) end,
         count(*)::int,
         sum(k.vistas)::bigint, sum(k.likes)::bigint, sum(k.comentarios)::bigint, sum(k.compartidos)::bigint
    from k
   group by k.k_clave
   order by sum(k.vistas) desc, k.k_clave;
end;
$$;
revoke execute on function public.metricas_por(text, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.metricas_por(text, timestamptz, timestamptz, text) to authenticated, service_role;

-- Dónde está la función metricas-hora y con qué clave llamarla (Vault). Solo service_role: se fija al desplegar.
create or replace function public.fijar_destino_metricas(url text, clave text) returns void
language plpgsql security definer
set search_path = public
as $$
declare
  s uuid;
begin
  if url is null or url !~ '^https?://' or clave is null or length(trim(clave)) = 0 then
    raise exception 'Hace falta una dirección http(s) y una clave' using errcode = '22023';
  end if;
  select v.id into s from vault.secrets v where v.name = 'metricas_hora_url';
  if s is null then perform vault.create_secret(url, 'metricas_hora_url', 'Dirección de la función metricas-hora');
  else perform vault.update_secret(s, url); end if;
  s := null;
  select v.id into s from vault.secrets v where v.name = 'metricas_hora_clave';
  if s is null then perform vault.create_secret(clave, 'metricas_hora_clave', 'Clave con la que pg_cron llama a metricas-hora');
  else perform vault.update_secret(s, clave); end if;
end;
$$;
revoke execute on function public.fijar_destino_metricas(text, text) from public, anon, authenticated;
grant execute on function public.fijar_destino_metricas(text, text) to service_role;

-- Lo que ejecuta pg_cron: una petición (asíncrona, pg_net) a la función. Sin destino en Vault, no hace nada (null).
create or replace function public.lanzar_metricas_hora() returns bigint
language plpgsql security definer
set search_path = public
as $$
declare
  destino text;
  clave text;
begin
  select d.decrypted_secret into destino from vault.decrypted_secrets d where d.name = 'metricas_hora_url';
  select d.decrypted_secret into clave from vault.decrypted_secrets d where d.name = 'metricas_hora_clave';
  if destino is null or clave is null then
    raise notice 'metricas-hora: falta el destino en Vault (fijar_destino_metricas); no se lanza';
    return null;
  end if;
  return net.http_post(
    url := destino,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || clave),
    timeout_milliseconds := 120000);
end;
$$;
revoke execute on function public.lanzar_metricas_hora() from public, anon, authenticated;
grant execute on function public.lanzar_metricas_hora() to service_role;

-- Cada hora, en punto. cron.schedule con el mismo nombre actualiza el trabajo (no lo duplica).
select cron.schedule('metricas-hora', '0 * * * *', 'select public.lanzar_metricas_hora()');
