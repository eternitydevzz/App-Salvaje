// POST /api/sistema/limpiar: paso 2 de 2 (regla 21). Solo con confirmar:true y el token; borra lo previsualizado que siga siendo limpiable.
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { consumirToken } from "@/lib/confirmacion";
import { limpiarPublicado } from "@/lib/sistema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = conSesion("sistema.limpiar", async (req, ctx) => {
  const cuerpo = await leerJson(req);
  if (cuerpo.confirmar !== true || typeof cuerpo.token_confirmacion !== "string" || !cuerpo.token_confirmacion) {
    throw new ErrorApiLocal("datos_invalidos", "Para limpiar hace falta confirmar con el token de la vista previa. Pide antes la vista previa.", 400, {
      mensaje_en: "To clean up you must confirm with the preview token. Ask for the preview first.",
      campo: "token_confirmacion",
    });
  }
  const version_ids = consumirToken<string[]>("limpiar", ctx.marca_id, cuerpo.token_confirmacion);
  return ok(limpiarPublicado(ctx.db, ctx, version_ids));
});
