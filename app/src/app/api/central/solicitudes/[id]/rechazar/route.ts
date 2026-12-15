// POST /api/central/solicitudes/:id/rechazar. Las reglas las pone rechazar_solicitud del central (42501 → 403).
import { ok } from "@/lib/api";
import { registrarActividad } from "@/lib/registro";
import { conSesionCentral } from "@/lib/central/ruta";
import { rechazarSolicitud } from "@/lib/central/equipo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, extra: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await extra.params;
  return conSesionCentral(async (_r, s) => {
    await rechazarSolicitud(s.access, id);
    if (s.cliente_activo) {
      registrarActividad(s.db, { marca_id: s.cliente_activo, persona_id: s.persona_id, quien: "persona", tipo: "equipo.rechazar", donde: `POST /api/central/solicitudes/${id}/rechazar`, resultado: "ok" });
    }
    return ok({ ok: true });
  })(req);
}
