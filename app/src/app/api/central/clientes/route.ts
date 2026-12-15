// GET /api/central/clientes: mis clientes en el central y el activo. PUT { cliente_id }: elegir cliente (selector, B3).
// Solo en modo central. No pide cliente activo (una persona sin clientes también puede preguntar).
import { ok, leerJson, ErrorApiLocal } from "@/lib/api";
import { registrarActividad, registrarError } from "@/lib/registro";
import { conSesionCentral } from "@/lib/central/ruta";
import { misClientes, fijarClienteActivo } from "@/lib/central/clientes";
import { releerRolCentral } from "@/lib/central/sesion-central";
import { sincronizarCuentas } from "@/lib/central/cuentas-central";
import { sincronizarEstilos } from "@/lib/estilos-central";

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
  // Review Focus 1 (oleada 2): el rol y en_prueba de verdad, recién leídos del central.
  await releerRolCentral(s.db, s.tokenLocal, s.access);
  // Integración oleada 2: bajar las cuentas (F3a) y los estilos (F5) del cliente elegido. Un fallo (p. ej. sin red)
  // no rompe elegir cliente: se anota en Logs → Errores y se reintenta en la siguiente (cuentas: cada 5 min de fondo).
  const [cuentas, estilos] = await Promise.allSettled([sincronizarCuentas(s.db, s.access, cliente.id), sincronizarEstilos(s.access, cliente.id, { db: s.db, persona_id: s.persona_id })]);
  const anotar = (que: string, r: PromiseSettledResult<unknown>) => {
    if (r.status === "fulfilled") return;
    const motivo = (r.reason as Error)?.message || String(r.reason);
    const codigo = r.reason instanceof ErrorApiLocal ? r.reason.codigo : undefined;
    registrarError(s.db, { marca_id: cliente.id, persona_id: s.persona_id, sitio: "PUT /api/central/clientes", texto: `No se pudieron bajar ${que} del cliente: ${motivo}`, codigo });
  };
  anotar("las cuentas", cuentas);
  anotar("los estilos", estilos);
  registrarActividad(s.db, { marca_id: cliente.id, persona_id: s.persona_id, quien: "persona", tipo: "central.elegir_cliente", donde: "PUT /api/central/clientes", resultado: "ok" });
  return ok({ activo: cliente.id, rol: cliente.rol });
});
