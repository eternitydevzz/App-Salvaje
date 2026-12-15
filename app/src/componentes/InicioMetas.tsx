"use client";
// Metas del mes en Inicio (diseño 2026-12-14-metas), inspirado en las donas de metas de Arko: una dona por meta con el %
// que lleva y una marca de cuánto mes ha pasado; estado (cumplida / en ritmo / por debajo) y proyección a fin de mes.
// «Editar metas» abre el formulario en la misma tarjeta. Sin lecturas este mes: «—», nunca 0 %.
import { useState } from "react";
import { Pencil, Target } from "lucide-react";
import { useIdioma } from "./Idioma";
import { llamar } from "@/lib/llamar";
import { camposDeMetas, cuerpoMetas, progresoMetas, METRICAS_META, type ActualMes, type CamposMetas, type MetricaMeta, type Metas, type ProgresoMeta } from "@/lib/metas-calculos";
import type { ClaveTexto } from "@/i18n/textos";
import { localDe, numero, porcentaje } from "@/lib/formato-graficos";

const NOMBRE: Record<MetricaMeta, ClaveTexto> = { vistas: "ini.kpi_vistas", interacciones: "ini.kpi_inter", engagement: "ini.kpi_eng", publicadas: "ini.kpi_pub" };
const CHIP: Record<ProgresoMeta["estado"], { clase: string; texto: ClaveTexto }> = {
  cumplida: { clase: "ok", texto: "mt.cumplida" },
  en_ritmo: { clase: "ok", texto: "mt.en_ritmo" },
  por_debajo: { clase: "mal", texto: "mt.por_debajo" },
  sin_dato: { clase: "gris", texto: "mt.sin_dato" },
};
const COLOR: Record<ProgresoMeta["estado"], string> = { cumplida: "var(--ok)", en_ritmo: "var(--primario)", por_debajo: "var(--mal)", sin_dato: "var(--apagado)" };

