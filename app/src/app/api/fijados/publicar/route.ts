// POST /api/fijados/publicar { ids, cuenta_social_id, confirmar: true }: publica cada fijado como imagen suelta por
// Zernio (simulado con MCLIPS_SIMULAR=1). En modo central llega al central como publicacion `tipo: 'fijado'` (F8).
import { ok, conSesion, leerJson } from "@/lib/api";
import { publicarFijados } from "../fijados";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("fijado.publicar", async (req, ctx) => ok(await publicarFijados(ctx, await leerJson(req))));
