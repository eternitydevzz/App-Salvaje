// H42 · limpieza a petición de lo que nunca se borra solo. Nunca automática.
// GET = simulación (lista qué borraría, por tipo, con bytes y total; no borra nada).
// POST con { "confirmar": true } = lo borra y devuelve lo mismo más lo borrado. Sin confirmar:true, 400.
// La simulación da también un token_confirmacion (regla 21, 10 min, un solo uso): la CLI y el MCP lo exigen; si llega, se
// comprueba (malo o gastado → 400 token_invalido sin borrar nada). La app puede seguir confirmando sin token.
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { planDeLimpieza, ejecutarLimpieza, textoDeFallos } from "@/lib/limpieza";
import { registrarError } from "@/lib/registro";
import { emitirToken, consumirToken } from "@/lib/confirmacion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("sistema.limpieza", async (_req, ctx) => {
  const plan = planDeLimpieza(ctx.db);
  const { token, caduca_en } = emitirToken("limpieza_restos", ctx.marca_id, null);
  return ok({ ...plan, token_confirmacion: token, caduca_en });
});

export const POST = conSesion("sistema.limpieza", async (req, ctx) => {
  const cuerpo = await leerJson(req);
  if (cuerpo.confirmar !== true) {
    throw new ErrorApiLocal("datos_invalidos", "Para borrar hace falta confirmar (confirmar: true). Mira antes la simulación con GET.", 400, {
      mensaje_en: "To delete you must confirm (confirmar: true). Check the simulation with GET first.",
      campo: "confirmar",
    });
  }
  if (cuerpo.token_confirmacion !== undefined) consumirToken("limpieza_restos", ctx.marca_id, cuerpo.token_confirmacion);
  const r = ejecutarLimpieza(ctx.db);
  // Lo que no se pudo borrar va también a Errores: un solo error con el resumen (la respuesta trae la lista entera).
  if (r.fallos.length) registrarError(ctx.db, { marca_id: ctx.marca_id, persona_id: ctx.persona_id, sitio: "sistema.limpieza", texto: textoDeFallos(r.fallos) });
  return ok(r);
});
