"use client";
// Inicio (F6, docs/PLAN-FRONTEND-maqueta-v1.md, P2): «Lo que toca hoy», KPIs y «Competencia · lo que más les funciona», como el
// inicio de docs/maqueta-v1.html pero solo con datos reales de GET que ya existen (sin el gráfico de 14 días). Si un dato no
// llega, no se enseña: ni un cero ni un guion inventado. Sin sesión, manda a la entrada (/bienvenida).
// H11 (regla 22, FR-045): si la API no responde, no se dice «Todo al día» ni «no hay reels»: aviso con Reintentar. Solo se va a
// la entrada cuando la API responde que no hay sesión, nunca porque falle.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck, Clapperboard, Coins, Eye, Upload, type LucideIcon } from "lucide-react";
import { llamar } from "@/lib/llamar";
import type { ErrorApi } from "@/lib/errores-ui";
import { errorDeResultado, superaMedia, vecesSobreMedia } from "@/lib/pantallas-b";
import type { ClaveTexto } from "@/i18n/textos";
import type { LecturaGrafico } from "@/lib/metricas-graficos";
import type { ReelLista } from "@/lib/reels-calculos";
import type { PubPeriodo } from "@/lib/rendimiento";
import { diaLocal } from "@/lib/crecimiento";
import { numero } from "@/lib/formato-graficos";
import { Rendimiento } from "./InicioRendimiento";
import { MetasDelMes } from "./InicioMetas";
import { actualMes, type ActualMes, type Metas } from "@/lib/metas-calculos";
import { useIdioma } from "./Idioma";
import { BotonReintentar, useFalloRed } from "./Conexion";

/** Las rutas que lee Inicio (todas GET, ninguna anota actividad). */
export const FUENTES_INICIO = [
  "/api/brutos",
  "/api/clips",
  "/api/publicaciones",
  "/api/metricas",
  "/api/creditos",
  "/api/trabajos",
  "/api/competencia",
  "/api/videos-competencia",
  "/api/conexiones",
  "/api/reels",
  "/api/metas",
] as const;

type Clip = { id: string; estado: "sin_versiones" | "con_versiones" | "publicado" };
type Publicacion = { id: string; estado: string; publicada_en: string | null; version_id?: string | null };
/** Lo que da GET /api/metricas; Inicio solo necesita las vistas, Rendimiento usa el resto si llega. */
type Metrica = { publicacion_id: string; leida_en: string; vistas: number | null } & Partial<Omit<LecturaGrafico, "publicacion_id" | "leida_en" | "vistas">>;
/** `dominio`: los ids del objeto del trabajo (clip_id, bruto_id, estilo_id, validar_estilo_id…), si la API los da. */
type Trabajo = { id: string; tipo: string; estado: string; progreso: number; actualizado_en?: string; resultado?: unknown; dominio?: Record<string, unknown> | null };

/** H38: «tipo + objeto» de un trabajo, para saber si un fallido se repitió después y salió bien; null si no se sabe el objeto. */
function mismoTrabajo(t: Trabajo): string | null {
  const d = t.dominio;
  if (!d || typeof d !== "object") return null;
  const claves = Object.keys(d).filter((k) => typeof d[k] === "string").sort();
  return claves.length ? `${t.tipo}|${claves.map((k) => `${k}=${d[k] as string}`).join("|")}` : null;
}

/** H38: el fallido no se enseña si el mismo trabajo acabó bien después. */
function arregladoDespues(f: Trabajo, todos: Trabajo[]): boolean {
  const clave = mismoTrabajo(f);
  const cuando = f.actualizado_en ? Date.parse(f.actualizado_en) : NaN;
  if (!clave || !Number.isFinite(cuando)) return false;
  return todos.some((o) => o.estado === "hecho" && mismoTrabajo(o) === clave && !!o.actualizado_en && Date.parse(o.actualizado_en) > cuando);
}
type Video = { id: string; cuenta_competencia_id: string; url: string; vistas: number | null; veces_sobre_media: number | null };

