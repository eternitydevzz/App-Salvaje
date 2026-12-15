"use client";
// Métricas: las gráficas de Arko que faltaban (diseño 2026-12-14-metricas-todas-las-graficas), con el branding de Maestria
// (tokens de globals.css, vidrio y tooltip de la app; claro y oscuro salen solos). Interacciones por día, composición,
// mejor día, tendencia de reel en reel, día a día de un reel y el reel frente a tu media. Lo que pide Meta, con candado.
import { useId, useMemo, useState } from "react";
import {
  Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, PolarAngleAxis, PolarGrid, Radar, RadarChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { CalendarRange, ChartPie, Layers, Lock, Radar as IconoRadar, TrendingUp, Video } from "lucide-react";
import { useIdioma } from "./Idioma";
import { CajaTooltip } from "./CGraficosMetricas";
import { diaLocal, type FechasPublicacion } from "@/lib/crecimiento";
import { ultimaPorVideo, videoPorDefecto, type LecturaGrafico } from "@/lib/metricas-graficos";
import { CLAVES_INTERACCION, composicion, diaADiaReel, interaccionesPorDia, porDiaSemana, reelVsMedia, tendenciaReels, type ClaveInteraccion, type PuntoInteracciones } from "@/lib/metricas-mas";
import type { ClaveTexto } from "@/i18n/textos";
import { compacto, diaCorto, EJE, numero, porcentaje, recortar } from "@/lib/formato-graficos";

/** Colores de Maestria para cada tipo (mismos en todas las gráficas). */
export const COLOR: Record<ClaveInteraccion | "vistas", string> = {
  vistas: "var(--primario)",
  likes: "var(--primario-2)",
  comentarios: "var(--morado)",
  compartidos: "var(--ok)",
  guardados: "var(--oro)",
};
const ROTULO: Record<ClaveInteraccion | "vistas", ClaveTexto> = {
  vistas: "c.met_col_vistas",
  likes: "c.met_col_likes",
  comentarios: "c.met_col_comentarios",
  compartidos: "c.met_col_compartidos",
  guardados: "c.met_col_guardados",
};
const DIAS_KEYS: ClaveTexto[] = ["f5.mas_lun", "f5.mas_mar", "f5.mas_mie", "f5.mas_jue", "f5.mas_vie", "f5.mas_sab", "f5.mas_dom"];
const DIAS_SERIE = 30;

function Cabecera({ id, icono: Icono, titulo, sub }: { id: string; icono: typeof Layers; titulo: string; sub: string }) {
  return (
    <>
      <h2 id={id} className="flex items-center gap-2 text-base font-bold"><Icono className="i14" />{titulo}</h2>
      <p className="sub mt-1">{sub}</p>
    </>
  );
}

function Leyenda({ claves }: { claves: (ClaveInteraccion | "vistas")[] }) {
  const { t } = useIdioma();
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[var(--texto-2)]" aria-hidden="true">
      {claves.map((k) => (
        <li key={k} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR[k] }} />{t(ROTULO[k])}</li>
      ))}
    </ul>
  );
}

