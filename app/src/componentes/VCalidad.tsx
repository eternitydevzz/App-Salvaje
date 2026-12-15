"use client";
// F8 (Versiones v2): el control de calidad de una edición (semáforo y sus medidas, Q1 del motor) en el idioma de la
// interfaz, con «Pedir a Claude que lo arregle» (manda al chat un texto fijo con los arreglos de lo que no está en verde).
import { WandSparkles } from "lucide-react";
import { useIdioma } from "./Idioma";
import { claseInsignia, resumenCalidad, type Calidad } from "@/lib/estudio-vista";

export function VCalidad({ calidad, desactivado, alArreglar }: { calidad: Calidad | null; desactivado: boolean; alArreglar: () => void }) {
  const { t, idioma } = useIdioma();
  const r = calidad ? resumenCalidad(calidad) : null;
  return (
    <section className="tarjeta !bg-[var(--panel-2)] !px-4 !py-3.5" aria-labelledby="v2-calidad-t">
      <div className="fila mb-2">
        <h2 id="v2-calidad-t" className="titulo-seccion">{t("v2.est.calidad")}</h2>
        <span className="sp" />
        {calidad && r && <span className={`chip ${claseInsignia(r)}`}>{t("v2.est.verdes", { n: r.verdes, m: r.total })}</span>}
      </div>
      {calidad ? (
        <>
          <ul className="v2-semaforo">
            {calidad.medidas.map((m) => (
              <li key={m.id}>
                <span className={`v2-pt ${m.estado}`} aria-hidden="true" />
                <span className="sr-only">{m.estado === "sin_medir" ? t("v2.est.sin_medir") : t(`v2.est.estado_${m.estado}`)}: </span>
                <span className="min-w-0 [overflow-wrap:anywhere]">{idioma === "en" ? m.texto_en : m.texto_es}</span>
              </li>
            ))}
          </ul>
          {r && r.arreglables > 0 && (
            <button type="button" className="btn btn-borde btn-peq mt-2.5" onClick={alArreglar} disabled={desactivado}>
              <WandSparkles aria-hidden="true" className="!h-3.5 !w-3.5" />
              {t("v2.est.arreglar")}
            </button>
          )}
        </>
      ) : (
        <p className="sub">{t("v2.est.sin_calidad")}</p>
      )}
    </section>
  );
}
