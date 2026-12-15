// Inicio · Rendimiento (diseño 2026-12-14-inicio-rendimiento): KPI de un periodo de N días frente a los N anteriores,
// serie de vistas nuevas por día y lo mejor del periodo. Todo sale de las lecturas guardadas (crecimiento.ts). Puro.
import { diaLocal, fechasDe, nuevasPorPublicacion, serieCuenta, sumarDias, type PuntoDiaSerie } from "./crecimiento";
import type { ClaveGrafico, LecturaGrafico } from "./metricas-graficos";

export const PERIODOS = [7, 14, 30, 90] as const;
export type Periodo = (typeof PERIODOS)[number];
const INTERACCIONES: ClaveGrafico[] = ["likes", "comentarios", "compartidos", "guardados"];
const MAX_MEJORES = 3;

export interface PubPeriodo {
  id: string;
  estado: string;
  version_id: string | null;
  publicada_en: string | null;
}
export interface KpisPeriodo {
  vistas: number | null;
  interacciones: number | null;
  /** Fracción 0–1. */
  engagement: number | null;
  /** null si no se pudieron leer las publicaciones (nunca 0 por falta de dato). */
  publicadas: number | null;
}
export interface ResumenPeriodo {
  actual: KpisPeriodo;
  anterior: KpisPeriodo;
  cambio: { vistas: number | null; interacciones: number | null; engagement: number | null; publicadas: number | null };
  /** Vistas nuevas por día del periodo actual (null = día sin lecturas). */
  serie: PuntoDiaSerie[];
  /** Valores por día del periodo actual para las mini gráficas de los KPI (null = día sin dato, nunca 0). */
  tendencias: { vistas: (number | null)[]; interacciones: (number | null)[]; engagement: (number | null)[] };
  mejores: { publicacion_id: string; vistas: number }[];
}

/** (actual − anterior) / anterior; null si falta alguno o el anterior es 0. */
export function cambio(actual: number | null, anterior: number | null): number | null {
  if (actual === null || anterior === null || anterior === 0) return null;
  return (actual - anterior) / anterior;
}

/** Suma de los días con dato; null si ninguno lo tiene. */
function suma(serie: PuntoDiaSerie[]): number | null {
  const con = serie.filter((p) => p.vistas !== null);
  return con.length ? con.reduce((s, p) => s + (p.vistas as number), 0) : null;
}

/**
 * `publicaciones` null = no se pudieron leer: «publicadas» sale null y las series no saben las fechas de publicación (la
 * primera lectura de cada reel cuenta entera). Con ellas, un reel antiguo leído por primera vez no infla ese día.
 */
export function resumenPeriodo(o: { lecturas: LecturaGrafico[]; publicaciones: PubPeriodo[] | null; hoy: string; dias: number; diaDe?: (iso: string) => string }): ResumenPeriodo {
  const { lecturas, publicaciones, hoy, dias } = o;
  const diaDe = o.diaDe ?? diaLocal;
  const inicio = sumarDias(hoy, -dias + 1);
  const inicioAnterior = sumarDias(hoy, -2 * dias + 1);
  // Una serie de 2N días: la primera mitad es el periodo anterior y la segunda, el actual.
  const fechas = publicaciones ? fechasDe(publicaciones) : undefined;
  const doble = (clave: ClaveGrafico) => serieCuenta(lecturas, hoy, 2 * dias, diaDe, clave, fechas);
  const vistas = doble("vistas");
  const inter = INTERACCIONES.map(doble);

  const kpis = (desde: number, hasta: number, diaInicio: string, diaFin: string): KpisPeriodo => {
    const v = suma(vistas.slice(desde, hasta));
    const partes = inter.map((s) => suma(s.slice(desde, hasta))).filter((n): n is number => n !== null);
    const i = partes.length ? partes.reduce((a, b) => a + b, 0) : null;
    const publicadas = publicaciones === null ? null : publicaciones.filter((p) => {
      if (p.estado !== "publicada" || !p.version_id || !p.publicada_en) return false;
      const d = diaDe(p.publicada_en);
      return d >= diaInicio && d <= diaFin;
    }).length;
    return { vistas: v, interacciones: i, engagement: v && i !== null ? i / v : null, publicadas };
  };
  const actual = kpis(dias, 2 * dias, inicio, hoy);
  const tVistas = vistas.slice(dias).map((p) => p.vistas);
  const tInter = vistas.slice(dias).map((_, j) => {
    const partes = inter.map((s) => s[dias + j].vistas).filter((n): n is number => n !== null);
    return partes.length ? partes.reduce((a, b) => a + b, 0) : null;
  });
  const anterior = kpis(0, dias, inicioAnterior, sumarDias(inicio, -1));

  const mejores = [...nuevasPorPublicacion(lecturas, diaDe, "vistas", fechas)]
    .map(([publicacion_id, nuevas]) => ({
      publicacion_id,
      vistas: nuevas.filter((p) => p.dia >= inicio && p.dia <= hoy).reduce((s, p) => s + p.vistas, 0),
    }))
    .filter((x) => x.vistas > 0)
    .sort((a, b) => b.vistas - a.vistas || a.publicacion_id.localeCompare(b.publicacion_id))
    .slice(0, MAX_MEJORES);

  return {
    actual,
    anterior,
    cambio: {
      vistas: cambio(actual.vistas, anterior.vistas),
      interacciones: cambio(actual.interacciones, anterior.interacciones),
      engagement: cambio(actual.engagement, anterior.engagement),
      publicadas: cambio(actual.publicadas, anterior.publicadas),
    },
    serie: vistas.slice(dias),
    tendencias: { vistas: tVistas, interacciones: tInter, engagement: tVistas.map((v, j) => (v && tInter[j] !== null ? (tInter[j] as number) / v : null)) },
    mejores,
  };
}
