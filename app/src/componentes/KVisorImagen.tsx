"use client";
// Una imagen del carrusel en grande (slide, original o imagen por elegir). Escape cierra; el foco no sale del visor y vuelve
// a donde estaba al cerrar (como VisorCaptura de Páginas).
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useIdioma } from "./Idioma";

export function KVisorImagen({ src, titulo, alCerrar }: { src: string; titulo: string; alCerrar: () => void }) {
  const { t } = useIdioma();
  const cerrar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    const desbordeAntes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cerrar.current?.focus();
    return () => {
      document.body.style.overflow = desbordeAntes;
      antes?.focus?.();
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="car-visor-titulo"
      className="fixed inset-0 z-50 flex flex-col gap-3 bg-[#05070d]/95 p-3 text-white sm:p-6"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          alCerrar();
        }
        // Un solo botón: Tab se queda en él.
        if (e.key === "Tab") {
          e.preventDefault();
          cerrar.current?.focus();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) alCerrar();
      }}
    >
      <div className="flex items-center gap-2">
        <h2 id="car-visor-titulo" className="min-w-0 flex-1 font-bold [overflow-wrap:anywhere]">{titulo}</h2>
        <button ref={cerrar} type="button" className="btn btn-borde text-[var(--texto)] enabled:hover:text-[var(--primario)]" onClick={alCerrar}>
          <X aria-hidden="true" />
          {t("car.cerrar_visor")}
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center" onClick={(e) => e.target === e.currentTarget && alCerrar()}>
        <img src={src} alt={titulo} className="max-h-full max-w-full rounded-[12px] object-contain" />
      </div>
    </div>
  );
}
