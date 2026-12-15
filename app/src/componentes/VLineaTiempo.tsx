"use client";
// F8 (Versiones v2): la línea de tiempo del Reel con los trozos quitados (rayados). Pulsar uno pide confirmar y lo
// recupera con POST /api/ediciones/:id/cambios { recuperar_tramo } (gratis, sin Claude). Los cortes van en el reloj del
// Reel; uno sin reloj del Reel (cae fuera, p. ej. al principio del clip) se marca en ese borde.
import { useEffect, useRef, useState } from "react";
import { Scissors } from "lucide-react";
import { useIdioma } from "./Idioma";
import { duracion } from "@/lib/galeria-vista";
import { numeroCorto, posicionesCortes, type CorteVista, type PosicionCorte } from "@/lib/estudio-vista";

const BARRAS = Array.from({ length: 70 }, (_, i) => 18 + Math.abs(Math.sin(i * 1.7) * 70));

export function VLineaTiempo({ cortes, duracionReel, duracionClip, desactivado, alRecuperar }: { cortes: CorteVista[]; duracionReel: number; duracionClip: number; desactivado: boolean; alRecuperar: (id: string) => void }) {
  const { t, idioma } = useIdioma();
  const [preguntando, setPreguntando] = useState<PosicionCorte | null>(null);
  const botones = useRef(new Map<string, HTMLButtonElement>());
  const posiciones = posicionesCortes(cortes, duracionReel, duracionClip);
  const n = (x: number) => numeroCorto(x, idioma);
  const tramo = (p: PosicionCorte) =>
    p.borde ? { desde: n(p.corte.desde_clip), hasta: n(p.corte.hasta_clip) } : { desde: n(p.corte.desde_reel ?? 0), hasta: n(p.corte.hasta_reel ?? 0) };
  // La pregunta va siempre en el reloj del clip: en el del Reel el trozo quitado mide 0 (de 11,7 s a 11,7 s).
  const tramoClip = (p: PosicionCorte) => ({ desde: n(p.corte.desde_clip), hasta: n(p.corte.hasta_clip) });
  const etiqueta = (p: PosicionCorte) => t(p.borde === "inicio" ? "v2.est.corte_borde_inicio" : p.borde === "fin" ? "v2.est.corte_borde_fin" : "v2.est.corte_aria", tramo(p));

  function cancelar() {
    const id = preguntando?.id;
    setPreguntando(null);
    if (id) botones.current.get(id)?.focus();
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="v2-linea" role="group" aria-label={t("v2.est.linea_aria")}>
        <div className="v2-onda" aria-hidden="true">
          {BARRAS.map((h, i) => (
            <i key={i} style={{ height: `${h}%` }} />
          ))}
        </div>
        {posiciones.map((p) => (
          <button
            key={p.id}
            ref={(b) => {
              if (b) botones.current.set(p.id, b);
              else botones.current.delete(p.id);
            }}
            type="button"
            className="v2-corte"
            style={{ left: `${p.izquierda}%`, width: `${p.ancho}%` }}
            aria-label={etiqueta(p)}
            title={etiqueta(p)}
            disabled={desactivado}
            onClick={() => setPreguntando(p)}
          />
        ))}
        <span className="v2-marca-t" style={{ left: 6 }} aria-hidden="true">0:00</span>
        <span className="v2-marca-t" style={{ right: 6 }} aria-hidden="true">{duracion(duracionReel)}</span>
      </div>
      <div className="v2-leyenda">
        {posiciones.length ? (
          <>
            <span>
              <Scissors aria-hidden="true" className="!h-3.5 !w-3.5" />
              {t("v2.est.leyenda_rayado")}
            </span>
            <span>{t("v2.est.leyenda_pulsa")}</span>
          </>
        ) : (
          <span>{t("v2.est.sin_cortes")}</span>
        )}
      </div>
      {preguntando && <ConfirmarRecuperar pregunta={t("v2.est.recuperar_pregunta", tramoClip(preguntando))} alSi={() => { const id = preguntando.id; setPreguntando(null); alRecuperar(id); }} alNo={cancelar} />}
    </div>
  );
}

function ConfirmarRecuperar({ pregunta, alSi, alNo }: { pregunta: string; alSi: () => void; alNo: () => void }) {
  const { t } = useIdioma();
  const si = useRef<HTMLButtonElement>(null);
  useEffect(() => si.current?.focus(), []);
  return (
    <div role="alertdialog" aria-labelledby="v2-recuperar-p" aria-describedby="v2-recuperar-nota" className="aviso-caja info flex flex-col gap-2" onKeyDown={(e) => e.key === "Escape" && alNo()}>
      <p id="v2-recuperar-p" className="font-semibold">{pregunta}</p>
      <p id="v2-recuperar-nota" className="sub">{t("v2.est.recuperar_nota")}</p>
      <div className="flex flex-wrap gap-2">
        <button ref={si} type="button" className="btn btn-primario btn-peq" onClick={alSi}>{t("v2.est.recuperar")}</button>
        <button type="button" className="btn btn-borde btn-peq" onClick={alNo}>{t("v2.est.cancelar")}</button>
      </div>
    </div>
  );
}
