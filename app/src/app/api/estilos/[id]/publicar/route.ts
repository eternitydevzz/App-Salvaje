// POST /api/estilos/:id/publicar { ambito: "cliente" | "global" } (F7, V2-FR-060), solo en modo central: sube la carpeta
// validada del estilo al central. Global: crear_estilos_globales (superadmin); de cliente: crear_estilos (superadmin, admin,
// director). Aquí se mira con puede(); la barrera que vale es la RLS del central.
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { hayCentral } from "@/lib/central/config";
import { tokenCentralDe } from "@/lib/central/sesion-central";
import { tokenDe } from "@/lib/sesion";
import { puede } from "@/lib/permisos";
import { publicarEstilo } from "@/lib/estilos-central";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion<{ id: string }>(
  "estilo.publicar",
  async (req, ctx, { id }) => {
    if (!hayCentral()) {
      throw new ErrorApiLocal("solo_central", "Publicar estilos solo se puede con el servidor central de tu agencia.", 409, {
        mensaje_en: "Publishing styles only works with your agency's central server.",
      });
    }
    const { ambito } = await leerJson(req);
    if (ambito !== "cliente" && ambito !== "global") {
      throw new ErrorApiLocal("datos_invalidos", "El ámbito tiene que ser «cliente» o «global».", 400, { mensaje_en: "The scope must be \"cliente\" or \"global\".", campo: "ambito" });
    }
    if (!puede(ctx.rol_central, ambito === "global" ? "crear_estilos_globales" : "crear_estilos")) {
      throw new ErrorApiLocal("sin_permiso", "Tu rol no puede publicar estilos aquí: los globales solo el superadmin; los de un cliente, superadmin, admin y director.", 403, {
        mensaje_en: "Your role can't publish styles here: global ones only the superadmin; a client's, superadmin, admin and director.",
      });
    }
    if (!ctx.db.prepare("SELECT 1 FROM estilo WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL").get(id, ctx.marca_id)) {
      throw new ErrorApiLocal("no_encontrado", "No existe ese estilo.", 404);
    }
    const tokenLocal = tokenDe(req);
    const token = tokenLocal ? await tokenCentralDe(tokenLocal) : null;
    if (!token) throw new ErrorApiLocal("sin_sesion", "Entra con tu email y contraseña para continuar.", 401);
    return ok({ publicado: await publicarEstilo(id, { token, ambito, db: ctx.db }) });
  },
  { soloPersona: true },
);
