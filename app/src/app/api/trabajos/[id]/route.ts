// GET /api/trabajos/:id: estado y resultado de un trabajo (para el CLI y el MCP, que no usan SSE).
import { ok, fallo, conSesion } from "@/lib/api";
import { leerTrabajo } from "@/lib/trabajos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion<{ id: string }>("trabajo.leer", async (_req, ctx, { id }) => {
  const t = leerTrabajo(ctx.db, ctx.marca_id, id);
  return t ? ok(t) : fallo("no_encontrado", "No existe ese trabajo.", 404);
});
