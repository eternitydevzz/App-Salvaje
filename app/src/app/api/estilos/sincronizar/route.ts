// POST /api/estilos/sincronizar (F7, V2-FR-060), solo en modo central: baja los estilos publicados que tocan al cliente
// activo (los suyos y los globales) según el rol; los que llegan rotos no entran en el menú.
import { ok, conSesion, ErrorApiLocal } from "@/lib/api";
import { hayCentral } from "@/lib/central/config";
import { tokenCentralDe } from "@/lib/central/sesion-central";
import { tokenDe } from "@/lib/sesion";
import { sincronizarEstilos } from "@/lib/estilos-central";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion(
  "estilo.sincronizar",
  async (req, ctx) => {
    if (!hayCentral()) {
      throw new ErrorApiLocal("solo_central", "Los estilos compartidos solo llegan con el servidor central de tu agencia.", 409, {
        mensaje_en: "Shared styles only arrive with your agency's central server.",
      });
    }
    const tokenLocal = tokenDe(req);
    const token = tokenLocal ? await tokenCentralDe(tokenLocal) : null;
    if (!token) throw new ErrorApiLocal("sin_sesion", "Entra con tu email y contraseña para continuar.", 401);
    return ok(await sincronizarEstilos(token, ctx.marca_id, { db: ctx.db, persona_id: ctx.persona_id }));
  },
  { soloPersona: true },
);
