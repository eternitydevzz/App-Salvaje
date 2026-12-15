// GET /api/reels (diseño 2026-12-14-pantalla-reels): reels publicados con su versión y su última lectura. null = sin dato.
import { ok, conSesion } from "@/lib/api";
import { listarReels } from "@/lib/reels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("reel.listar", async (_req, ctx) => ok({ reels: listarReels(ctx.db, ctx.marca_id) }));
