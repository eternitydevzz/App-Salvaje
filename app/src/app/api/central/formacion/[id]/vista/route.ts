// POST /api/central/formacion/:id/vista (F9): «Marcar como vista». Repetirlo no duplica; una lección que no ves, 404.
import { ok } from "@/lib/api";
import { conSesionCentral } from "@/lib/central/ruta";
import { clienteDeSesion, marcarVista } from "../../datos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, extra: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await extra.params;
  return conSesionCentral(async (_req, s) => {
    await marcarVista(s.access, s.persona_id, clienteDeSesion(s), id);
    return ok({ vista: true });
  })(req);
}
