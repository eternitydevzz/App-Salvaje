// GET/POST /api/competencia: cuentas de la competencia (Instagram).
import { ok, conSesion, leerJson } from "@/lib/api";
import { listarCompetencia, crearCompetencia } from "@/lib/competencia";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("competencia.listar", async (_req, ctx) => ok({ competencia: listarCompetencia(ctx.db, ctx.marca_id) }));

export const POST = conSesion("competencia.crear", async (req, ctx) => ok({ cuenta: crearCompetencia(ctx.db, ctx, await leerJson(req)) }, 201));
