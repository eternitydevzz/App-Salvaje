// Metas del mes (diseño 2026-12-14-metas): cuánto lleva cada meta, qué parte del mes ha pasado, a dónde llega a este
// ritmo y su estado. Puro (se usa en el navegador). Las cifras del mes salen de resumenPeriodo (rendimiento.ts).
import { diaLocal } from "./crecimiento";
import { resumenPeriodo, type PubPeriodo } from "./rendimiento";
import type { LecturaGrafico } from "./metricas-graficos";

export const METRICAS_META = ["vistas", "interacciones", "engagement", "publicadas"] as const;
export type MetricaMeta = (typeof METRICAS_META)[number];
/** Meta de cada métrica; null = sin meta. Engagement en fracción 0–1. */
export type Metas = Record<MetricaMeta, number | null>;
/** Lo que lleva el mes; null = sin dato (nunca se muestra como 0). */
export type ActualMes = Record<MetricaMeta, number | null>;
export type EstadoMeta = "cumplida" | "en_ritmo" | "por_debajo" | "sin_dato";

export interface ProgresoMeta {
  metrica: MetricaMeta;
  meta: number;
  actual: number | null;
  /** actual / meta (puede pasar de 1). */
  fraccion: number | null;
  /** Parte del mes que ha pasado (día / días del mes). */
  mes: number;
  /** Lo que lleva a fin de mes si sigue igual; null en engagement (es una tasa) o sin dato. */
  proyeccion: number | null;
  estado: EstadoMeta;
}

/** Días del mes de un día `AAAA-MM-DD`. */
export function diasDelMes(dia: string): number {
  const [a, m] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

/** Lo que lleva el mes natural (del día 1 a hoy), con el mismo cálculo que Inicio · Rendimiento. */
export function actualMes(o: { lecturas: LecturaGrafico[]; publicaciones: PubPeriodo[] | null; hoy: string; diaDe?: (iso: string) => string }): ActualMes {
  const { actual } = resumenPeriodo({ ...o, diaDe: o.diaDe ?? diaLocal, dias: Number(o.hoy.slice(8, 10)) });
  return { vistas: actual.vistas, interacciones: actual.interacciones, engagement: actual.engagement, publicadas: actual.publicadas };
}

export function progresoMetas(metas: Metas, actual: ActualMes, hoy: string): ProgresoMeta[] {
  const dia = Number(hoy.slice(8, 10));
  const total = diasDelMes(hoy);
  return METRICAS_META.filter((k) => metas[k] !== null && (metas[k] as number) > 0).map((metrica) => {
    const meta = metas[metrica] as number;
    const a = actual[metrica];
    const mes = dia / total;
    if (a === null) return { metrica, meta, actual: null, fraccion: null, mes, proyeccion: null, estado: "sin_dato" as const };
    const fraccion = a / meta;
    const proyeccion = metrica === "engagement" ? null : Math.round((a / dia) * total);
    const estado: EstadoMeta = fraccion >= 1 ? "cumplida" : proyeccion !== null && proyeccion >= meta ? "en_ritmo" : "por_debajo";
    return { metrica, meta, actual: a, fraccion, mes, proyeccion, estado };
  });
}

export type CamposMetas = Record<MetricaMeta, string>;

/** Las metas como texto del formulario: vacío = sin meta; engagement en % con hasta 2 decimales (6,5 % → "6.5"). */
export function camposDeMetas(m: Metas): CamposMetas {
  const c = {} as CamposMetas;
  for (const k of METRICAS_META) {
    const v = m[k];
    c[k] = v === null ? "" : k === "engagement" ? String(Math.round(v * 10000) / 100) : String(v);
  }
  return c;
}

/**
 * El formulario como cuerpo de PUT /api/metas. Las cantidades admiten separadores de miles (punto, coma o espacio) y
 * deben ser enteras ≥ 1; el engagement es un % con coma o punto decimal, de más de 0 a 100, que se guarda con 2 decimales
 * (se valida ya redondeado: «0,001» quedaría en 0 y es un campo malo).
 */
export function cuerpoMetas(c: CamposMetas): { ok: true; cuerpo: Metas } | { ok: false; campo: MetricaMeta } {
  const cuerpo = {} as Metas;
  for (const k of METRICAS_META) {
    const texto = c[k].trim();
    if (!texto) {
      cuerpo[k] = null;
      continue;
    }
    if (k === "engagement") {
      const pct = /^\d+([.,]\d+)?$/.test(texto) ? Number(texto.replace(",", ".")) : NaN;
      const redondeado = Math.round(pct * 100) / 100;
      if (!(redondeado > 0 && redondeado <= 100)) return { ok: false, campo: k };
      cuerpo[k] = Math.round(redondeado * 100) / 10000;
    } else {
      const sinMiles = /^\d{1,3}([.,\s]\d{3})+$/.test(texto) ? texto.replace(/[.,\s]/g, "") : texto;
      const n = /^\d+$/.test(sinMiles) ? Number(sinMiles) : NaN;
      if (!(n >= 1)) return { ok: false, campo: k };
      cuerpo[k] = n;
    }
  }
  return { ok: true, cuerpo };
}
