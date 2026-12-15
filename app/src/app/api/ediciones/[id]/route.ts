// GET /api/ediciones/:id (Versiones v2, diseño 2026-12-13 §3, §4 y §9): una edición como la ve el estudio — lo editable
// (§4) con su valor actual, los cortes en los dos relojes, el recorte con sus límites, la duración y las palabras en el
// reloj del Reel, la calidad y las URL de vídeo y póster. Solo lectura; nunca rutas del disco (lib/cambiar-edicion.ts).
import { ok, fallo, conSesion } from "@/lib/api";
import { cargarEdicionMedida, vistaDeEdicion } from "@/lib/cambiar-edicion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Tipo de actividad de una ruta vecina: un GET no se anota en Logs (regla 3) y el texto de un tipo nuevo va en i18n/textos.ts.
export const GET = conSesion<{ id: string }>("clip.listar", async (_req, ctx, { id }) => {
  const e = await cargarEdicionMedida(ctx.db, ctx.marca_id, id);
  if (!e) return fallo("no_encontrado", "No existe esa edición.", 404, {}, { mensaje_en: "That edit does not exist." });
  return ok(vistaDeEdicion(e));
});