/** Lo leído de cada fuente; null = esa petición falló (y lo que depende de ella no se enseña). */
export interface DatosInicio {
  brutos: { id: string }[] | null;
  clips: Clip[] | null;
  publicaciones: Publicacion[] | null;
  metricas: Metrica[] | null;
  creditos: { usados_mes: number; tope: number | null; porcentaje: number | null } | null;
  trabajos: Trabajo[] | null;
  competencia: { id: string; usuario: string }[] | null;
  videos: Video[] | null;
  conexiones: { servicio: string; configurada: boolean }[] | null;
  /** Para «Lo mejor del periodo» (miniatura y gancho); opcional: sin él, Rendimiento sale sin miniaturas. */
  reels?: ReelLista[] | null;
  /** Metas del mes (diseño 2026-12-14-metas); null o ausente = no se pudo leer y la tarjeta no sale. */
  metas?: Metas | null;
  /** El primer error de las lecturas que fallaron (H11); sin él, todo lo que es null es que no llegó el dato. */
  error?: ErrorApi | null;
}

async function leer<T>(ruta: string, campo: string, errores: ErrorApi[]): Promise<T | null> {
  const r = await llamar<Record<string, unknown>>(ruta);
  if (r.error) {
    errores.push(r.error);
    return null;
  }
  const v = campo ? r.datos[campo] : r.datos;
  return v === undefined ? null : (v as T);
}

export async function cargarInicio(): Promise<DatosInicio> {
  const errores: ErrorApi[] = [];
  const leerUna = <T,>(ruta: string, campo: string) => leer<T>(ruta, campo, errores);
  const [brutos, clips, publicaciones, metricas, creditos, trabajos, competencia, videos, conexiones, reels, metas] = await Promise.all([
    leerUna<DatosInicio["brutos"]>("/api/brutos", "brutos"),
    leerUna<DatosInicio["clips"]>("/api/clips", "clips"),
    leerUna<DatosInicio["publicaciones"]>("/api/publicaciones", "publicaciones"),
    leerUna<DatosInicio["metricas"]>("/api/metricas", "metricas"),
    leerUna<DatosInicio["creditos"]>("/api/creditos", ""),
    leerUna<DatosInicio["trabajos"]>("/api/trabajos", "trabajos"),
    leerUna<DatosInicio["competencia"]>("/api/competencia", "competencia"),
    leerUna<DatosInicio["videos"]>("/api/videos-competencia", "videos"),
    leerUna<DatosInicio["conexiones"]>("/api/conexiones", "conexiones"),
    leerUna<ReelLista[]>("/api/reels", "reels"),
    leerUna<Metas>("/api/metas", "metas"),
  ]);
  return { brutos, clips, publicaciones, metricas, creditos, trabajos, competencia, videos, conexiones, reels, metas, error: errores[0] ?? null };
}

export type PasoInicio = { clave: ClaveTexto; href: string; n?: number };

export interface ResumenInicio {
  kpis: {
    videos: number | null;
    clips_con_versiones: number | null;
    publicadas_semana: number | null;
    vistas: number | null;
    creditos: { usados_mes: number; tope: number | null } | null;
  };
  trabajos: Trabajo[];
  pasos: PasoInicio[];
  competencia: (Video & { usuario: string })[];
  /** H11: el error de lectura, y qué partes quedaron sin datos por él (allí no se dice «vacío»). */
  error: ErrorApi | null;
  incompleto: { hoy: boolean; competencia: boolean };
  /** Inicio · Rendimiento (diseño 2026-12-14-inicio-rendimiento): null sin lecturas o si /api/metricas falló. */
  rendimiento: { lecturas: LecturaGrafico[]; publicaciones: PubPeriodo[] | null; reels: ReelLista[] | null; hoy: string } | null;
  /** Metas del mes (diseño 2026-12-14-metas): sale aunque no haya lecturas (para ponerlas); null si /api/metas falló. */
  metas: { metas: Metas; actual: ActualMes; hoy: string } | null;
}

