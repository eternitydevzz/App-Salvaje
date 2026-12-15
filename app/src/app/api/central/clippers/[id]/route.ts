// GET /api/central/clippers/:id (F3b): la ficha de un clipper (verClipper de la maqueta): su fila y sus cuentas.
// Si resumen_clippers no se lo enseña a quien pregunta, 404: la ficha no abre puertas que la lista cierra.
import { ok, ErrorApiLocal } from "@/lib/api";
import { conSesionCentral } from "@/lib/central/ruta";
import { clienteDe, cuentasDeClipper, resumenClippers } from "../datos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, extra: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await extra.params;
  return conSesionCentral(async (_req, s) => {
    const cliente = clienteDe(s);
    const clipper = (await resumenClippers(s.access, cliente)).clippers.find((c) => c.persona_id === id);
    if (!clipper) throw new ErrorApiLocal("no_encontrado", "Ese clipper no existe o no lo puedes ver.", 404, { mensaje_en: "That clipper doesn't exist or you can't see it." });
    return ok({ clipper, cuentas: await cuentasDeClipper(s.access, cliente.id, id) });
  })(req);
}
