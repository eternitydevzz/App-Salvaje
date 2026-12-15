// F5b · GET /api/central/pagos?mes=AAAA-MM: pagos del mes en el cliente activo (recalcula lo abierto en el central).
// POST { accion: "cerrar", mes } | { accion: "pagado", id }: cerrar un mes acabado o marcar un pago. Solo modo central.
import { ok, leerJson, ErrorApiLocal } from "@/lib/api";
import { puede } from "@/lib/permisos";
import { registrarActividad } from "@/lib/registro";
import { conSesionCentral } from "@/lib/central/ruta";
import { cerrarMes, contexto, exigirMes, leerPagos, marcarPagado } from "@/lib/central/pagos";
import { mesesRecientes } from "@/lib/pagos-ui";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SIN_PERMISO = () => new ErrorApiLocal("sin_permiso", "No tienes permiso para hacer esto.", 403, { mensaje_en: "You don't have permission to do this." });

export const GET = conSesionCentral(async (req, s) => {
  const { cliente, rol } = contexto(s);
  if (!puede(rol, "metas_pagos_ver")) throw SIN_PERMISO();
  const pedido = new URL(req.url).searchParams.get("mes");
  const mes = exigirMes(pedido ?? mesesRecientes(new Date(), 1)[0]);
  return ok(await leerPagos(s.access, cliente, mes, rol));
});

export const POST = conSesionCentral(async (req, s) => {
  const { cliente, rol } = contexto(s);
  if (!puede(rol, "metas_pagos_configurar")) throw SIN_PERMISO();
  const cuerpo = await leerJson(req);
  if (cuerpo.accion === "cerrar") {
    const mes = exigirMes(cuerpo.mes);
    await cerrarMes(s.access, mes);
    registrarActividad(s.db, { marca_id: cliente, persona_id: s.persona_id, quien: "persona", tipo: "pagos.cerrar_mes", donde: "POST /api/central/pagos", resultado: "ok" });
    return ok({ cerrado: mes });
  }
  if (cuerpo.accion === "pagado" && typeof cuerpo.id === "string" && cuerpo.id.trim()) {
    const id = cuerpo.id.trim();
    await marcarPagado(s.access, id);
    registrarActividad(s.db, { marca_id: cliente, persona_id: s.persona_id, quien: "persona", tipo: "pagos.marcar_pagado", donde: "POST /api/central/pagos", resultado: "ok" });
    return ok({ pagado: id });
  }
  throw new ErrorApiLocal("datos_invalidos", "Acción no válida.", 400, { mensaje_en: "Invalid action.", campo: "accion" });
});
