// GET /api/central/panel (F5a): Inicio por rol en modo central. Los números los da el central con la RLS del rol
// (kpis y metricas_por) para el cliente elegido. Solo lectura: no anota actividad.
import { ok } from "@/lib/api";
import { conSesionCentral } from "@/lib/central/ruta";
import { clienteActivoDe } from "@/lib/central/clientes";
import { leerPanel } from "@/lib/central/panel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesionCentral(async (_req, s) => {
  const rol = clienteActivoDe(s.db, s.tokenLocal)?.rol_activo ?? null;
  return ok({ rol, ...(await leerPanel(s.access, s.cliente_activo)) });
});
