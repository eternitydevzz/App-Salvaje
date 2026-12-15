-- Central de Maestria Clips v2 · integración de la oleada 2 (B2): qué publicaciones cuentan para el pago.
-- Decisión del dueño (15-dic): solo `feed` y, si ajuste_global.trials_cuentan_pago, `trial`. Fijados, carruseles y
-- cualquier otro tipo no cuentan (ni en vistas ni en publicaciones). Redefine calcular_pagos de 20261216006700_pagos.sql;
-- lo demás (vistas ganadas, meses cerrados intocables, alcance por rol) no cambia.
-- Fuente de verdad: central/pruebas/pagos.test.ts.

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
       -- Solo feed, y trial si el ajuste lo dice. Fijados y carruseles, nunca.
       and (p.tipo = 'feed' or (p.tipo = 'trial' and coalesce(aj.trials_cuentan_pago, false)))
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

revoke all on function public.calcular_pagos(date) from public, anon;
grant execute on function public.calcular_pagos(date) to authenticated, service_role;
