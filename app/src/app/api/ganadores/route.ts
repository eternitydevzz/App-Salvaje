// GET /api/ganadores: el 20 % mejor (P80) con 48 h de vida y los marcados a mano. POST: marcar uno a mano.
import { ok, conSesion, leerJson } from "@/lib/api";
import { calcularGanadores, marcarGanadorManual } from "@/lib/metricas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("ganador.listar", async (_req, ctx) => ok(calcularGanadores(ctx.db, ctx.marca_id)));

export const POST = conSesion("ganador.marcar", async (req, ctx) => {
  const { publicacion_id } = await leerJson(req);
  return ok({ ganador: marcarGanadorManual(ctx.db, ctx, publicacion_id) }, 201);
});
