"use client";
// Gráficos de la pantalla Métricas (diseño 2026-12-14-graficos-metricas), con recharts y el aspecto inspirado en Arko:
// trazo de 2 px, área con degradado que se desvanece, rejilla solo horizontal, ejes sin línea y tooltip de vidrio.
// Los colores son variables de globals.css, así que claro y oscuro salen solos. Los datos completos siguen en la tabla.
import { useId, useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarDays, ChartArea, ChartBarBig } from "lucide-react";
import { useIdioma } from "./Idioma";
import { formatoMetrica } from "@/lib/publicar-ui";
import { CLAVES_GRAFICO, comparativa, serieVideo, ultimaPorVideo, videoPorDefecto, type ClaveGrafico, type FilaComparativa, type LecturaGrafico, type PuntoSerie } from "@/lib/metricas-graficos";
import { diaLocal, serieCuenta, type FechasPublicacion, type PuntoDiaSerie } from "@/lib/crecimiento";
import type { ClaveTexto } from "@/i18n/textos";
import { compacto, diaCorto, EJE, localDe, numero, porcentaje, recortar } from "@/lib/formato-graficos";

const ROTULO: Record<ClaveGrafico, ClaveTexto> = {
  vistas: "c.met_col_vistas",
  likes: "c.met_col_likes",
  comentarios: "c.met_col_comentarios",
  compartidos: "c.met_col_compartidos",
  guardados: "c.met_col_guardados",
};
const MAX_BARRAS = 10;


/** «×2,3» con un decimal (por debajo de 1, dos: «×0,05», para que un vídeo pequeño no salga como «×0»); sin media, "". */
export function textoVsMedia(vsMedia: number | null, idioma: string): string {
  if (vsMedia === null) return "";
  return `×${new Intl.NumberFormat(localDe(idioma), { maximumFractionDigits: vsMedia < 1 ? 2 : 1 }).format(vsMedia)}`;
}

export function CajaTooltip({ titulo, filas }: { titulo: string; filas: [string, string][] }) {
  return (
    <div className="vidrio rounded-xl border border-[var(--borde)] px-3 py-2 text-[12px]">
      <p className="font-semibold">{titulo}</p>
      {filas.map(([k, v]) => (
        <p key={k} className="flex justify-between gap-4"><span className="text-[var(--texto-2)]">{k}</span><b className="tabular-nums">{v}</b></p>
      ))}
    </div>
  );
}

/** Días de la tarjeta «Vistas nuevas por día» (diseño 2026-12-14-crecimiento-diario). */
const DIAS_SERIE = 30;

export { diaCorto };

