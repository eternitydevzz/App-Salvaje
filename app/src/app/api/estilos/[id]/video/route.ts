// GET /api/estilos/:id/video (contrato, regla 49): el vídeo con el que se ve un estilo en su ficha de Estilos: el render de su
// prueba (prueba.mp4, que deja la validación), que enseña el estilo puesto. La muestra sola no: dos estilos se verían iguales.
// Sin prueba (el estilo de serie o uno validado antes de la regla 49), 404. Admite Range.
import path from "node:path";
import { fallo, conSesion } from "@/lib/api";
import { rutaEnDatos } from "@/lib/brutos";
import { responderVideo, archivoQueExiste } from "@/lib/servir-video";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion<{ id: string }>("estilo.video", async (req, ctx, { id }) => {
  const fila = ctx.db.prepare("SELECT carpeta FROM estilo WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL").get(id, ctx.marca_id) as { carpeta: string | null } | undefined;
  if (!fila) return fallo("no_encontrado", "No existe ese estilo.", 404);
  const carpeta = rutaEnDatos(fila.carpeta);
  const archivo = carpeta ? archivoQueExiste(path.join(carpeta, "prueba.mp4")) : null;
  if (!archivo) return fallo("archivo_falta", "Este estilo todavía no tiene vídeo de prueba: vuelve a validarlo.", 404);
  return responderVideo(req, archivo);
});
