"use client";
// Progreso de Mi marca (diseño 2026-12-14-tu-vs-ellos-y-progreso-marca), inspirado en el ADN de marca de Arko: cuánto está
// completa la marca y qué falta, con un enlace a cada sección. Se recarga al guardar el perfil o el logo (EVENTO_LOGO),
// al subir un documento (EVENTO_ARCHIVOS_MARCA) y al cambiar colores o música (EVENTO_MARCA_CAMBIADA).
import { useEffect } from "react";
import { CircleCheck, CircleDashed, CircleHelp } from "lucide-react";
import type { Marca } from "@/contratos/tipos";
import { useIdioma } from "./Idioma";
import { useCarga } from "./useCarga";
import { EVENTO_LOGO } from "./Cabecera";
import { progresoMarca, type EstadoParte } from "@/lib/tu-vs-ellos";
import type { ClaveTexto } from "@/i18n/textos";
import { porcentaje } from "@/lib/formato-graficos";

/** Lo lanzan Colores y Música al guardar, para que el progreso se ponga al día. */
export const EVENTO_MARCA_CAMBIADA = "mclips:marca-cambiada";
/** El mismo nombre que exporta GMarca (no se importa de allí para no crear un ciclo). */
const EVENTO_ARCHIVOS = "mclips:archivos-marca";

const ICONO: Record<EstadoParte, { Icono: typeof CircleCheck; color: string; texto: ClaveTexto }> = {
  hecho: { Icono: CircleCheck, color: "text-[var(--ok)]", texto: "pm.hecho" },
  a_medias: { Icono: CircleHelp, color: "text-[var(--aviso)]", texto: "pm.a_medias" },
  falta: { Icono: CircleDashed, color: "text-[var(--texto-3)]", texto: "pm.falta" },
};

export function ProgresoMarcaVista({ progreso }: { progreso: ReturnType<typeof progresoMarca> }) {
  const { t, idioma } = useIdioma();
  const pct = porcentaje(progreso.fraccion, idioma, 0);
  const valor = Math.round(progreso.fraccion * 100);
  return (
    <section className="vidrio tarjeta flex flex-col gap-3" aria-labelledby="progreso-marca">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="progreso-marca" className="text-base font-bold">{t("pm.titulo", { pct })}</h2>
        <p className="sub min-w-[min(100%,16rem)] flex-1 text-right max-[700px]:text-left">{t("pm.sub")}</p>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-[var(--panel-2)]" role="progressbar" aria-labelledby="progreso-marca" aria-valuemin={0} aria-valuemax={100} aria-valuenow={valor}>
        <div className="h-full rounded-full bg-[var(--primario)] transition-[width]" style={{ width: `${valor}%` }} />
      </div>
      <ul className="flex flex-wrap gap-2">
        {progreso.partes.map((p) => {
          const { Icono, color, texto } = ICONO[p.estado];
          return (
            <li key={p.clave}>
              <a href={`#marca-${p.clave}`} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--borde)] bg-[var(--panel-2)] px-3 py-1.5 text-[13px] font-semibold hover:border-[var(--primario)]">
                <Icono className={`i14 ${color}`} aria-hidden="true" />
                {t(`pm.parte_${p.clave}` as ClaveTexto)}
                <span className="sr-only">: {t(texto)}</span>
              </a>
            </li>
          );
        })}
      </ul>
      <p className="flex flex-wrap gap-4 text-[12px] text-[var(--texto-3)]" aria-hidden="true">
        {(["hecho", "a_medias", "falta"] as const).map((e) => {
          const { Icono, color, texto } = ICONO[e];
          return <span key={e} className="inline-flex items-center gap-1"><Icono className={`i14 ${color}`} />{t(texto)}</span>;
        })}
      </p>
    </section>
  );
}

export function GProgresoMarca() {
  const marca = useCarga<Marca>("/api/marca");
  const archivos = useCarga<{ archivos: { tipo: string; con_texto: boolean }[] }>("/api/marca/archivos");
  const branding = useCarga<{ branding: unknown }>("/api/marca/branding");
  const musica = useCarga<{ pistas: unknown[] }>("/api/marca/musica");
  const r = [marca.refrescar, archivos.refrescar, branding.refrescar, musica.refrescar] as const;

  useEffect(() => {
    const todo = () => r.forEach((f) => f());
    const eventos = [EVENTO_LOGO, EVENTO_ARCHIVOS, EVENTO_MARCA_CAMBIADA];
    eventos.forEach((e) => window.addEventListener(e, todo));
    return () => eventos.forEach((e) => window.removeEventListener(e, todo));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, r);

  // Si falla alguna lectura, la tarjeta no sale (cada sección ya enseña su propio aviso).
  if (marca.carga.cargando || marca.carga.fallo || archivos.carga.cargando || archivos.carga.fallo || branding.carga.cargando || branding.carga.fallo || musica.carga.cargando || musica.carga.fallo) return null;
  const m = marca.carga.datos;
  return (
    <ProgresoMarcaVista
      progreso={progresoMarca({
        marca: { tono: m.tono ?? null, cliente_ideal: m.cliente_ideal ?? null, oferta: m.oferta ?? null, competencia: m.competencia ?? null, logo_ruta: m.logo_ruta ?? null },
        archivos: archivos.carga.datos.archivos,
        branding: !!branding.carga.datos.branding,
        pistas: musica.carga.datos.pistas.length,
      })}
    />
  );
}