const SEMANA_MS = 7 * 24 * 60 * 60 * 1000;
/** H12: un trabajo que falló sigue en «Lo que toca hoy» durante un día, con su mensaje. */
const DIA_MS = 24 * 60 * 60 * 1000;

export function resumenInicio(d: DatosInicio, ahora: Date): ResumenInicio {
  // Lecturas y publicaciones para Rendimiento y Metas (mismo cálculo).
  const lecturas: LecturaGrafico[] = (d.metricas ?? []).map((m, i) => ({
    id: m.id ?? String(i),
    publicacion_id: m.publicacion_id,
    leida_en: m.leida_en,
    vistas: m.vistas,
    likes: m.likes ?? null,
    comentarios: m.comentarios ?? null,
    compartidos: m.compartidos ?? null,
    guardados: m.guardados ?? null,
  }));
  // null si /api/publicaciones falló: «publicadas» sale «—», nunca 0.
  const pubs: PubPeriodo[] | null = d.publicaciones ? d.publicaciones.map((p) => ({ id: p.id, estado: p.estado, version_id: p.version_id ?? null, publicada_en: p.publicada_en })) : null;
  const hoy = diaLocal(ahora.toISOString());
  // Vistas: la última lectura de cada publicación (las lecturas se acumulan, no se suman entre sí).
  let vistas: number | null = null;
  if (d.metricas) {
    const ultima = new Map<string, Metrica>();
    for (const m of d.metricas) {
      if (m.vistas === null) continue;
      const previa = ultima.get(m.publicacion_id);
      if (!previa || m.leida_en > previa.leida_en) ultima.set(m.publicacion_id, m);
    }
    if (ultima.size) vistas = [...ultima.values()].reduce((s, m) => s + (m.vistas ?? 0), 0);
  }
  const desde = ahora.getTime() - SEMANA_MS;
  const kpis: ResumenInicio["kpis"] = {
    videos: d.brutos ? d.brutos.length : null,
    clips_con_versiones: d.clips ? d.clips.filter((c) => c.estado !== "sin_versiones").length : null,
    publicadas_semana: d.publicaciones
      ? d.publicaciones.filter((p) => p.estado === "publicada" && p.publicada_en && Date.parse(p.publicada_en) >= desde).length
      : null,
    vistas,
    creditos: d.creditos ? { usados_mes: d.creditos.usados_mes, tope: d.creditos.tope } : null,
  };

  const pasos: PasoInicio[] = [];
  const claude = d.conexiones?.find((c) => c.servicio === "claude");
  if (claude && !claude.configurada) pasos.push({ clave: "f6.paso_claude", href: "/ajustes" });
  if (d.brutos && d.brutos.length === 0) pasos.push({ clave: "f6.paso_subir", href: "/videos" });
  const sinVersiones = d.clips?.filter((c) => c.estado === "sin_versiones").length ?? 0;
  if (sinVersiones) pasos.push({ clave: sinVersiones === 1 ? "f6.paso_versiones_1" : "f6.paso_versiones", href: "/versiones", n: sinVersiones });
  const porPublicar = d.clips?.filter((c) => c.estado === "con_versiones").length ?? 0;
  if (porPublicar) pasos.push({ clave: porPublicar === 1 ? "f6.paso_publicar_1" : "f6.paso_publicar", href: "/publicar", n: porPublicar });
  if (d.competencia && d.competencia.length === 0) pasos.push({ clave: "f6.paso_competencia", href: "/competencia" });

  const usuarios = new Map((d.competencia ?? []).map((c) => [c.id, c.usuario]));
  const competencia = d.competencia
    ? (d.videos ?? [])
        .filter((v) => v.veces_sobre_media !== null && usuarios.has(v.cuenta_competencia_id))
        .sort((a, b) => (b.veces_sobre_media ?? 0) - (a.veces_sobre_media ?? 0))
        .slice(0, 5)
        .map((v) => ({ ...v, usuario: usuarios.get(v.cuenta_competencia_id)! }))
    : [];

  return {
    kpis,
    trabajos: (d.trabajos ?? []).filter(
      (t, _i, todos) =>
        t.estado === "en_cola" ||
        t.estado === "en_curso" ||
        (t.estado === "fallido" && !!t.actualizado_en && Date.parse(t.actualizado_en) >= ahora.getTime() - DIA_MS && !arregladoDespues(t, todos)),
    ),
    pasos,
    competencia,
    error: d.error ?? null,
    incompleto: {
      hoy: !!d.error && [d.trabajos, d.conexiones, d.brutos, d.clips, d.competencia].some((x) => x === null),
      competencia: !!d.error && (d.competencia === null || d.videos === null),
    },
    rendimiento: lecturas.length ? { lecturas, publicaciones: pubs, reels: d.reels ?? null, hoy } : null,
    metas: d.metas ? { metas: d.metas, actual: actualMes({ lecturas, publicaciones: pubs, hoy }), hoy } : null,
  };
}

