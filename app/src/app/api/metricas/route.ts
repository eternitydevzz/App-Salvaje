// GET /api/metricas[?publicacion=<id>]: lecturas guardadas (más recientes primero). null = no disponible.
import { ok, conSesion } from "@/lib/api";
import { listarMetricas } from "@/lib/metricas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("metrica.listar", async (req, ctx) => {
  const publicacion = new URL(req.url).searchParams.get("publicacion");
  return ok({ metricas: listarMetricas(ctx.db, ctx.marca_id, publicacion || undefined) });
});
