// GET /api/clips/:id/poster (Versiones v2, diseño 2026-12-13 §9): JPG de 360 px con un fotograma del clip, para la galería.
// Se saca con ffmpeg la primera vez y se guarda en datos/posteres/clip-<id>.jpg (lib/posteres.ts).
import { fallo, conSesion } from "@/lib/api";
import { leerClip, rutaEnDatos } from "@/lib/brutos";
import { archivoQueExiste } from "@/lib/servir-video";
import { posterDe, responderPoster } from "@/lib/posteres";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Tipo de actividad de una ruta vecina: un GET no se anota en Logs (regla 3) y el texto de un tipo nuevo va en i18n/textos.ts.
export const GET = conSesion<{ id: string }>("clip.listar", async (_req, ctx, { id }) => {
  const clip = leerClip(ctx.db, ctx.marca_id, id);
  if (!clip) return fallo("no_encontrado", "No existe ese clip.", 404, {}, { mensaje_en: "That clip does not exist." });
  const video = archivoQueExiste(rutaEnDatos(clip.ruta));
  const jpg = video ? await posterDe("clip", clip.id, video) : null;
  if (!jpg) {
    return fallo("archivo_falta", "No encuentro el vídeo de este clip o no se ha podido sacar su imagen.", 404, {}, { mensaje_en: "I cannot find the video of this clip or could not get its picture." });
  }
  return responderPoster(jpg);
});
