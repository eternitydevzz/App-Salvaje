// POST /api/central/solicitudes/:id/aprobar { rol, cliente_id? } (por defecto, el cliente activo). La app respeta
// quienPuedeInvitar; el central lo vuelve a comprobar (42501 → 403).
import { ok, leerJson } from "@/lib/api";
import { registrarActividad } from "@/lib/registro";
import { conSesionCentral } from "@/lib/central/ruta";
import { aprobarSolicitud } from "@/lib/central/equipo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, extra: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await extra.params;
  return conSesionCentral(async (r, s) => {
    const cuerpo = await leerJson(r);
    const cliente_id = typeof cuerpo.cliente_id === "string" && cuerpo.cliente_id ? cuerpo.cliente_id : s.cliente_activo;
    await aprobarSolicitud(s.access, id, { cliente_id, rol: cuerpo.rol });
    if (s.cliente_activo) {
      registrarActividad(s.db, { marca_id: s.cliente_activo, persona_id: s.persona_id, quien: "persona", tipo: "equipo.aprobar", donde: `POST /api/central/solicitudes/${id}/aprobar`, resultado: `ok: ${String(cuerpo.rol)}` });
    }
    return ok({ ok: true });
  })(req);
}
