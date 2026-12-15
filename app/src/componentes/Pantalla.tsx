"use client";
// Marco común de las pantallas: título y, mientras no esté construida, el aviso de «en construcción».
// F1: el título se ve en la cabecera azul; aquí queda solo para lectores de pantalla (sr-only), como pidió el dueño el 10-dic.
import type { ClaveTexto } from "@/i18n/textos";
import { useIdioma } from "./Idioma";

export function Pantalla({ titulo, children }: { titulo: ClaveTexto; children?: React.ReactNode }) {
  const { t } = useIdioma();
  return (
    <section className="flex flex-col gap-4" aria-labelledby="titulo-pantalla">
      <h1 id="titulo-pantalla" className="sr-only">{t(titulo)}</h1>
      {children ?? <p className="sub">{t("pantalla.en_construccion")}</p>}
    </section>
  );
}
