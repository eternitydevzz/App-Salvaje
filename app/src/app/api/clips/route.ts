// GET /api/clips (contrato, regla 42): todos los clips no borrados de la marca en una sola petición (Versiones y Publicar).
// Filtros opcionales ?bruto_id= y ?estado= (sin_versiones | con_versiones | publicado). El más nuevo primero. Solo lectura.
import { ok, conSesion, ErrorApiLocal } from "@/lib/api";
import { listarTodosLosClips, ESTADOS_CLIP, type EstadoClip } from "@/lib/brutos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("clip.listar", async (req, ctx) => {
  const q = new URL(req.url).searchParams;
  const bruto_id = q.get("bruto_id") ?? undefined;
  const estado = q.get("estado") ?? undefined;
  if (estado !== undefined && !(ESTADOS_CLIP as readonly string[]).includes(estado)) {
    throw new ErrorApiLocal("datos_invalidos", `«estado» debe ser ${ESTADOS_CLIP.join(", ")}.`);
  }
  return ok({ clips: listarTodosLosClips(ctx.db, ctx.marca_id, { bruto_id, estado: estado as EstadoClip | undefined }) });
});
