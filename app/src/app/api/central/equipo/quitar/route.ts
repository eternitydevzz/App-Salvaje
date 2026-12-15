// POST /api/central/equipo/quitar { persona_id, cliente_id? }: quita a alguien del cliente (por defecto, el activo).
// Las reglas las pone quitar_de_cliente del central (42501 → 403).
import { ok, leerJson } from "@/lib/api";
import { registrarActividad } from "@/lib/registro";
import { conSesionCentral } from "@/lib/central/ruta";
import { quitarDeCliente, exigirCliente } from "@/lib/central/equipo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesionCentral(async (req, s) => {
  const cuerpo = await leerJson(req);
  const cliente = typeof cuerpo.cliente_id === "string" && cuerpo.cliente_id ? cuerpo.cliente_id : exigirCliente(s.cliente_activo);
  await quitarDeCliente(s.access, cuerpo.persona_id, cliente);
  if (s.cliente_activo) {
    registrarActividad(s.db, { marca_id: s.cliente_activo, persona_id: s.persona_id, quien: "persona", tipo: "equipo.quitar", donde: "POST /api/central/equipo/quitar", resultado: `ok: ${String(cuerpo.persona_id)} de ${cliente}` });
  }
  return ok({ ok: true });
});
