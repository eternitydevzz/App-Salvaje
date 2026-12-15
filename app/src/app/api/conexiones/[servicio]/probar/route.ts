// POST /api/conexiones/:servicio/probar (regla 34): prueba de verdad lo que se puede comprobar sin gastar
// (Claude, Codex, Zernio, ElevenLabs); en simulación siempre «probada». La lógica está en lib/conexiones.ts.
import { ok, conSesion, ErrorApiLocal } from "@/lib/api";
import { esServicio, obtenerConexion, probarConexion, SERVICIOS_SIN_CLAVE } from "@/lib/conexiones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion<{ servicio: string }>("conexion.probar", async (_req, ctx, { servicio }) => {
  if (!esServicio(servicio)) throw new ErrorApiLocal("no_encontrado", "Ese servicio no existe.", 404);
  const actual = obtenerConexion(ctx.db, ctx.marca_id, servicio);
  if (!SERVICIOS_SIN_CLAVE.includes(servicio) && actual.ultimos4 === null) {
    throw new ErrorApiLocal("sin_clave", "Primero guarda la clave de este servicio.");
  }
  return ok(await probarConexion(ctx.db, { marca_id: ctx.marca_id, persona_id: ctx.persona_id }, servicio));
});
