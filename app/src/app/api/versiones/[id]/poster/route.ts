// GET /api/versiones/:id/poster (Versiones v2, diseño 2026-12-13 §9): JPG de 360 px con un fotograma de la versión.
// Se saca con ffmpeg la primera vez y se guarda en datos/posteres/version-<id>.jpg (lib/posteres.ts).
import { fallo, conSesion } from "@/lib/api";
import { rutaEnDatos } from "@/lib/brutos";
import { archivoQueExiste } from "@/lib/servir-video";
import { posterDe, responderPoster } from "@/lib/posteres";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Tipo de actividad de una ruta vecina: un GET no se anota en Logs (regla 3) y el texto de un tipo nuevo va en i18n/textos.ts.
export const GET = conSesion<{ id: string }>("version.video", async (_req, ctx, { id }) => {
  const fila = ctx.db.prepare("SELECT id, ruta FROM version WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL").get(id, ctx.marca_id) as
    | { id: string; ruta: string | null }
    | undefined;
  if (!fila) return fallo("no_encontrado", "No existe esa versión.", 404, {}, { mensaje_en: "That version does not exist." });
  const video = archivoQueExiste(rutaEnDatos(fila.ruta));
  const jpg = video ? await posterDe("version", fila.id, video) : null;
  if (!jpg) {
    return fallo("archivo_falta", "No encuentro el vídeo de esta versión o no se ha podido sacar su imagen.", 404, {}, { mensaje_en: "I cannot find the video of this version or could not get its picture." });
  }
  return responderPoster(jpg);
});
