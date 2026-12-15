// Crecimiento diario (diseño 2026-12-14-crecimiento-diario): vistas nuevas por día y tirón de 24 h, calculados desde las
// lecturas guardadas (cada una con los acumulados de su momento). Sin tabla nueva. Un null nunca cuenta como 0.
import type { ClaveGrafico, LecturaGrafico } from "./metricas-graficos";

export interface PuntoDia {
  /** Día local, «AAAA-MM-DD». */
  dia: string;
  vistas: number;
}
export interface PuntoDiaSerie {
  dia: string;
  /** null = ese día no hubo ninguna lectura (la app estuvo cerrada): hueco, no 0. */
  vistas: number | null;
}

const MS_HORA = 3_600_000;

/** Día local de este equipo como «AAAA-MM-DD». */
export function diaLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Suma días a una clave «AAAA-MM-DD» (aritmética en UTC: sin saltos de horario de verano). */
export function sumarDias(dia: string, n: number): string {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Id de la publicación → su `publicada_en` (ISO; null si aún no se publicó). Ver `vistasNuevasPorDia`. */
export type FechasPublicacion = ReadonlyMap<string, string | null>;

/** Las fechas de publicación de una lista, para pasarlas a las series. */
export function fechasDe(pubs: readonly { id: string; publicada_en: string | null }[]): FechasPublicacion {
  return new Map(pubs.map((p) => [p.id, p.publicada_en]));
}

/** En una pasada: la última lectura con dato de cada día, por publicación (ordenada por día). O(lecturas). */
export function fotosPorPublicacion(lecturas: readonly LecturaGrafico[], diaDe: (iso: string) => string = diaLocal, clave: ClaveGrafico = "vistas"): Map<string, PuntoDia[]> {
  const ultimas = new Map<string, Map<string, LecturaGrafico>>();
  for (const x of lecturas) {
    if (x[clave] === null) continue;
    const d = diaDe(x.leida_en);
    if (!d) continue;
    let porDia = ultimas.get(x.publicacion_id);
    if (!porDia) ultimas.set(x.publicacion_id, (porDia = new Map()));
    const previa = porDia.get(d);
    if (!previa || x.leida_en > previa.leida_en || (x.leida_en === previa.leida_en && x.id > previa.id)) porDia.set(d, x);
  }
  const fotos = new Map<string, PuntoDia[]>();
  for (const [pub, porDia] of ultimas) {
    fotos.set(pub, [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, x]) => ({ dia, vistas: x[clave] as number })));
  }
  return fotos;
}

/**
 * La última lectura con dato de cada día de un vídeo, del día más antiguo al más reciente. `clave`: la métrica (vistas por
 * defecto); el resultado la deja en `vistas` para que todas las series tengan la misma forma.
 */
export function fotoDiaria(lecturas: readonly LecturaGrafico[], publicacion_id: string, diaDe: (iso: string) => string = diaLocal, clave: ClaveGrafico = "vistas"): PuntoDia[] {
  return fotosPorPublicacion(lecturas.filter((x) => x.publicacion_id === publicacion_id), diaDe, clave).get(publicacion_id) ?? [];
}

/**
 * Vistas nuevas de cada día con foto: lo que sube sobre el máximo visto hasta entonces (una bajada pasajera de Zernio no
 * hace contar dos veces la vuelta a subir); nunca negativo.
 * La primera foto: si se pasa `diaPublicacion` (día local, o null si no se publicó), cuenta entera solo si es del día de
 * publicación o del siguiente; si no (un reel antiguo leído por primera vez), es solo la base y no sale. Sin pasarlo
 * (undefined: fecha desconocida), cuenta entera.
 */
export function vistasNuevasPorDia(fotos: readonly PuntoDia[], diaPublicacion?: string | null): PuntoDia[] {
  const res: PuntoDia[] = [];
  let maximo = 0;
  fotos.forEach((f, i) => {
    const base = i === 0 && diaPublicacion !== undefined && (diaPublicacion === null || f.dia > sumarDias(diaPublicacion, 1));
    if (!base) res.push({ dia: f.dia, vistas: Math.max(0, f.vistas - maximo) });
    maximo = Math.max(maximo, f.vistas);
  });
  return res;
}

/** Día local de publicación de `pub` según `fechas`: undefined si no se sabe (sin mapa o sin esa publicación). */
export function diaPublicacionDe(fechas: FechasPublicacion | undefined, pub: string, diaDe: (iso: string) => string = diaLocal): string | null | undefined {
  if (!fechas || !fechas.has(pub)) return undefined;
  const f = fechas.get(pub);
  return f ? diaDe(f) || null : null;
}

/** Lo ganado por cada publicación cada día (día → cantidad), con la regla de la primera foto de `vistasNuevasPorDia`. */
export function nuevasPorPublicacion(lecturas: readonly LecturaGrafico[], diaDe: (iso: string) => string = diaLocal, clave: ClaveGrafico = "vistas", fechas?: FechasPublicacion): Map<string, PuntoDia[]> {
  const res = new Map<string, PuntoDia[]>();
  for (const [pub, fotos] of fotosPorPublicacion(lecturas, diaDe, clave)) res.set(pub, vistasNuevasPorDia(fotos, diaPublicacionDe(fechas, pub, diaDe)));
  return res;
}

/**
 * Lo ganado por toda la cuenta cada día (vistas por defecto), los `dias` días que acaban en `hoy` (incluido). Con `fechas`,
 * un reel antiguo leído por primera vez no infla ese día (ver `vistasNuevasPorDia`).
 */
export function serieCuenta(lecturas: readonly LecturaGrafico[], hoy: string, dias: number, diaDe: (iso: string) => string = diaLocal, clave: ClaveGrafico = "vistas", fechas?: FechasPublicacion): PuntoDiaSerie[] {
  const suma = new Map<string, number>();
  for (const nuevas of nuevasPorPublicacion(lecturas, diaDe, clave, fechas).values()) {
    for (const p of nuevas) suma.set(p.dia, (suma.get(p.dia) ?? 0) + p.vistas);
  }
  return Array.from({ length: dias }, (_, i) => {
    const dia = sumarDias(hoy, i - dias + 1);
    return { dia, vistas: suma.get(dia) ?? null };
  });
}

/**
 * Vistas ganadas en las últimas 24 h: las de la última lectura menos las de la lectura más reciente de al menos 24 h antes
 * (`vistas_hace_24h`). Sin esa lectura: todas, si se publicó en las 24 h anteriores a la última lectura; si no, null.
 */
export function tiron24h(r: { vistas: number | null; leida_en: string | null; publicada_en: string | null; vistas_hace_24h: number | null }): number | null {
  if (r.vistas === null || !r.leida_en) return null;
  if (r.vistas_hace_24h !== null) return Math.max(0, r.vistas - r.vistas_hace_24h);
  const leida = Date.parse(r.leida_en);
  const publicada = r.publicada_en ? Date.parse(r.publicada_en) : NaN;
  return Number.isFinite(publicada) && leida - publicada < 24 * MS_HORA ? r.vistas : null;
}
