// GET /api/central/clientes: mis clientes en el central y el activo. PUT { cliente_id }: elegir cliente (selector, B3).
// Solo en modo central. No pide cliente activo (una persona sin clientes también puede preguntar).
import { ok, leerJson, ErrorApiLocal } from "@/lib/api";
import { registrarActividad } from "@/lib/registro";
import { conSesionCentral } from "@/lib/central/ruta";
import { misClientes, fijarClienteActivo } from "@/lib/central/clientes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesionCentral(async (_req, s) => {
  const clientes = await misClientes(s.access);
  const activo = s.cliente_activo && clientes.some((c) => c.id === s.cliente_activo) ? s.cliente_activo : null;
  return ok({ clientes, activo });
});

export const PUT = conSesionCentral(async (req, s) => {
  const { cliente_id } = await leerJson(req);
  if (typeof cliente_id !== "string" || !cliente_id.trim()) {
    throw new ErrorApiLocal("datos_invalidos", "Falta el cliente que quieres elegir.", 400, { mensaje_en: "The client to choose is missing.", campo: "cliente_id" });
  }
  const cliente = (await misClientes(s.access)).find((c) => c.id === cliente_id);
  if (!cliente) {
    throw new ErrorApiLocal("sin_acceso", "No tienes acceso a ese cliente.", 403, { mensaje_en: "You don't have access to that client." });
  }
  fijarClienteActivo(s.db, s.tokenLocal, cliente);
  registrarActividad(s.db, { marca_id: cliente.id, persona_id: s.persona_id, quien: "persona", tipo: "central.elegir_cliente", donde: "PUT /api/central/clientes", resultado: "ok" });
  return ok({ activo: cliente.id, rol: cliente.rol });
});
