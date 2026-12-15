// Límite de intentos al entrar y al recuperar la cuenta (regla 40, informe 17, punto 6).
// Los fallos se cuentan en memoria, por email (en minúsculas) y por ruta: con 5 fallos en 15 minutos
// la ruta responde 429 `demasiados_intentos` sin comprobar la contraseña. Un acierto pone a cero el contador de ese email.
import { ok } from "./api";

export const MAX_FALLOS = 5;
export const VENTANA_MS = 15 * 60 * 1000;

export type RutaIntentos = "entrar" | "recuperar";

let reloj: () => number = () => Date.now();
const fallos = new Map<string, number[]>();

function clave(ruta: RutaIntentos, email: string): string {
  return `${ruta}:${email.trim().toLowerCase()}`;
}

/** Fallos que siguen dentro de la ventana (y limpia los viejos). */
function vigentes(ruta: RutaIntentos, email: string): number[] {
  const k = clave(ruta, email);
  const desde = reloj() - VENTANA_MS;
  const lista = (fallos.get(k) ?? []).filter((t) => t > desde);
  if (lista.length) fallos.set(k, lista);
  else fallos.delete(k);
  return lista;
}

/** Segundos que faltan para poder volver a intentarlo, o null si no está bloqueado. */
export function bloqueado(ruta: RutaIntentos, email: string): number | null {
  const lista = vigentes(ruta, email);
  if (lista.length < MAX_FALLOS) return null;
  // Se libera un hueco cuando el fallo que hace de quinto empezando por el final sale de la ventana.
  const libre = lista[lista.length - MAX_FALLOS] + VENTANA_MS;
  return Math.max(1, Math.ceil((libre - reloj()) / 1000));
}

export function anotarFallo(ruta: RutaIntentos, email: string): void {
  const lista = vigentes(ruta, email);
  lista.push(reloj());
  fallos.set(clave(ruta, email), lista);
}

/** Un acierto pone a cero el contador de ese email (en las dos rutas). */
export function anotarAcierto(email: string): void {
  for (const ruta of ["entrar", "recuperar"] as const) fallos.delete(clave(ruta, email));
}

/** Respuesta 429 con el mensaje en español, `mensaje_en` y `reintentar_en_s`. */
export function respuestaDemasiadosIntentos(reintentar_en_s: number): Response {
  const minutos = Math.max(1, Math.ceil(reintentar_en_s / 60));
  const mensaje = `Demasiados intentos. Vuelve a probar dentro de ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`;
  const mensaje_en = `Too many attempts. Try again in ${minutos} ${minutos === 1 ? "minute" : "minutes"}.`;
  return ok({ error: { codigo: "demasiados_intentos", mensaje, mensaje_en, reintentar_en_s } }, 429, {
    "retry-after": String(reintentar_en_s),
  });
}

/** Solo para pruebas: reloj inyectado. */
export function fijarRelojIntentos(f: () => number): void {
  reloj = f;
}

/** Solo para pruebas: olvida los fallos y vuelve al reloj de verdad. */
export function reiniciarIntentos(): void {
  fallos.clear();
  reloj = () => Date.now();
}
