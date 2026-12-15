// GET/PUT /api/central/formacion/onboarding (F9): progreso del onboarding de la v2 (6 pasos, Mac o Windows), guardado
// en el central por persona. «mostrar»: si se abre solo (no lo ha acabado ni ha dicho «Luego», y su rol lo hace).
import { ok, leerJson } from "@/lib/api";
import { conSesionCentral, type SesionRuta } from "@/lib/central/ruta";
import { clienteActivoDe } from "@/lib/central/clientes";
import { guardarOnboarding, leerOnboarding } from "../datos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const rolDe = (s: SesionRuta) => clienteActivoDe(s.db, s.tokenLocal)?.rol_activo ?? null;

export const GET = conSesionCentral(async (_req, s) => ok(await leerOnboarding(s.access, s.persona_id, rolDe(s))));

export const PUT = conSesionCentral(async (req, s) => {
  const cuerpo = await leerJson(req);
  return ok({ progreso: await guardarOnboarding(s.access, s.persona_id, rolDe(s), cuerpo) });
});
