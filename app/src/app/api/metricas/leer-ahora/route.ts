// POST /api/metricas/leer-ahora: lee ya las métricas de Zernio (no gasta créditos).
import { ok, conSesion } from "@/lib/api";
import { leerMetricasAhora } from "@/lib/metricas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("metrica.leer_ahora", async (_req, ctx) => ok(await leerMetricasAhora(ctx.db, ctx)));
