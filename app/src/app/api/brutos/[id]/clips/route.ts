// GET /api/brutos/:id/clips: clips puntuados de un bruto.
import { ok, fallo, conSesion } from "@/lib/api";
import { leerBruto, listarClips } from "@/lib/brutos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion<{ id: string }>("bruto.clips", async (_req, ctx, { id }) => {
  if (!leerBruto(ctx.db, ctx.marca_id, id)) return fallo("no_encontrado", "No existe ese vídeo.", 404);
  return ok({ clips: listarClips(ctx.db, ctx.marca_id, id) });
});
