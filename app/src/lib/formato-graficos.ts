// Formatos comunes de las gráficas y tarjetas de métricas (auditoría 14-dic: estaban copiados en 6 componentes).
// Números con separador de miles también en 4 cifras («8.121»), como Inicio y la maqueta. null → «—», nunca 0.

export const localDe = (idioma: string) => (idioma === "en" ? "en-GB" : "es-ES");

/** Estilo de las marcas de los ejes de recharts (token de Maestria: claro y oscuro salen solos). */
export const EJE = { fill: "var(--texto-3)", fontSize: 11 } as const;

const cache = new Map<string, Intl.NumberFormat>();
function formato(idioma: string, opciones: Intl.NumberFormatOptions): Intl.NumberFormat {
  const clave = `${idioma}|${JSON.stringify(opciones)}`;
  let f = cache.get(clave);
  if (!f) cache.set(clave, (f = new Intl.NumberFormat(localDe(idioma), opciones)));
  return f;
}

/** «117.775», «8.121»; null o no finito → «—». Redondea a entero. */
export function numero(n: number | null | undefined, idioma: string): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return formato(idioma, { maximumFractionDigits: 0, useGrouping: "always" } as Intl.NumberFormatOptions).format(n);
}

/** «2,2 mil», «1,4 M» (ejes). Conserva el decimal: marcas pequeñas como 0,5 / 1 / 1,5 no deben repetirse. */
export function compacto(n: number, idioma: string): string {
  return formato(idioma, { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

/** Recuentos (vistas, medias de vistas): «400», «762» sin decimales por debajo de mil; «14,9 mil», «1,4 M» desde mil.
 *  Redondea antes de formatear (999,5 → «1 mil»); null o no finito → «—», nunca 0. */
export function conteoCompacto(n: number | null | undefined, idioma: string): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return compacto(Math.round(n) || 0, idioma); // `|| 0`: -0 saldría «-0»
}

/** Fracción 0–1 → «10,1 %»; con miles también en 4 cifras («1.879,7 %»). */
export function porcentaje(f: number, idioma: string, decimales = 1): string {
  return formato(idioma, { style: "percent", maximumFractionDigits: decimales, useGrouping: "always" } as Intl.NumberFormatOptions).format(f);
}

export const recortar = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Fecha corta de una clave «AAAA-MM-DD» («13 dic»), sin pasar por la zona horaria. */
export function diaCorto(dia: string, idioma: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d)).toLocaleDateString(localDe(idioma), { day: "numeric", month: "short", timeZone: "UTC" });
}
