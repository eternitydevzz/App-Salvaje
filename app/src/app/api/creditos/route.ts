// GET /api/creditos (contrato, regla 30, FR-012): créditos de ScrapeCreators gastados este mes (hora de Mazatlán) y el tope de la marca.
// Solo lectura: no registra actividad. `porcentaje` es null sin tope o con tope 0.
import { ok, conSesion } from "@/lib/api";
import { creditosDelMes } from "@/lib/competencia";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("creditos.leer", async (_req, ctx) => {
  const usados_mes = creditosDelMes(ctx.db, ctx.marca_id);
  const tope = (ctx.db.prepare("SELECT tope_creditos_mes t FROM marca WHERE id = ?").get(ctx.marca_id) as { t: number | null } | undefined)?.t ?? null;
  const porcentaje = tope ? Math.round((usados_mes / tope) * 100) : null;
  return ok({ usados_mes, tope, porcentaje });
});
