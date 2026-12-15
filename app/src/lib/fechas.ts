/** Fecha actual en ISO 8601 UTC sin milisegundos: 2026-12-08T21:42:10Z. */
export function ahoraIso(fecha: Date = new Date()): string {
  return fecha.toISOString().replace(/\.\d{3}Z$/, "Z");
}

/**
 * Zona horaria de la app (informe 17, punto 3). Las fechas se guardan en UTC (modelo de datos);
 * el mes de créditos y las fechas que se enseñan en los mensajes van en la hora de Mazatlán.
 */
export const ZONA_APP = "America/Mazatlan";

function partes(fecha: Date): Record<string, string> {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_APP, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  return Object.fromEntries(f.formatToParts(fecha).map((p) => [p.type, p.value]));
}

/** Mes en la hora de Mazatlán: «2026-12». */
export function mesLocal(fecha: Date): string {
  const p = partes(fecha);
  return `${p.year}-${p.month}`;
}

/** Fecha y hora para leer en un mensaje: «2031-05-04 11:30 (hora de Mazatlán)». */
export function fechaHoraLocal(fecha: Date, idioma: "es" | "en" = "es"): string {
  const p = partes(fecha);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} ${idioma === "en" ? "(Mazatlán time)" : "(hora de Mazatlán)"}`;
}
