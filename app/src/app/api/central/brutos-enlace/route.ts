// F4a · V2-FR-029. GET /api/central/brutos-enlace: los brutos que el equipo del cliente ha compartido por enlace.
// POST { url, titulo? }: compartir un enlace de Drive o YouTube (cualquiera con acceso al cliente, también el usuario).
// Para bajarlo a este equipo, la pantalla llama a POST /api/brutos { url } (motor descargar de la v1).
import { ok, leerJson } from "@/lib/api";
import { registrarActividad } from "@/lib/registro";
import { conSesionCentral } from "@/lib/central/ruta";
import { brutosDelCliente, compartirBruto, exigirCliente } from "@/lib/central/revision";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesionCentral(async (_req, s) => {
  const cliente_id = exigirCliente(s.cliente_activo);
  return ok({ brutos: await brutosDelCliente(s.access, cliente_id) });
});

export const POST = conSesionCentral(async (req, s) => {
  const cliente_id = exigirCliente(s.cliente_activo);
  const bruto = await compartirBruto(s.access, { persona_id: s.persona_id, cliente_id }, await leerJson(req));
  registrarActividad(s.db, { marca_id: cliente_id, persona_id: s.persona_id, quien: "persona", tipo: "bruto.compartir", donde: "POST /api/central/brutos-enlace", resultado: "ok" });
  return ok({ bruto }, 201);
});
