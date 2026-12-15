// GET /api/central/servidor: estado del servidor central (sin el token, nunca). PUT {token, ref}: comprueba el token con
// la API de gestión (V2-FR-091) y, si vale, lo guarda cifrado. DELETE: borra el token (V2-FR-093). Solo superadmin.
import { ok, leerJson, ErrorApiLocal } from "@/lib/api";
import { leerServidorGuardado } from "@/lib/central/config";
import { borrarToken, clienteGestionPara, comprobarToken, guardarToken, NOMBRE_PERMISO, tokenGuardado, validarDatosServidor } from "@/lib/central/servidor";
import { conSuperadminServidor } from "./guardia";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function estadoPublico(modo: "local" | "central") {
  const g = leerServidorGuardado();
  const porEntorno = !!(process.env.MCLIPS_CENTRAL_URL?.trim() && process.env.MCLIPS_CENTRAL_ANON?.trim());
  return {
    modo,
    origen: porEntorno ? "entorno" : g?.activo ? "ajustes" : null,
    ref: g?.ref ?? null,
    url: porEntorno ? process.env.MCLIPS_CENTRAL_URL!.trim() : (g?.url ?? null),
    anon_guardada: !!g?.anon,
    token_guardado: tokenGuardado() !== null,
    activo: !!g?.activo,
    primera_cuenta_pendiente: !!g?.primera_cuenta_pendiente,
  };
}

export const GET = conSuperadminServidor("central.servidor.ver", async (_req, s) => ok(estadoPublico(s.modo)));

export const PUT = conSuperadminServidor("central.servidor.token", async (req, s) => {
  const cuerpo = await leerJson(req);
  const { token, ref } = validarDatosServidor(cuerpo.token, cuerpo.ref);
  const { faltan, sobran } = await comprobarToken(clienteGestionPara(token, ref), ref);
  if (faltan.length) {
    throw new ErrorApiLocal(
      "servidor_sin_permiso",
      `Al token le falta: ${faltan.map((p) => `«${NOMBRE_PERMISO[p].es}»`).join(", ")}. Créalo otra vez con esos permisos.`,
      400,
      { mensaje_en: `The token is missing: ${faltan.map((p) => `"${NOMBRE_PERMISO[p].en}"`).join(", ")}. Create it again with those permissions.` },
    );
  }
  guardarToken(token, ref);
  return ok({ ...estadoPublico(s.modo), faltan, sobran });
});

export const DELETE = conSuperadminServidor("central.servidor.borrar_token", async (_req, s) => {
  borrarToken();
  return ok(estadoPublico(s.modo));
});