/** Aro de progreso en SVG: la parte hecha (hasta 100 %) y una muesca donde va el mes. */
function Dona({ fraccion, mes, color }: { fraccion: number | null; mes: number; color: string }) {
  const R = 34, C = 2 * Math.PI * R;
  const hecho = Math.min(Math.max(fraccion ?? 0, 0), 1);
  const a = 2 * Math.PI * mes - Math.PI / 2;
  return (
    <svg viewBox="0 0 88 88" className="h-[88px] w-[88px]" aria-hidden="true">
      <circle cx="44" cy="44" r={R} fill="none" stroke="var(--borde-fuerte)" strokeWidth="8" />
      {hecho > 0 && (
        <circle cx="44" cy="44" r={R} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${C * hecho} ${C}`} transform="rotate(-90 44 44)" />
      )}
      <line x1={44 + (R - 7) * Math.cos(a)} y1={44 + (R - 7) * Math.sin(a)} x2={44 + (R + 7) * Math.cos(a)} y2={44 + (R + 7) * Math.sin(a)} stroke="var(--texto)" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function MetasDelMes({ metas: inicial, actual, hoy }: { metas: Metas; actual: ActualMes; hoy: string }) {
  const { t, idioma } = useIdioma();
  const [metas, setMetas] = useState(inicial);
  const [campos, setCampos] = useState<CamposMetas | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState<{ campo?: string; texto: string } | null>(null);
  const num = (n: number) => numero(n, idioma);
  const pct = (f: number, dec = 0) => porcentaje(f, idioma, dec);
  const valor = (m: MetricaMeta, n: number) => (m === "engagement" ? pct(n, n > 0 && n < 0.01 ? 2 : 1) : num(n));
  const [a, m] = hoy.split("-").map(Number);
  const mes = new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString(localDe(idioma), { month: "long", timeZone: "UTC" });
  const progreso = progresoMetas(metas, actual, hoy);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!campos) return;
    setFallo(null);
    const c = cuerpoMetas(campos);
    if (!c.ok) return setFallo({ campo: c.campo, texto: t(c.campo === "engagement" ? "mt.campo_mal_pct" : "mt.campo_mal", { nombre: t(NOMBRE[c.campo]) }) });
    setGuardando(true);
    const r = await llamar<{ metas: Metas }>("/api/metas", { metodo: "PUT", cuerpo: c.cuerpo });
    setGuardando(false);
    if (r.error) return setFallo({ campo: r.error.campo, texto: r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje || t("mt.error") });
    setMetas(r.datos.metas);
    setCampos(null);
  }

  return (
    <section className="vidrio tarjeta flex flex-col gap-4" aria-labelledby="inicio-metas">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-[min(100%,16rem)] flex-1">
          <h2 id="inicio-metas" className="flex items-center gap-2 text-base font-bold"><Target aria-hidden="true" />{t("mt.titulo", { mes })}</h2>
          <p className="sub">{t("mt.sub")}</p>
        </div>
        {!campos && progreso.length > 0 && (
          <button type="button" className="btn btn-borde btn-peq" onClick={() => { setFallo(null); setCampos(camposDeMetas(metas)); }}><Pencil />{t("mt.editar")}</button>
        )}
      </div>

      {campos ? (
        <form className="flex flex-col gap-3" onSubmit={(e) => void guardar(e)} noValidate>
          <div className="rejilla g4 !gap-3">
            {METRICAS_META.map((k) => (
              <label key={k} className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[var(--texto-2)]">{t(NOMBRE[k])}{k === "engagement" ? " (%)" : ""}</span>
                <input
                  inputMode={k === "engagement" ? "decimal" : "numeric"}
                  value={campos[k]}
                  placeholder={t("mt.vacio_campo")}
                  aria-invalid={fallo?.campo === k || undefined}
                  aria-describedby={fallo?.campo === k ? "metas-fallo" : undefined}
                  onChange={(e) => setCampos({ ...campos, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          {fallo && <p id="metas-fallo" role="alert" className="text-[13px] text-[var(--mal)]">{fallo.texto}</p>}
          <div className="flex gap-2">
            <button type="submit" className="btn btn-primario" disabled={guardando}>{t(guardando ? "mt.guardando" : "mt.guardar")}</button>
            <button type="button" className="btn btn-borde" disabled={guardando} onClick={() => { setCampos(null); setFallo(null); }}>{t("mt.cancelar")}</button>
          </div>
        </form>
      ) : progreso.length === 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="sub flex-1">{t("mt.vacio")}</p>
          <button type="button" className="btn btn-primario" onClick={() => setCampos(camposDeMetas(metas))}>{t("mt.poner")}</button>
        </div>
      ) : (
        <ul className="rejilla g4">
          {progreso.map((p) => {
            const nombre = t(NOMBRE[p.metrica]);
            const centro = p.fraccion === null ? "—" : pct(p.fraccion);
            return (
              <li key={p.metrica} className="flex items-center gap-3">
                <div className="relative shrink-0" role="img" aria-label={t("mt.aria", { nombre, actual: p.actual === null ? "—" : valor(p.metrica, p.actual), meta: valor(p.metrica, p.meta), pct: centro })}>
                  <Dona fraccion={p.fraccion} mes={p.mes} color={COLOR[p.estado]} />
                  <span className="absolute inset-0 flex items-center justify-center text-[15px] font-bold tabular-nums">{centro}</span>
                </div>
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold uppercase tracking-wide text-[var(--texto-2)]">{nombre}</p>
                  <p className="text-[18px] font-bold tabular-nums">{p.actual === null ? "—" : valor(p.metrica, p.actual)} <small className="text-[12px] font-normal text-[var(--texto-3)]">{t("mt.de", { meta: valor(p.metrica, p.meta) })}</small></p>
                  <span className={`chip ${CHIP[p.estado].clase}`}>{t(CHIP[p.estado].texto)}</span>
                  {p.estado !== "sin_dato" && p.estado !== "cumplida" && (
                    <p className="mt-1 text-[12px] text-[var(--texto-3)]">
                      {p.proyeccion !== null ? t("mt.ritmo", { n: num(p.proyeccion) }) : t("mt.mes_va", { pct: pct(p.mes) })}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!campos && progreso.length > 0 && <p className="text-[12px] text-[var(--texto-3)]">{t("mt.muesca", { pct: pct(progreso[0].mes) })}</p>}
    </section>
  );
}
