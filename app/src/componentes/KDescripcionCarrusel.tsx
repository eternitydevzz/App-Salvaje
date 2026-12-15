"use client";
// «Descripción» del carrusel (C5): vista previa (2 llamadas a Claude) → confirmar → trabajo; luego la descripción con sus
// 5 hashtags y las 5 variaciones, cada una con «Copiar». Como Descripcion.tsx y Variaciones.tsx de la referencia.
import { useState } from "react";
import { Check, Copy, NotebookPen, Search } from "lucide-react";
import type { CarruselPublico } from "@/contratos/tipos";
import { CajaGasto, useDosPasos, type ErrorCarrusel } from "./KConfirmarGasto";
import { useIdioma } from "./Idioma";

export function BotonCopiar({ texto, que }: { texto: string; que: string }) {
  const { t } = useIdioma();
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-borde btn-peq"
      aria-label={t("car.copiar_que", { que })}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 1600);
        } catch {
          setCopiado(false);
        }
      }}
    >
      {copiado ? <Check className="i14" aria-hidden="true" /> : <Copy className="i14" aria-hidden="true" />}
      <span aria-live="polite">{copiado ? t("car.copiado") : t("car.copiar")}</span>
    </button>
  );
}

export function KDescripcionCarrusel({
  carrusel,
  activo,
  alTrabajo,
  alError,
}: {
  carrusel: CarruselPublico;
  activo: boolean;
  alTrabajo: (id: string) => void;
  alError: (e: ErrorCarrusel, texto: string) => void;
}) {
  const { t } = useIdioma();
  const dos = useDosPasos<{ trabajo_id: string }>(`/api/carruseles/${encodeURIComponent(carrusel.id)}/descripcion`, (r) => alTrabajo(r.trabajo_id), alError);
  const tiene = !!carrusel.descripcion?.trim();

  return (
    <section className="vidrio tarjeta flex min-w-0 flex-col gap-3" aria-labelledby="car-desc-titulo" data-car-descripcion>
      <div className="fila">
        <h2 id="car-desc-titulo" className="flex items-center gap-2 text-lg font-semibold"><NotebookPen className="text-[var(--primario)]" aria-hidden="true" />{t("car.descripcion")}</h2>
        <span className="sp" />
        {activo && !dos.previa && (
          <button type="button" className={`btn ${tiene ? "btn-borde" : "btn-primario"}`} data-car-desc-coste disabled={dos.preparando} onClick={() => void dos.pedir({})}>
            <Search aria-hidden="true" />
            {dos.preparando ? t("car.preparando") : tiene ? t("car.reescribir_descripcion") : t("car.escribir_descripcion")}
          </button>
        )}
      </div>
      <p className="sub">{t("car.descripcion_sub")}</p>
      {dos.previa && <CajaGasto previa={dos.previa} enviando={dos.enviando} alConfirmar={() => void dos.confirmar()} alCancelar={dos.cancelar} />}

      {tiene ? (
        <div className="flex flex-col gap-2 rounded-[14px] border border-[var(--borde)] p-3">
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{carrusel.descripcion}</p>
          <div className="fila"><span className="sp" /><BotonCopiar texto={carrusel.descripcion ?? ""} que={t("car.descripcion")} /></div>
        </div>
      ) : (
        <p className="sub">{t("car.descripcion_vacia")}</p>
      )}

      {carrusel.variaciones.length > 0 && (
        <>
          <h3 className="titulo-seccion">{t("car.variaciones")}</h3>
          <ol className="flex flex-col gap-2">
            {carrusel.variaciones.map((v, i) => (
              <li key={i} className="flex flex-col gap-2 rounded-[14px] border border-[var(--borde)] p-3">
                <span className="text-[12px] font-semibold text-[var(--texto-3)]">{t("car.variacion_n", { n: i + 1 })}</span>
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{v}</p>
                <div className="fila"><span className="sp" /><BotonCopiar texto={v} que={t("car.variacion_n", { n: i + 1 })} /></div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
