-- Central de Maestria Clips v2 · pantalla Clippers (oleada 2, F3b, agente A3).
-- Fuente de verdad: central/pruebas/clippers.test.ts.
--
-- resumen_clippers(cliente, desde, hasta): una fila por clipper del cliente con
--   cuentas  = cuentas propias (cuenta_social.clipper_id) no borradas,
--   clips    = evento_clip 'editado' con ocurrido_en en [desde, hasta),
--   trials   = publicaciones 'trial' con publicada_en en [desde, hasta),
--   vistas   = suma de la última métrica (leida_en <= hasta) de cada publicación suya publicada en [desde, hasta),
--   en_prueba = membresia.en_prueba («En prueba» / «Con check»).
-- Quién ve qué (se decide aquí, por eso es security definer):
--   superadmin, admin y director: todos los clippers del cliente;
--   admin_clippers: los suyos (membresia.responsable_id = él);
--   clipper: solo su fila; usuario, sin membresía o sin sesión: nada.

create or replace function public.resumen_clippers(cliente text, desde timestamptz, hasta timestamptz)
returns table (persona_id uuid, nombre text, cuentas int, clips int, trials int, vistas bigint, en_prueba boolean)
language sql stable security definer
set search_path = public
as $$
  with yo as (select auth.uid() as id, public.rol_en(resumen_clippers.cliente) as rol),
  elegidos as (
    select m.persona_id, m.en_prueba
      from public.membresia m, yo
     where m.cliente_id = resumen_clippers.cliente
       and m.rol = 'clipper'
       and m.eliminado_en is null
       and (
         yo.rol in ('superadmin', 'admin', 'director')
         or (yo.rol = 'admin_clippers' and m.responsable_id = yo.id)
         or (yo.rol = 'clipper' and m.persona_id = yo.id)
       )
  )
  select
    e.persona_id,
    p.nombre,
    (select count(*)::int from public.cuenta_social c
      where c.cliente_id = resumen_clippers.cliente and c.clipper_id = e.persona_id and c.eliminado_en is null),
    (select count(*)::int from public.evento_clip ev
      where ev.cliente_id = resumen_clippers.cliente and ev.persona_id = e.persona_id and ev.eliminado_en is null
        and ev.tipo = 'editado' and ev.ocurrido_en >= resumen_clippers.desde and ev.ocurrido_en < resumen_clippers.hasta),
    (select count(*)::int from public.publicacion pu
      where pu.cliente_id = resumen_clippers.cliente and pu.persona_id = e.persona_id and pu.eliminado_en is null
        and pu.tipo = 'trial' and pu.publicada_en >= resumen_clippers.desde and pu.publicada_en < resumen_clippers.hasta),
    coalesce((
      select sum(ultima.vistas)::bigint
        from public.publicacion pu
        cross join lateral (
          select me.vistas from public.metrica me
           where me.publicacion_id = pu.id and me.eliminado_en is null and me.leida_en <= resumen_clippers.hasta
           order by me.leida_en desc, me.id desc
           limit 1
        ) ultima
       where pu.cliente_id = resumen_clippers.cliente and pu.persona_id = e.persona_id and pu.eliminado_en is null
         and pu.publicada_en >= resumen_clippers.desde and pu.publicada_en < resumen_clippers.hasta
    ), 0::bigint),
    e.en_prueba
  from elegidos e
  join public.persona p on p.id = e.persona_id
  order by p.nombre, e.persona_id;
$$;

revoke execute on function public.resumen_clippers(text, timestamptz, timestamptz) from public, anon;
grant execute on function public.resumen_clippers(text, timestamptz, timestamptz) to authenticated;
