// GET /api/trials (v2, F4b, V2-FR-028): «Trials activos», «Ganadores» y si esta persona puede pasarlos al feed.
// En modo central, «Al feed» solo para quien tiene `pasar_feed` (tabla §5); en modo local, como la v1: sí.
import { ok, conSesion } from "@/lib/api";
import { listarTrials } from "@/lib/trials";
import { puede } from "@/lib/permisos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("trial.listar", async (_req, ctx) =>
  ok({ ...listarTrials(ctx.db, ctx.marca_id), puede_pasar_feed: ctx.rol_central ? puede(ctx.rol_central, "pasar_feed") : true }),
);
