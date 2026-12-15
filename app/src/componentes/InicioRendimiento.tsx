"use client";
// Inicio · Rendimiento (diseño 2026-12-14-inicio-rendimiento), inspirado en el Dashboard de Arko: periodo de 7/14/30/90
// días, 4 KPI frente al periodo anterior, área de vistas nuevas por día y lo mejor del periodo. Recupera el «gráfico de
// 14 días» de la maqueta v1. Los días sin lectura son hueco, no 0.
import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarCheck, ChartColumn, Eye, Film, Heart } from "lucide-react";
import { useIdioma } from "./Idioma";
import { Kpi } from "./CMetricas";
import { PosterReel } from "./PosterReel";
import { formatoMetrica } from "@/lib/publicar-ui";
import { diaLocal, type PuntoDiaSerie } from "@/lib/crecimiento";
import { PERIODOS, resumenPeriodo, type Periodo, type PubPeriodo } from "@/lib/rendimiento";
import type { LecturaGrafico } from "@/lib/metricas-graficos";
import type { ReelLista } from "@/lib/reels-calculos";
import type { ClaveTexto } from "@/i18n/textos";
import { compacto, diaCorto, EJE, numero, porcentaje } from "@/lib/formato-graficos";

type Traducir = (clave: ClaveTexto, vars?: Record<string, string | number>) => string;

/** Valores absolutos de una KPI: si el periodo anterior fue 0 no hay %, pero sí diferencia («+3»). */
type Absolutos = { actual: number | null; anterior: number | null };
const desdeCero = (a?: Absolutos): a is { actual: number; anterior: 0 } => a?.anterior === 0 && a.actual !== null;

/**
 * Nota de una KPI: «↑ 12,5 % vs los 7 días anteriores», «↓ …», «igual que…» o «sin datos del periodo anterior». Con
 * `abs` y un periodo anterior a 0, la diferencia en número: «↑ +3 vs los 7 días anteriores».
 */
export function textoCambio(c: number | null, dias: number, t: Traducir, idioma: string, abs?: Absolutos): string {
  if (c === null && desdeCero(abs)) {
    return abs.actual === 0 ? t("ini.igual", { n: dias }) : t("ini.sube", { pct: `+${numero(abs.actual, idioma)}`, n: dias });
  }
  if (c === null) return t("ini.sin_anterior");
  if (Math.abs(c) < 0.0005) return t("ini.igual", { n: dias });
  return t(c > 0 ? "ini.sube" : "ini.baja", { pct: porcentaje(Math.abs(c), idioma), n: dias });
}
const tonoDe = (c: number | null, abs?: Absolutos): "ok" | "mal" | undefined =>
  c === null ? (desdeCero(abs) && abs.actual > 0 ? "ok" : undefined) : Math.abs(c) < 0.0005 ? undefined : c > 0 ? "ok" : "mal";