const TIPO_TRABAJO: Record<string, ClaveTexto> = {
  descargar: "f6.trabajo_descargar",
  transcribir: "f6.trabajo_transcribir",
  recortar: "f6.trabajo_recortar",
  versiones: "f6.trabajo_versiones",
  reelkit: "f6.trabajo_reelkit",
  paginas: "pag.trabajo",
};

/** H38: el nombre del trabajo según lo que hace; validar un estilo y transcribir su muestra no son «Editando»/«Transcribiendo» un vídeo. */
export function rotuloTrabajo(tr: Pick<Trabajo, "tipo" | "dominio">): ClaveTexto {
  const d = tr.dominio ?? {};
  if (tr.tipo === "reelkit" && typeof d.validar_estilo_id === "string") return "a5.act.estilo_validar";
  if (tr.tipo === "transcribir" && typeof d.estilo_id === "string") return "a5.act.estilo_transcribir";
  return TIPO_TRABAJO[tr.tipo] ?? "f6.trabajo_otro";
}

function Kpi({ icono: Icono, rotulo, valor }: { icono: LucideIcon; rotulo: string; valor: string }) {
  return (
    <div className="tarjeta vidrio kpi">
      <div className="rotulo">
        <span className="ico"><Icono /></span>
        {rotulo}
      </div>
      <b>{valor}</b>
    </div>
  );
}

/** H11: no se pudo leer (la app no responde o no hay red). Con Reintentar, que vuelve a leer una sola vez al pulsarlo. */
function AvisoLectura({ error, reintentar }: { error: ErrorApi | null; reintentar?: () => void }) {
  const { t } = useIdioma();
  const falloRed = useFalloRed();
  const { texto } = falloRed(error, t("app.error_red"));
  return (
    <div role="alert" className="aviso-caja mt-3 flex flex-wrap items-center gap-3">
      <span className="flex-1">{texto}</span>
      {reintentar && <BotonReintentar alPulsar={reintentar} />}
    </div>
  );
}

