// Vista previa + confirmación (api-local.md regla 1): quien publica o gasta primero pide una vista previa, que devuelve un
// token de un solo uso; solo con ese token se ejecuta exactamente lo que se previsualizó.
// Los tokens viven en memoria (como las sesiones): si se reinicia la app, hay que pedir otra vista previa.
import { randomBytes } from "node:crypto";
import { ErrorApiLocal } from "./api";

export const MINUTOS_VALIDEZ = 10;

interface Pendiente {
  accion: string;
  marca_id: string;
  carga: unknown;
  expira: number;
}

const pendientes = new Map<string, Pendiente>();

export function emitirToken(accion: string, marca_id: string, carga: unknown, ahora: number = Date.now()): { token: string; caduca_en: string } {
  for (const [t, p] of pendientes) if (p.expira < ahora) pendientes.delete(t);
  const token = `conf_${randomBytes(32).toString("base64url")}`;
  const expira = ahora + MINUTOS_VALIDEZ * 60_000;
  pendientes.set(token, { accion, marca_id, carga, expira });
  return { token, caduca_en: new Date(expira).toISOString() };
}

/** Gasta el token y devuelve la carga guardada. Un intento con otra acción u otra marca no lo gasta. */
export function consumirToken<T = unknown>(accion: string, marca_id: string, token: unknown, ahora: number = Date.now()): T {
  const p = typeof token === "string" ? pendientes.get(token) : undefined;
  if (!p || p.accion !== accion || p.marca_id !== marca_id) {
    throw new ErrorApiLocal("token_invalido", "El token de confirmación no es válido. Pide otra vista previa.", 400);
  }
  pendientes.delete(token as string);
  if (p.expira < ahora) {
    throw new ErrorApiLocal("token_caducado", `El token caducó (dura ${MINUTOS_VALIDEZ} minutos). Pide otra vista previa y vuelve a confirmar.`, 400);
  }
  return p.carga as T;
}

/** Solo para pruebas. */
export function olvidarTokens(): void {
  pendientes.clear();
}
