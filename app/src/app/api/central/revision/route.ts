// F4a · GET /api/central/revision: permisos, cola del director (envíos pendientes del cliente), mis envíos, mis cuentas
// y mi carpeta de Drive. POST { cuenta_social_id, version_ids, enlace_drive?, tipo? }: «Enviar a revisión».
// Solo en modo central y con cliente elegido. La barrera de verdad es la RLS de envio_revision.
import { ok, leerJson } from "@/lib/api";
import { registrarActividad } from "@/lib/registro";
import { conSesionCentral } from "@/lib/central/ruta";
import { clienteActivoDe } from "@/lib/central/clientes";
import { estadoRevision, enviarARevision, exigirCliente } from "@/lib/central/revision";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesionCentral(async (_req, s) => {
  const cliente_id = exigirCliente(s.cliente_activo);
  const rol = clienteActivoDe(s.db, s.tokenLocal)?.rol_activo ?? null;
  return ok(await estadoRevision(s.access, s.persona_id, cliente_id, rol));
});

export const POST = conSesionCentral(async (req, s) => {
  const cliente_id = exigirCliente(s.cliente_activo);
  const rol = clienteActivoDe(s.db, s.tokenLocal)?.rol_activo ?? null;
  const cuerpo = await leerJson(req);
  const envio = await enviarARevision(s.db, s.access, { persona_id: s.persona_id, cliente_id, rol }, cuerpo);
  registrarActividad(s.db, { marca_id: cliente_id, persona_id: s.persona_id, quien: "persona", tipo: "revision.enviar", donde: "POST /api/central/revision", resultado: "ok" });
  return ok({ envio }, 201);
});
