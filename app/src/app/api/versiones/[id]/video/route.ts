// GET /api/versiones/:id/video (contrato, regla 18): solo lectura, el mp4 de una versión para verlo en la vista previa de Publicar.
// Admite Range (206) para que el navegador pueda avanzar en el vídeo. Solo sirve archivos dentro de la carpeta de datos.
// El envío con Range está en lib/servir-video.ts (lo comparte con GET /api/estilos/:id/video, regla 49).
import { fallo, conSesion } from "@/lib/api";
import { rutaEnDatos } from "@/lib/brutos";
import { responderVideo, archivoQueExiste } from "@/lib/servir-video";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion<{ id: string }>("version.video", async (req, ctx, { id }) => {
  const fila = ctx.db.prepare("SELECT ruta FROM version WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL").get(id, ctx.marca_id) as { ruta: string | null } | undefined;
  if (!fila) return fallo("no_encontrado", "No existe esa versión.", 404);
  const archivo = archivoQueExiste(rutaEnDatos(fila.ruta));
  if (!archivo) return fallo("archivo_falta", "No encuentro el vídeo de esta versión.", 404);
  return responderVideo(req, archivo);
});
