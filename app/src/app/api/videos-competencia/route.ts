// GET /api/videos-competencia[?cuenta=<id>]: reels de la competencia, los que más superan su media primero.
import { ok, conSesion } from "@/lib/api";
import { listarVideosCompetencia } from "@/lib/competencia";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("video_competencia.listar", async (req, ctx) => {
  const cuenta = new URL(req.url).searchParams.get("cuenta") ?? undefined;
  return ok({ videos: listarVideosCompetencia(ctx.db, ctx.marca_id, cuenta || undefined) });
});