export function Rendimiento({ lecturas, publicaciones, reels, hoy, diaDe = diaLocal }: { lecturas: LecturaGrafico[]; publicaciones: PubPeriodo[] | null; reels: ReelLista[] | null; hoy: string; diaDe?: (iso: string) => string }) {
  const { t, idioma } = useIdioma();
  const [dias, setDias] = useState<Periodo>(14);
  const idGrad = `grad-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const r = useMemo(() => resumenPeriodo({ lecturas, publicaciones, hoy, dias, diaDe }), [lecturas, publicaciones, hoy, dias, diaDe]);
  const num = (n: number | null) => numero(n, idioma);
  const porId = new Map((reels ?? []).map((x) => [x.id, x]));
  const conDato = r.serie.filter((p) => p.vistas !== null);
  const total = conDato.reduce((s, p) => s + (p.vistas as number), 0);

  return (
    <section className="flex flex-col gap-4" aria-labelledby="inicio-rendimiento">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[min(100%,16rem)] flex-1">
          <h2 id="inicio-rendimiento" className="titulo-seccion">{t("ini.rend_titulo")}</h2>
          <p className="sub">{t("ini.rend_sub")}</p>
        </div>
        <div className="pestanas" role="group" aria-label={t("ini.periodo")}>
          {PERIODOS.map((n) => (
            <button key={n} type="button" aria-pressed={n === dias} className={n === dias ? "on" : undefined} onClick={() => setDias(n)}>{t("ini.periodo_n", { n })}</button>
          ))}
        </div>
      </div>

      <div className="rejilla g4">
        <Kpi icono={Eye} rotulo={t("ini.kpi_vistas")} valor={num(r.actual.vistas)} nota={textoCambio(r.cambio.vistas, dias, t, idioma, { actual: r.actual.vistas, anterior: r.anterior.vistas })} tono={tonoDe(r.cambio.vistas, { actual: r.actual.vistas, anterior: r.anterior.vistas })} tendencia={r.tendencias.vistas} />
        <Kpi icono={Heart} rotulo={t("ini.kpi_inter")} valor={num(r.actual.interacciones)} nota={textoCambio(r.cambio.interacciones, dias, t, idioma, { actual: r.actual.interacciones, anterior: r.anterior.interacciones })} tono={tonoDe(r.cambio.interacciones, { actual: r.actual.interacciones, anterior: r.anterior.interacciones })} tendencia={r.tendencias.interacciones} />
        <Kpi icono={ChartColumn} rotulo={t("ini.kpi_eng")} valor={r.actual.engagement === null ? "—" : porcentaje(r.actual.engagement, idioma)} nota={textoCambio(r.cambio.engagement, dias, t, idioma)} tono={tonoDe(r.cambio.engagement)} tendencia={r.tendencias.engagement} />
        <Kpi icono={CalendarCheck} rotulo={t("ini.kpi_pub")} valor={num(r.actual.publicadas)} nota={textoCambio(r.cambio.publicadas, dias, t, idioma, { actual: r.actual.publicadas, anterior: r.anterior.publicadas })} tono={tonoDe(r.cambio.publicadas, { actual: r.actual.publicadas, anterior: r.anterior.publicadas })} />
      </div>

      <div className="rejilla [grid-template-columns:minmax(0,2fr)_minmax(0,1fr)] max-[1000px]:[grid-template-columns:minmax(0,1fr)]">
        <div className="vidrio tarjeta" role="region" aria-labelledby="inicio-graf-dia">
          <h3 id="inicio-graf-dia" className="text-base font-bold">{t("ini.graf_titulo")}</h3>
          {conDato.length === 0 ? (
            <p className="vacio !py-8">{t("ini.graf_vacio")}</p>
          ) : (
            <div className="mt-4 h-[220px]" role="img" aria-label={t("ini.graf_aria", { n: dias, total: num(total) })}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={r.serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id={idGrad} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primario)" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="var(--primario)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--borde)" />
                  <XAxis dataKey="dia" tickFormatter={(d: string) => diaCorto(d, idioma)} axisLine={false} tickLine={false} tick={EJE} minTickGap={20} />
                  <YAxis tickFormatter={(n: number) => compacto(n, idioma)} axisLine={false} tickLine={false} tick={EJE} width={44} />
                  <Tooltip
                    cursor={{ stroke: "var(--borde-fuerte)" }}
                    content={({ active, payload }) => {
                      const p = active ? (payload?.[0]?.payload as PuntoDiaSerie | undefined) : undefined;
                      if (!p || p.vistas === null) return null;
                      return (
                        <div className="vidrio rounded-xl border border-[var(--borde)] px-3 py-2 text-[12px]">
                          <p className="font-semibold">{diaCorto(p.dia, idioma)}</p>
                          <p className="flex justify-between gap-4"><span className="text-[var(--texto-2)]">{t("c.met_col_vistas")}</span><b className="tabular-nums">{num(p.vistas)}</b></p>
                        </div>
                      );
                    }}
                  />
                  <Area type="monotone" dataKey="vistas" connectNulls={false} stroke="var(--primario)" strokeWidth={2} fill={`url(#${idGrad})`} dot={false} activeDot={{ r: 4, strokeWidth: 0, fill: "var(--primario)" }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="vidrio tarjeta flex flex-col" role="region" aria-labelledby="inicio-mejores">
          <h3 id="inicio-mejores" className="text-base font-bold">{t("ini.mejores")}</h3>
          {r.mejores.length === 0 ? (
            <p className="vacio !py-8">{t("ini.mejores_vacio")}</p>
          ) : (
            <ol className="mt-3 flex flex-col gap-3">
              {r.mejores.map((m, i) => {
                const reel = porId.get(m.publicacion_id);
                return (
                  <li key={m.publicacion_id} className="flex items-center gap-3">
                    <span className="w-4 flex-none text-center text-[12px] font-bold text-[var(--texto-3)]">{i + 1}</span>
                    <PosterReel versionId={reel?.version_id ?? null} className="h-[56px] w-[32px] rounded-md" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[13px] font-semibold [overflow-wrap:anywhere]">{reel?.gancho ?? <span className="sub">{t("rl.sin_gancho")}</span>}</p>
                      <p className="sub text-[12px]">{t("ini.mas_vistas", { n: num(m.vistas) })}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          <Link href="/reels" className="btn btn-borde btn-peq mt-4 self-start"><Film />{t("ini.ver_reels")}</Link>
        </div>
      </div>
    </section>
  );
}
