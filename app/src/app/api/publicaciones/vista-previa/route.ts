// POST /api/publicaciones/vista-previa: paso 1 de 2. No publica nada: dice qué pasará y da un token de un solo uso (10 min).
import { ok, conSesion, leerJson } from "@/lib/api";
import { emitirToken } from "@/lib/confirmacion";
import { prepararPublicacion, describirPublicacion, avisosLimites, exigirSeguidoresTrial } from "@/lib/publicaciones";
import type { VistaPrevia } from "@/contratos/tipos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("publicacion.vista_previa", async (req, ctx) => {
  const preparada = prepararPublicacion(ctx.db, ctx.marca_id, await leerJson(req));
  // Mejora 1 de R3-11: un Trial Reel en una cuenta con menos de 200 seguidores (si Zernio lo sabe) → 422, sin token.
  await exigirSeguidoresTrial(ctx.db, ctx.marca_id, preparada);
  // Límites de Instagram (vídeo: 300 MB, de 3 s a 15 min, 9:16; carrusel: 8 MB por imagen): solo avisan, no bloquean.
  const limites = await avisosLimites(preparada);
  preparada.avisos.push(...limites.avisos);
  preparada.avisos_en.push(...limites.avisos_en);
  const { token, caduca_en } = emitirToken("publicar", ctx.marca_id, preparada.pedido);
  // Regla 32: que_pasara_en va al lado, con el mismo contenido en inglés. Regla 36: avisos_en, los avisos en inglés.
  const vista: VistaPrevia & { que_pasara_en: string; avisos_en: string[] } = {
    que_pasara: describirPublicacion(preparada),
    que_pasara_en: describirPublicacion(preparada, "en"),
    coste_creditos: null,
    avisos: preparada.avisos,
    avisos_en: preparada.avisos_en,
    token_confirmacion: token,
    caduca_en,
  };
  return ok(vista);
});
