// POST /api/trials/al-feed { publicacion_id } (v2, F4b): una persona marca que ha pasado un Trial Reel al feed en
// Instagram (Zernio no lo hace por API). Devuelve cómo hacerlo, en español y en inglés.
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { pasarAlFeed } from "@/lib/trials";
import { puede } from "@/lib/permisos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("trial.al_feed", async (req, ctx) => {
  if (ctx.rol_central && !puede(ctx.rol_central, "pasar_feed")) {
    throw new ErrorApiLocal("sin_permiso", "Tu rol no puede pasar Trial Reels al feed.", 403, { mensaje_en: "Your role cannot move Trial Reels to the feed." });
  }
  const { publicacion_id } = await leerJson(req);
  return ok(pasarAlFeed(ctx.db, ctx, publicacion_id));
});