/** 1 · Interacciones nuevas por día, apiladas por tipo (30 días). */
export function InteraccionesPorDia({ lecturas, hoy, fechas, diaDe = diaLocal }: { lecturas: LecturaGrafico[]; hoy: string; fechas?: FechasPublicacion; diaDe?: (iso: string) => string }) {
  const { t, idioma } = useIdioma();
  const serie = useMemo(() => interaccionesPorDia(lecturas, hoy, DIAS_SERIE, diaDe, fechas), [lecturas, hoy, diaDe, fechas]);
  const total = serie.reduce((s, p) => s + CLAVES_INTERACCION.reduce((a, k) => a + (p[k] ?? 0), 0), 0);
  const conDato = serie.some((p) => CLAVES_INTERACCION.some((k) => p[k] !== null));
  const num = (n: number) => numero(n, idioma);
  return (
    <div className="vidrio tarjeta" role="region" aria-labelledby="titulo-mas-inter">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1"><Cabecera id="titulo-mas-inter" icono={Layers} titulo={t("f5.mas_inter_titulo")} sub={t("f5.mas_inter_sub")} /></div>
        {conDato && <p className="text-right"><b className="block text-[22px] font-bold tabular-nums">{num(total)}</b><small className="sub">{t("f5.dia_total")}</small></p>}
      </div>
      {!conDato ? (
        <p className="vacio !py-8">{t("f5.dia_vacio")}</p>
      ) : (
        <>
          <div className="mt-4 h-[200px]" role="img" aria-label={t("f5.mas_inter_aria", { total: num(total), dias: DIAS_SERIE })}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap={3}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--borde)" />
                <XAxis dataKey="dia" tickFormatter={(d: string) => diaCorto(d, idioma)} axisLine={false} tickLine={false} tick={EJE} minTickGap={16} />
                <YAxis tickFormatter={(n: number) => compacto(n, idioma)} axisLine={false} tickLine={false} tick={EJE} width={44} />
                <Tooltip
                  cursor={{ fill: "var(--panel-2)" }}
                  content={({ active, payload }) => {
                    const p = active ? (payload?.[0]?.payload as PuntoInteracciones | undefined) : undefined;
                    if (!p || CLAVES_INTERACCION.every((k) => p[k] === null)) return null;
                    return <CajaTooltip titulo={diaCorto(p.dia, idioma)} filas={CLAVES_INTERACCION.filter((k) => p[k] !== null).map((k) => [t(ROTULO[k]), num(p[k] as number)] as [string, string])} />;
                  }}
                />
                {CLAVES_INTERACCION.map((k, i) => (
                  <Bar key={k} dataKey={k} stackId="i" fill={COLOR[k]} maxBarSize={28} radius={i === CLAVES_INTERACCION.length - 1 ? [4, 4, 0, 0] : undefined} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <Leyenda claves={[...CLAVES_INTERACCION]} />
        </>
      )}
    </div>
  );
}

/** 2 · Composición de las interacciones: dona + barras con su %. */
export function Composicion({ lecturas }: { lecturas: LecturaGrafico[] }) {
  const { t, idioma } = useIdioma();
  const partes = composicion(lecturas);
  const num = (n: number) => numero(n, idioma);
  return (
    <div className="vidrio tarjeta" role="region" aria-labelledby="titulo-mas-comp">
      <Cabecera id="titulo-mas-comp" icono={ChartPie} titulo={t("f5.mas_comp_titulo")} sub={t("f5.mas_comp_sub")} />
      {partes.length === 0 ? (
        <p className="vacio !py-8">{t("f5.mas_comp_vacio")}</p>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-5">
          <div className="h-[150px] w-[150px] shrink-0" role="img" aria-label={t("f5.mas_comp_aria", { lista: partes.map((p) => `${t(ROTULO[p.clave])} ${porcentaje(p.fraccion, idioma)}`).join(", ") })}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={partes} dataKey="valor" nameKey="clave" innerRadius={46} outerRadius={70} paddingAngle={2} strokeWidth={0} isAnimationActive={false}>
                  {partes.map((p) => <Cell key={p.clave} fill={COLOR[p.clave]} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="flex min-w-[min(100%,14rem)] flex-1 flex-col gap-2.5">
            {partes.map((p) => (
              <li key={p.clave}>
                <p className="flex justify-between gap-2 text-[13px]"><span className="inline-flex items-center gap-1.5 font-semibold"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR[p.clave] }} />{t(ROTULO[p.clave])}</span><span className="tabular-nums text-[var(--texto-2)]">{num(p.valor)} · {porcentaje(p.fraccion, idioma)}</span></p>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--panel-2)]"><div className="h-full rounded-full" style={{ width: `${p.fraccion * 100}%`, background: COLOR[p.clave] }} /></div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** 3 · Mejor día para publicar: radar de vistas medias por día de publicación. */
export function MejorDia({ lecturas, pubs, local: horaDe }: { lecturas: LecturaGrafico[]; pubs: { id: string; publicada_en: string | null }[]; local?: (iso: string) => { dia: number; hora: number } | null }) {
  const { t, idioma } = useIdioma();
  // Solo los días con reels: un día sin publicar no es «0 vistas» (se nombra aparte, debajo).
  const dias = porDiaSemana(lecturas, pubs, horaDe).map((d) => ({ ...d, nombre: t(DIAS_KEYS[d.dia]) }));
  const conDato = dias.filter((d) => d.media !== null).map((d) => ({ ...d, valor: d.media as number }));
  const sinReels = dias.filter((d) => d.media === null).map((d) => d.nombre);
  const mejor = conDato.length ? conDato.reduce((a, b) => ((b.media as number) > (a.media as number) ? b : a)) : null;
  const num = (n: number) => numero(n, idioma);
  return (
    <div className="vidrio tarjeta" role="region" aria-labelledby="titulo-mas-dia">
      <Cabecera id="titulo-mas-dia" icono={IconoRadar} titulo={t("f5.mas_dia_titulo")} sub={t("f5.mas_dia_sub")} />
      {conDato.length < 2 ? (
        <p className="vacio !py-8">{t("f5.mas_dia_pocos")}</p>
      ) : (
        <>
          {/* Con 2 días el radar sería una raya: entonces basta la frase. */}
          {conDato.length >= 3 && (
            <div className="mt-2 h-[220px]" role="img" aria-label={t("f5.mas_dia_aria", { dia: mejor!.nombre, n: num(mejor!.media as number) })}>
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={conDato} outerRadius="72%">
                  <PolarGrid stroke="var(--borde-fuerte)" />
                  <PolarAngleAxis dataKey="nombre" tick={EJE} />
                  <Tooltip
                    content={({ active, payload }) => {
                      const d = active ? (payload?.[0]?.payload as (typeof conDato)[number] | undefined) : undefined;
                      if (!d) return null;
                      return <CajaTooltip titulo={d.nombre} filas={[[t("f5.mas_dia_media"), d.media === null ? "—" : num(d.media)], [t("f5.mas_dia_n"), String(d.n)]]} />;
                    }}
                  />
                  <Radar dataKey="valor" stroke="var(--primario)" strokeWidth={2} fill="var(--primario)" fillOpacity={0.22} isAnimationActive={false} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          )}
          <p className={`sub text-center ${conDato.length >= 3 ? "" : "mt-6"}`}>{t("f5.mas_dia_mejor", { dia: mejor!.nombre, n: num(mejor!.media as number) })}</p>
          {sinReels.length > 0 && <p className="sub mt-1 text-center text-[12px]">{t("f5.mas_dia_sin", { dias: sinReels.join(", ") })}</p>}
        </>
      )}
    </div>
  );
}

/** 4 · Tendencia de reel en reel: vistas de cada reel en orden de publicación y la media de los 3 últimos. */
export function TendenciaReels({ lecturas, pubs, nombre, corto }: { lecturas: LecturaGrafico[]; pubs: { id: string; publicada_en: string | null }[]; nombre: (id: string) => string; corto: (id: string) => string }) {
  const { t, idioma } = useIdioma();
  const idGrad = `grad-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const serie = tendenciaReels(lecturas, pubs).map((x, i) => ({ ...x, i: i + 1, corto: corto(x.publicacion_id) }));
  const num = (n: number) => numero(n, idioma);
  return (
    <div className="vidrio tarjeta" role="region" aria-labelledby="titulo-mas-tend">
      <Cabecera id="titulo-mas-tend" icono={TrendingUp} titulo={t("f5.mas_tend_titulo")} sub={t("f5.mas_tend_sub")} />
      {serie.length < 2 ? (
        <p className="vacio !py-8">{t("f5.graf_pocos")}</p>
      ) : (
        <>
          <div className="mt-4 h-[220px]" role="img" aria-label={t("f5.mas_tend_aria", { n: serie.length, primero: num(serie[0].vistas), ultimo: num(serie[serie.length - 1].vistas) })}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id={idGrad} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primario)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="var(--primario)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--borde)" />
                <XAxis dataKey="corto" axisLine={false} tickLine={false} tick={EJE} minTickGap={16} tickFormatter={(s: string) => recortar(s.split(",")[0], 10)} />
                <YAxis tickFormatter={(n: number) => compacto(n, idioma)} axisLine={false} tickLine={false} tick={EJE} width={44} />
                <Tooltip
                  cursor={{ stroke: "var(--borde-fuerte)" }}
                  content={({ active, payload }) => {
                    const p = active ? (payload?.[0]?.payload as (typeof serie)[number] | undefined) : undefined;
                    return p ? <CajaTooltip titulo={nombre(p.publicacion_id)} filas={[[t("c.met_col_vistas"), num(p.vistas)], [t("f5.mas_tend_media"), num(p.media3)]]} /> : null;
                  }}
                />
                <Area type="monotone" dataKey="vistas" stroke="var(--primario)" strokeWidth={2} fill={`url(#${idGrad})`} dot={{ r: 3, strokeWidth: 0, fill: "var(--primario)" }} isAnimationActive={false} />
                <Line type="monotone" dataKey="media3" stroke="var(--oro)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 text-[12px] text-[var(--texto-2)]" aria-hidden="true">
            <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--primario)]" />{t("c.met_col_vistas")}</li>
            <li className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[var(--oro)]" />{t("f5.mas_tend_media")}</li>
          </ul>
        </>
      )}
    </div>
  );
}

/** 5 y 6 · Un reel: día a día (vistas nuevas + interacciones nuevas) y frente a tu media. */
export function DetalleReel({ lecturas, nombre, fechas, diaDe = diaLocal }: { lecturas: LecturaGrafico[]; nombre: (id: string) => string; fechas?: FechasPublicacion; diaDe?: (iso: string) => string }) {
  const { t, idioma } = useIdioma();
  const [elegido, setElegido] = useState<string | null>(null);
  const idGrad = `grad-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const videos = ultimaPorVideo(lecturas).sort((a, b) => (b.vistas ?? -1) - (a.vistas ?? -1)).map((x) => x.publicacion_id);
  const video = elegido && videos.includes(elegido) ? elegido : (videoPorDefecto(lecturas) as string);
  const dias = useMemo(() => diaADiaReel(lecturas, video, diaDe, fechas), [lecturas, video, diaDe, fechas]);
  const vs = reelVsMedia(lecturas, video);
  const vistasVs = vs.find((x) => x.clave === "vistas")!;
  const barras = vs.filter((x) => x.clave !== "vistas" && (x.reel !== null || x.media !== null)).map((x) => ({ ...x, nombre: t(ROTULO[x.clave as ClaveInteraccion]) }));
  const num = (n: number) => numero(n, idioma);
  return (
    <div className="vidrio tarjeta" role="region" aria-labelledby="titulo-mas-reel">
      <Cabecera id="titulo-mas-reel" icono={Video} titulo={t("f5.mas_reel_titulo")} sub={t("f5.mas_reel_sub")} />
      <label className="mt-3 flex min-w-0 flex-col gap-1">
        <span className="text-[12px] font-semibold text-[var(--texto-2)]">{t("f5.graf_video")}</span>
        <select className="w-full" value={video} onChange={(e) => setElegido(e.target.value)}>
          {videos.map((id) => <option key={id} value={id}>{nombre(id)}</option>)}
        </select>
      </label>
      <div className="rejilla g2 mt-4">
        <div>
          <h3 className="flex items-center gap-2 text-[14px] font-bold"><CalendarRange className="i14" />{t("f5.mas_reel_dia")}</h3>
          {dias.length === 0 ? (
            <p className="vacio !py-8">{t("f5.graf_pocos")}</p>
          ) : (
            <div className="mt-3 h-[220px]" role="img" aria-label={t("f5.mas_reel_dia_aria", { video: nombre(video), n: dias.length })}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dias} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id={idGrad} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primario)" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="var(--primario)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--borde)" />
                  <XAxis dataKey="dia" tickFormatter={(d: string) => diaCorto(d, idioma)} axisLine={false} tickLine={false} tick={EJE} minTickGap={16} />
                  <YAxis yAxisId="v" tickFormatter={(n: number) => compacto(n, idioma)} axisLine={false} tickLine={false} tick={EJE} width={56} />
                  <YAxis yAxisId="i" orientation="right" tickFormatter={(n: number) => compacto(n, idioma)} axisLine={false} tickLine={false} tick={EJE} width={52} />
                  <Tooltip
                    cursor={{ fill: "var(--panel-2)" }}
                    content={({ active, payload }) => {
                      const p = active ? (payload?.[0]?.payload as (typeof dias)[number] | undefined) : undefined;
                      if (!p) return null;
                      return <CajaTooltip titulo={diaCorto(p.dia, idioma)} filas={[[t("f5.mas_vistas_nuevas"), p.vistas === null ? "—" : num(p.vistas)], [t("f5.mas_inter_nuevas"), p.interacciones === null ? "—" : num(p.interacciones)]]} />;
                    }}
                  />
                  <Bar yAxisId="i" dataKey="interacciones" fill="var(--morado)" fillOpacity={0.75} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
                  <Area yAxisId="v" type="monotone" dataKey="vistas" stroke="var(--primario)" strokeWidth={2} fill={`url(#${idGrad})`} dot={false} connectNulls={false} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
          <ul className="mt-3 flex flex-wrap gap-x-4 text-[12px] text-[var(--texto-2)]" aria-hidden="true">
            <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--primario)]" />{t("f5.mas_vistas_nuevas")}</li>
            <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--morado)]" />{t("f5.mas_inter_nuevas")}</li>
          </ul>
        </div>
        <div>
          <h3 className="flex items-center gap-2 text-[14px] font-bold"><Layers className="i14" />{t("f5.mas_reel_vs")}</h3>
          <p className="sub mt-1">
            {vistasVs.reel === null || vistasVs.media === null ? t("f5.mas_reel_vs_sin") : t("f5.mas_reel_vs_vistas", { reel: num(vistasVs.reel), media: num(vistasVs.media) })}
          </p>
          {barras.length === 0 ? (
            <p className="vacio !py-8">{t("f5.mas_comp_vacio")}</p>
          ) : (
            <div className="mt-3 h-[200px]" role="img" aria-label={t("f5.mas_reel_vs_aria", { video: nombre(video), lista: barras.map((b) => `${b.nombre} ${b.reel === null ? "—" : num(b.reel)} / ${b.media === null ? "—" : num(b.media)}`).join(", ") })}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barras} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--borde)" />
                  <XAxis dataKey="nombre" axisLine={false} tickLine={false} tick={{ ...EJE, fontSize: 10 }} interval={0} />
                  <YAxis tickFormatter={(n: number) => compacto(n, idioma)} axisLine={false} tickLine={false} tick={EJE} width={52} />
                  <Tooltip
                    cursor={{ fill: "var(--panel-2)" }}
                    content={({ active, payload }) => {
                      const b = active ? (payload?.[0]?.payload as (typeof barras)[number] | undefined) : undefined;
                      return b ? <CajaTooltip titulo={b.nombre} filas={[[t("f5.mas_este_reel"), b.reel === null ? "—" : num(b.reel)], [t("f5.mas_tu_media"), b.media === null ? "—" : num(b.media)]]} /> : null;
                    }}
                  />
                  <Bar dataKey="reel" name={t("f5.mas_este_reel")} fill="var(--primario)" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                  <Bar dataKey="media" name={t("f5.mas_tu_media")} fill="var(--texto-3)" fillOpacity={0.45} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          {barras.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-x-4 text-[12px] text-[var(--texto-2)]" aria-hidden="true">
              <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--primario)]" />{t("f5.mas_este_reel")}</li>
              <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--texto-3)] opacity-45" />{t("f5.mas_tu_media")}</li>
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/** Lo que tiene Arko y aquí pide la API de Meta (decisión pendiente del dueño): con candado, sin cifras inventadas. */
export function SinMeta() {
  const { t } = useIdioma();
  const partes: ClaveTexto[] = ["f5.mas_meta_alcance", "f5.mas_meta_seguidores", "f5.mas_meta_historias", "f5.mas_meta_audiencia"];
  return (
    <div className="vidrio tarjeta" role="region" aria-labelledby="titulo-mas-meta">
      <Cabecera id="titulo-mas-meta" icono={Lock} titulo={t("f5.mas_meta_titulo")} sub={t("f5.mas_meta_sub")} />
      <ul className="mt-3 flex flex-wrap gap-2">
        {partes.map((k) => (
          <li key={k} className="chip gris inline-flex items-center gap-1.5"><Lock className="i14" aria-hidden="true" />{t(k)}</li>
        ))}
      </ul>
    </div>
  );
}

/** Todas juntas, en el orden de la pantalla. Sin lecturas no sale nada (la pantalla ya lo dice). */
export function GraficosMas({ lecturas, pubs, hoy, fechas, nombre, corto }: { lecturas: LecturaGrafico[]; pubs: { id: string; publicada_en: string | null }[]; hoy: string; fechas?: FechasPublicacion; nombre: (id: string) => string; corto: (id: string) => string }) {
  if (!lecturas.length) return <SinMeta />;
  return (
    <>
      <InteraccionesPorDia lecturas={lecturas} hoy={hoy} fechas={fechas} />
      <div className="rejilla g2">
        <Composicion lecturas={lecturas} />
        <MejorDia lecturas={lecturas} pubs={pubs} />
      </div>
      <TendenciaReels lecturas={lecturas} pubs={pubs} nombre={nombre} corto={corto} />
      <DetalleReel lecturas={lecturas} nombre={nombre} fechas={fechas} />
      <SinMeta />
    </>
  );
}
