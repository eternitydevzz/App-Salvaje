// GET /api/ganchos (diseño 2026-12-14-etiquetas-gancho): solo lee. Lo etiquetable de la competencia y lo tuyo (90 días),
// con su tipo de gancho (null = sin etiquetar), cuántos faltan y el tope de llamadas por vez. No llama a Claude.
import { ok, conSesion } from "@/lib/api";
import { leerGanchos } from "@/lib/ganchos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("gancho.listar", async (_req, ctx) => ok(leerGanchos(ctx.db, ctx.marca_id)));
