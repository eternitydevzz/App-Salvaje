// F5b · GET /api/central/metas?zona=<IANA>: metas de hoy del clipper y si toca el aviso emergente (V2-FR-042).
// A otros roles no les sale (y no se pregunta al central). Solo modo central.
import { ok } from "@/lib/api";
import { conSesionCentral } from "@/lib/central/ruta";
import { clienteActivoDe } from "@/lib/central/clientes";
import { metasHoy } from "@/lib/central/pagos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Zona horaria IANA razonable (el central la valida también; si no la conoce, usa UTC). */
function zonaDe(texto: string | null): string {
  return texto && texto.length <= 64 && /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(texto) ? texto : "UTC";
}

export const GET = conSesionCentral(async (req, s) => {
  if (clienteActivoDe(s.db, s.tokenLocal)?.rol_activo !== "clipper") return ok({ mostrar: false });
  const m = await metasHoy(s.access, s.persona_id, zonaDe(new URL(req.url).searchParams.get("zona")));
  const base = { clips: m.clips, trials: m.trials, meta_clips: m.meta_clips, meta_trials: m.meta_trials };
  return ok(m.falta ? { mostrar: true, ...base, ...m.falta } : { mostrar: false, ...base });
});
