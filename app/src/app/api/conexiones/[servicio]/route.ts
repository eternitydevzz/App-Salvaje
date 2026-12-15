// PUT /api/conexiones/:servicio: guarda la clave cifrada. Responde solo configurada y últimos 4.
import { ok, conSesion, leerJson, ErrorApiLocal } from "@/lib/api";
import { esServicio, guardarClave, SERVICIOS_SIN_CLAVE } from "@/lib/conexiones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PUT = conSesion<{ servicio: string }>("conexion.guardar", async (req, ctx, { servicio }) => {
  if (!esServicio(servicio)) throw new ErrorApiLocal("no_encontrado", "Ese servicio no existe.", 404);
  if (SERVICIOS_SIN_CLAVE.includes(servicio)) {
    throw new ErrorApiLocal("sin_clave", "Claude y Codex usan la sesión de tu propia cuenta: no hace falta clave. Pulsa «Probar».");
  }
  const { secreto } = await leerJson(req);
  if (typeof secreto !== "string" || secreto.trim().length < 8 || secreto.length > 4000) {
    throw new ErrorApiLocal("datos_invalidos", "Pega la clave completa (al menos 8 caracteres).", 400, { mensaje_en: "Paste the whole key (at least 8 characters).", campo: "secreto" });
  }
  return ok(guardarClave(ctx.db, ctx, servicio, secreto.trim()));
});
