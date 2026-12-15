// GET /api/clips/:id/video (Versiones v2, diseño 2026-12-13 §9): solo lectura, el mp4 del clip (original o editado) para verlo
// en la galería. Admite Range (206). Solo sirve archivos dentro de la carpeta de datos y clips de la marca de la sesión.
import { fallo, conSesion } from "@/lib/api";
import { leerClip, rutaEnDatos } from "@/lib/brutos";
import { responderVideo, archivoQueExiste } from "@/lib/servir-video";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Tipo de actividad de una ruta vecina: un GET no se anota en Logs (regla 3) y el texto de un tipo nuevo va en i18n/textos.ts.
export const GET = conSesion<{ id: string }>("clip.listar", async (req, ctx, { id }) => {
  const clip = leerClip(ctx.db, ctx.marca_id, id);
  if (!clip) return fallo("no_encontrado", "No existe ese clip.", 404, {}, { mensaje_en: "That clip does not exist." });
  const archivo = archivoQueExiste(rutaEnDatos(clip.ruta));
  if (!archivo) return fallo("archivo_falta", "No encuentro el vídeo de este clip.", 404, {}, { mensaje_en: "I cannot find the video of this clip." });
  return responderVideo(req, archivo);
});