/** Barras con las vistas que ganaron todos los vídeos cada día. `hoy` y `diaDe` se inyectan en las pruebas. */
export function VistasPorDia({ lecturas, hoy, fechas, diaDe = diaLocal }: { lecturas: LecturaGrafico[]; hoy: string; fechas?: FechasPublicacion; diaDe?: (iso: string) => string }) {
  const { t, idioma } = useIdioma();
  const serie = useMemo(() => serieCuenta(lecturas, hoy, DIAS_SERIE, diaDe, "vistas", fechas), [lecturas, hoy, diaDe, fechas]);
  if (!lecturas.length) return null;
  const conDato = serie.filter((p) => p.vistas !== null);
  const total = conDato.reduce((s, p) => s + (p.vistas as number), 0);
  const num = (n: number) => numero(n, idioma);
  return (
    <div className="vidrio tarjeta" role="region" aria-labelledby="titulo-graf-dia">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="titulo-graf-dia" className="flex items-center gap-2 text-base font-bold"><CalendarDays className="i14" />{t("f5.dia_titulo")}</h2>
          <p className="sub mt-1">{t("f5.dia_sub")}</p>
        </div>
        {conDato.length > 0 && (
          <p className="text-right"><b className="block text-[22px] font-bold tabular-nums">{num(total)}</b><small className="sub">{t("f5.dia_total")}</small></p>
        )}
      </div>
      {conDato.length === 0 ? (
        <p className="vacio !py-8">{t("f5.dia_vacio")}</p>
      ) : (
        <div className="mt-4 h-[200px]" role="img" aria-label={t("f5.dia_aria", { total: num(total), dias: conDato.length })}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap={3}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--borde)" />
              <XAxis dataKey="dia" tickFormatter={(d: string) => diaCorto(d, idioma)} axisLine={false} tickLine={false} tick={EJE} minTickGap={16} />
              <YAxis tickFormatter={(n: number) => compacto(n, idioma)} axisLine={false} tickLine={false} tick={EJE} width={44} />
              <Tooltip
                cursor={{ fill: "var(--panel-2)" }}
                content={({ active, payload }) => {
                  const p = active ? (payload?.[0]?.payload as PuntoDiaSerie | undefined) : undefined;
                  return p && p.vistas !== null ? <CajaTooltip titulo={diaCorto(p.dia, idioma)} filas={[[t("c.met_col_vistas"), num(p.vistas)]]} /> : null;
                }}
              />
              <Bar dataKey="vistas" fill="var(--primario)" radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/** `nombre`: el nombre completo (selector, tooltip, resumen accesible); `corto`: la etiqueta del eje de barras. */
export function GraficosMetricas({ lecturas, nombre, corto }: { lecturas: LecturaGrafico[]; nombre: (publicacion_id: string) => string; corto: (publicacion_id: string) => string }) {
  const { t, idioma } = useIdioma();
  const [elegido, setElegido] = useState<string | null>(null);
  const [clave, setClave] = useState<ClaveGrafico>("vistas");
  const idGrad = `grad-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if (!lecturas.length) return null;

  // En el selector, primero los de más vistas (los que no tienen vistas, al final).
  const videos = ultimaPorVideo(lecturas)
    .sort((a, b) => (b.vistas ?? -1) - (a.vistas ?? -1))
    .map((x) => x.publicacion_id);
  const video = elegido && videos.includes(elegido) ? elegido : (videoPorDefecto(lecturas) as string);
  const serie = serieVideo(lecturas, video, clave);
  const filas = comparativa(lecturas, MAX_BARRAS).map((f) => ({ ...f, nombre: nombre(f.publicacion_id), corto: corto(f.publicacion_id), vs: textoVsMedia(f.vsMedia, idioma) }));
  const num = (n: number) => numero(n, idioma);
  const fechaCorta = (ms: number) => new Date(ms).toLocaleString(localDe(idioma), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="rejilla g2">
      <div className="vidrio tarjeta" role="region" aria-labelledby="titulo-graf-crec">
        <h2 id="titulo-graf-crec" className="flex items-center gap-2 text-base font-bold"><ChartArea className="i14" />{t("f5.graf_crec_titulo")}</h2>
        <p className="sub mt-1">{t("f5.graf_crec_sub")}</p>
        <div className="mt-3 flex flex-col gap-3">
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-[12px] font-semibold text-[var(--texto-2)]">{t("f5.graf_video")}</span>
            <select className="w-full" value={video} onChange={(e) => setElegido(e.target.value)}>
              {videos.map((id) => <option key={id} value={id}>{nombre(id)}</option>)}
            </select>
          </label>
          <div className="pestanas self-start flex-wrap" role="group" aria-label={t("f5.graf_metrica")}>
            {CLAVES_GRAFICO.map((k) => (
              <button key={k} type="button" aria-pressed={k === clave} className={k === clave ? "on" : undefined} onClick={() => setClave(k)}>{t(ROTULO[k])}</button>
            ))}
          </div>
        </div>
        {serie.length < 2 ? (
          <p className="vacio !py-8">{t("f5.graf_pocos")}</p>
        ) : (
          <div
            className="mt-4 h-[240px]"
            role="img"
            aria-label={t("f5.graf_crec_aria", { metrica: t(ROTULO[clave]), video: nombre(video), desde: num(serie[0].valor), hasta: num(serie[serie.length - 1].valor), n: serie.length })}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={serie} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id={idGrad} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primario)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="var(--primario)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--borde)" />
                <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={fechaCorta} axisLine={false} tickLine={false} tick={EJE} minTickGap={24} />
                <YAxis tickFormatter={(n: number) => compacto(n, idioma)} axisLine={false} tickLine={false} tick={EJE} width={44} />
                <Tooltip
                  cursor={{ stroke: "var(--borde-fuerte)" }}
                  content={({ active, payload }) => {
                    const p = active ? (payload?.[0]?.payload as PuntoSerie | undefined) : undefined;
                    return p ? <CajaTooltip titulo={fechaCorta(p.t)} filas={[[t(ROTULO[clave]), num(p.valor)]]} /> : null;
                  }}
                />
                <Area type="monotone" dataKey="valor" stroke="var(--primario)" strokeWidth={2} fill={`url(#${idGrad})`} dot={false} activeDot={{ r: 4, strokeWidth: 0, fill: "var(--primario)" }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="vidrio tarjeta" role="region" aria-labelledby="titulo-graf-comp">
        <h2 id="titulo-graf-comp" className="flex items-center gap-2 text-base font-bold"><ChartBarBig className="i14" />{t("f5.graf_comp_titulo")}</h2>
        <p className="sub mt-1">{t("f5.graf_comp_sub")}</p>
        {filas.length === 0 ? (
          <p className="vacio !py-8">{t("f5.graf_sin_vistas")}</p>
        ) : (
          <div
            className="mt-4"
            style={{ height: filas.length * 36 + 16 }}
            role="img"
            aria-label={t("f5.graf_comp_aria", { n: filas.length, video: filas[0].nombre, vistas: num(filas[0].vistas) })}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={filas} layout="vertical" margin={{ top: 0, right: 44, left: 0, bottom: 0 }} barCategoryGap={8}>
                <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke="var(--borde)" />
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="corto" axisLine={false} tickLine={false} tick={EJE} width={96} tickFormatter={(s: string) => recortar(s, 14)} />
                <Tooltip
                  cursor={{ fill: "var(--panel-2)" }}
                  content={({ active, payload }) => {
                    const f = active ? (payload?.[0]?.payload as (FilaComparativa & { nombre: string; vs: string }) | undefined) : undefined;
                    if (!f) return null;
                    const datos: [string, string][] = [[t("c.met_col_vistas"), num(f.vistas)]];
                    if (f.vs) datos.push([t("f5.graf_vs_media"), f.vs]);
                    if (f.engagement !== null) datos.push([t("f5.graf_engagement"), porcentaje(f.engagement, idioma)]);
                    return <CajaTooltip titulo={f.nombre} filas={datos} />;
                  }}
                />
                <Bar dataKey="vistas" fill="var(--primario)" radius={[0, 6, 6, 0]} maxBarSize={22}>
                  <LabelList dataKey="vs" position="right" fill="var(--texto-2)" fontSize={11} fontWeight={600} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
