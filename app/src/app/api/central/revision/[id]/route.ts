// F4a · POST /api/central/revision/:id { accion: "cambios" | "aprobar" | "check", comentario? }: pedir cambios con
// comentario, aprobar y publicar (un encargo «publicar» por versión, que hace la app del clipper) o dar el check.
// Solo superadmin, admin y director del cliente: lo decide el central (42501 → 403).
import { ok, leerJson } from "@/lib/api";
import { registrarActividad } from "@/lib/registro";
import { conSesionCentral } from "@/lib/central/ruta";
import { revisarEnvio, exigirCliente } from "@/lib/central/revision";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  return conSesionCentral(async (r, s) => {
    const cliente_id = exigirCliente(s.cliente_activo);
    const { accion, comentario } = await leerJson(r);
    const hecho = await revisarEnvio(s.access, id, accion, comentario);
    registrarActividad(s.db, { marca_id: cliente_id, persona_id: s.persona_id, quien: "persona", tipo: `revision.${String(accion)}`, donde: "POST /api/central/revision/:id", resultado: "ok" });
    return ok({ ok: true, ...hecho });
  })(req);
}
