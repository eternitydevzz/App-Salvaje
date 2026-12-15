// GET /api/marca/musica/:id/audio (regla 55): solo lectura, el audio de una pista para escucharla en Mi marca. Admite Range
// (206). Solo sirve archivos dentro de la carpeta de datos y pistas vivas de la marca de la sesión.
import { fallo, conSesion } from "@/lib/api";
import { rutaEnDatos } from "@/lib/brutos";
import { obtenerPista, tipoDeRuta } from "@/lib/musica";
import { responderVideo, archivoQueExiste } from "@/lib/servir-video";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Un GET no se anota en Logs (regla 3): usa el tipo de la lista.
export const GET = conSesion<{ id: string }>("marca.listar_musica", async (req, ctx, { id }) => {
  const pista = obtenerPista(ctx.db, ctx.marca_id, id);
  if (!pista) return fallo("no_encontrado", "No existe esa pista.", 404, {}, { mensaje_en: "That track does not exist." });
  const archivo = archivoQueExiste(rutaEnDatos(pista.ruta));
  if (!archivo) return fallo("archivo_falta", "No encuentro el audio de esta pista.", 404, {}, { mensaje_en: "I cannot find the audio of this track." });
  return responderVideo(req, archivo, tipoDeRuta(pista.ruta));
});
