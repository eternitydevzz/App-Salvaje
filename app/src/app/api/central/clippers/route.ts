// GET /api/central/clippers (F3b): la tabla de la pantalla Clippers del cliente activo. Solo en modo central.
// Quién sale lo decide resumen_clippers en el central (RLS por rol); la app solo pinta.
import { ok } from "@/lib/api";
import { conSesionCentral } from "@/lib/central/ruta";
import { clienteDe, resumenClippers } from "./datos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesionCentral(async (_req, s) => ok(await resumenClippers(s.access, clienteDe(s))));
