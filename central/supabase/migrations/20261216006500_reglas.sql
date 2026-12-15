-- Oleada 2 · A5 (F4b, V2-FR-026, Review Focus 2): reglas de publicar con lo de TODOS los equipos en esa cuenta.
-- La RLS solo deja al clipper leer sus publicaciones. Las reglas (mismo vídeo 4 días, 10 Trial Reels al día, 30-45 min
-- entre subidas, aviso 6:1) necesitan las de todos los que usan esa cuenta. Esta función da lo mínimo para calcularlas
-- (id, huella, tipo y fecha), sin persona ni cliente, de toda cuenta con la misma red y usuario (o el mismo id de
-- Zernio), aunque la tenga dada de alta otro cliente. Solo pregunta quien puede ver esa cuenta (como cuenta_social_leer).
create or replace function public.publicaciones_de_cuenta(cuenta text, desde timestamptz)
returns table (id text, huella_dhash text, tipo text, publicada_en timestamptz)
language plpgsql stable security definer
set search_path = public
as $$
declare
  c public.cuenta_social;
  rol text;
begin
  select * into c from public.cuenta_social cs where cs.id = cuenta and cs.eliminado_en is null;
  if not found then
    raise exception 'No existe esa cuenta' using errcode = 'P0002';
  end if;
  rol := public.rol_en(c.cliente_id);
  if rol is null or (rol = 'clipper' and c.clipper_id is distinct from auth.uid() and not c.compartida) then
    raise exception 'No puedes ver esa cuenta' using errcode = '42501';
  end if;
  return query
    select p.id, p.huella_dhash, p.tipo, p.publicada_en
      from public.publicacion p
      join public.cuenta_social o on o.id = p.cuenta_social_id
     where p.eliminado_en is null
       and p.estado <> 'fallida'
       and p.publicada_en is not null
       and p.publicada_en >= desde
       and (o.id = c.id
            or (o.red = c.red and lower(o.usuario) = lower(c.usuario))
            or (c.zernio_cuenta_id is not null and o.zernio_cuenta_id = c.zernio_cuenta_id))
     order by p.publicada_en desc;
end;
$$;

revoke all on function public.publicaciones_de_cuenta(text, timestamptz) from public, anon;
grant execute on function public.publicaciones_de_cuenta(text, timestamptz) to authenticated;