export function InicioVista({ resumen, reintentar }: { resumen: ResumenInicio; reintentar?: () => void }) {
  const { t, idioma } = useIdioma();
  const { kpis, trabajos, pasos, competencia, error, incompleto } = resumen;
  const tarjetas: { icono: LucideIcon; rotulo: string; valor: string }[] = [];
  if (kpis.videos !== null) tarjetas.push({ icono: Upload, rotulo: t("f6.kpi_videos"), valor: numero(kpis.videos, idioma) });
  if (kpis.clips_con_versiones !== null) tarjetas.push({ icono: Clapperboard, rotulo: t("f6.kpi_versiones"), valor: numero(kpis.clips_con_versiones, idioma) });
  if (kpis.publicadas_semana !== null) tarjetas.push({ icono: CalendarCheck, rotulo: t("f6.kpi_semana"), valor: numero(kpis.publicadas_semana, idioma) });
  if (kpis.vistas !== null) tarjetas.push({ icono: Eye, rotulo: t("f6.kpi_vistas"), valor: numero(kpis.vistas, idioma) });
  if (kpis.creditos)
    tarjetas.push({
      icono: Coins,
      rotulo: t("f6.kpi_creditos"),
      valor:
        kpis.creditos.tope === null
          ? numero(kpis.creditos.usados_mes, idioma)
          : t("f6.creditos_de", { n: numero(kpis.creditos.usados_mes, idioma), tope: numero(kpis.creditos.tope, idioma) }),
    });

  return (
    <>
      <h1 className="sr-only">{t("nav.bienvenida")}</h1>
      <section className="tarjeta vidrio" aria-labelledby="inicio-hoy">
        <h2 id="inicio-hoy" className="titulo-seccion">{t("f6.hoy")}</h2>
        {trabajos.length > 0 && (
          <ul className="mt-3 flex flex-col gap-3">
            {trabajos.map((tr) => {
              // La API da el progreso entre 0 y 1 (lib/cola.ts); aquí se pinta en %.
              const pct = Math.round(Math.min(Math.max(Number.isFinite(tr.progreso) ? tr.progreso : 0, 0), 1) * 100);
              if (tr.estado === "fallido") {
                const mensaje = errorDeResultado(tr.resultado, idioma);
                return (
                  <li key={tr.id}>
                    <div className="fila">
                      <span className="font-semibold">{t(rotuloTrabajo(tr))}</span>
                      <span className="chip mal">{t("trabajo.fallido")}</span>
                    </div>
                    {mensaje && <p className="sub mt-1">{mensaje}</p>}
                  </li>
                );
              }
              return (
                <li key={tr.id}>
                  <div className="fila">
                    <span className="font-semibold">{t(rotuloTrabajo(tr))}</span>
                    <span className={`chip ${tr.estado === "en_curso" ? "" : "gris"}`}>{t(tr.estado === "en_curso" ? "f6.en_curso" : "f6.en_cola")}</span>
                    <span className="sp" />
                    <span className="sub">{pct} %</span>
                  </div>
                  <div className="prog" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t(rotuloTrabajo(tr))}>
                    <i style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {pasos.length > 0 ? (
          <ol className="pasos mt-3">
            {pasos.map((p, i) => (
              <li key={p.clave} className={`paso${i === 0 ? " va" : ""}`}>
                <i aria-hidden="true">{i + 1}</i>
                <Link href={p.href} className="hover:text-[var(--primario)] hover:underline">
                  {t(p.clave, { n: p.n ?? 0 })}
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          trabajos.length === 0 && !incompleto.hoy && <p className="sub mt-2">{t("f6.al_dia")}</p>
        )}
        {incompleto.hoy && <AvisoLectura error={error} reintentar={reintentar} />}
      </section>
      {tarjetas.length > 0 && (
        // Con 4 tarjetas, la rejilla g4 de la maqueta (4 → 2×2 → 1); con otro número, la que se adapta (sin huecos).
        <div className={tarjetas.length === 4 ? "rejilla g4" : "rejilla [grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr))]"}>
          {tarjetas.map((k) => (
            <Kpi key={k.rotulo} {...k} />
          ))}
        </div>
      )}
      {resumen.rendimiento && <Rendimiento {...resumen.rendimiento} />}
      {/* La key rehace el estado local si las metas guardadas cambian (otra pestaña, recarga). */}
      {resumen.metas && <MetasDelMes key={JSON.stringify(resumen.metas.metas)} {...resumen.metas} />}
      <section className="tarjeta vidrio" aria-labelledby="inicio-competencia">
        <h2 id="inicio-competencia" className="titulo-seccion">{t("f6.competencia")}</h2>
        {incompleto.competencia ? (
          <AvisoLectura error={error} reintentar={incompleto.hoy ? undefined : reintentar} />
        ) : competencia.length === 0 ? (
          <p className="vacio">{t("f6.competencia_vacia")}</p>
        ) : (
          <>
            {/* Desde sm, la tabla; por debajo, una lista con todo a la vista (hallazgo 6: «Ver reel» quedaba fuera a 390 px).
                Se alternan con display:none, así el lector de pantalla oye solo una. */}
            <table className="mt-2 hidden sm:table">
              <thead>
                <tr>
                  <th scope="col">{t("f6.col_cuenta")}</th>
                  <th scope="col">{t("f6.col_veces")}</th>
                  <th scope="col">{t("f6.col_vistas")}</th>
                  <th scope="col"><span className="sr-only">{t("f6.col_reel")}</span></th>
                </tr>
              </thead>
              <tbody>
                {competencia.map((v) => (
                  <tr key={v.id}>
                    <td className="font-semibold">@{v.usuario}</td>
                    <td><span className={`chip ${superaMedia(v.veces_sobre_media) ? "ok" : "gris"}`}>{vecesSobreMedia(v.veces_sobre_media, idioma)}</span></td>
                    <td>{v.vistas === null ? "—" : numero(v.vistas, idioma)}</td>
                    {/* Con «!»: th/td y .btn-peq de globals.css van fuera de capa y si no ganan a la utilidad. */}
                    <td className="!text-right">
                      <a href={v.url} target="_blank" rel="noreferrer" className="btn btn-borde btn-peq" aria-label={t("f6.ver_reel_de", { usuario: v.usuario })}>
                        {t("f6.ver_reel")}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="mt-2 sm:hidden">
              {competencia.map((v) => (
                <li key={v.id} className="flex flex-col gap-2 border-b border-[var(--borde)] py-3 last:border-b-0">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-semibold">@{v.usuario}</span>
                    <span className={`chip ${superaMedia(v.veces_sobre_media) ? "ok" : "gris"}`}>
                      {t("f6.veces_media", { x: vecesSobreMedia(v.veces_sobre_media, idioma) })}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="sub flex-1 tabular-nums">
                      {v.vistas === null ? null : v.vistas === 1 ? t("f6.vistas_1") : t("f6.vistas_n", { n: numero(v.vistas, idioma) })}
                    </span>
                    <a href={v.url} target="_blank" rel="noreferrer" className="btn btn-borde btn-peq !min-h-10" aria-label={t("f6.ver_reel_de", { usuario: v.usuario })}>
                      {t("f6.ver_reel")}
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}

/** Pantalla Inicio: comprueba la sesión, lee los datos y los pinta; si la API dice que no hay sesión, a la entrada. */
export function Inicio() {
  const { t } = useIdioma();
  const router = useRouter();
  const [resumen, setResumen] = useState<ResumenInicio | null>(null);
  const [falloSesion, setFalloSesion] = useState<ErrorApi | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const reintentar = useCallback(() => {
    setFalloSesion(null);
    setResumen(null);
    setVuelta((n) => n + 1);
  }, []);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const s = await llamar<{ sesion_abierta: boolean }>("/api/sesion");
      if (!vivo) return;
      // H11: que la API no responda no es «no hay sesión»: se avisa y se puede reintentar.
      if (s.error) return setFalloSesion(s.error);
      if (!s.datos.sesion_abierta) return router.replace("/bienvenida");
      const d = await cargarInicio();
      if (vivo) setResumen(resumenInicio(d, new Date()));
    })();
    return () => {
      vivo = false;
    };
  }, [router, vuelta]);

  if (falloSesion)
    return (
      <>
        <h1 className="sr-only">{t("nav.bienvenida")}</h1>
        <AvisoLectura error={falloSesion} reintentar={reintentar} />
      </>
    );
  if (!resumen)
    return (
      <div aria-busy="true" aria-label={t("app.cargando")} className="contents">
        <div className="esqueleto h-[118px]" />
        <div className="rejilla g4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="esqueleto h-[118px]" />
          ))}
        </div>
        <div className="esqueleto h-[260px]" />
      </div>
    );
  return <InicioVista resumen={resumen} reintentar={reintentar} />;
}
