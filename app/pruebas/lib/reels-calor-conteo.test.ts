// Mapa de calor «Cuándo publicas» (diseño 2026-12-14-conteo-compacto): la media de vistas de una casilla es un
// recuento, sin decimales por debajo de mil («400», no «399,5»); desde mil, compacto con un decimal («14,9 mil»).
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { ReelsVista } from "@/componentes/CReels";
import type { ReelLista } from "@/lib/reels-calculos";

const AHORA = new Date("2026-12-14T12:00:00Z");
const r = (id: string, publicada_en: string, vistas: number): ReelLista => ({
  id, version_id: `V${id}`, tipo: "trial", publicada_en, retirada_en: null, gancho: `Gancho ${id}`,
  formato: "vertical_completo", estilo: null, duracion_s: 31, cuenta: "maestria", leida_en: "2026-12-14T11:00:00Z",
  vistas, likes: 1, comentarios: null, compartidos: null, guardados: null, vistas_hace_24h: null,
});
/** Lo que se ve en las casillas (el texto aria-hidden), sin el resumen para lectores de pantalla. */
const casillas = (reels: ReelLista[]) => {
  const html = renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(ReelsVista, { reels, ahora: AHORA })));
  return [...html.matchAll(/<td[^>]*>.*?<span aria-hidden="true">([^<]*)<\/span><\/td>/g)].map((m) => m[1]).filter(Boolean);
};

describe("mapa de calor · media de vistas como recuento", () => {
  it("por debajo de mil sale entera: 399 y 400 en la misma casilla → «400»", () => {
    const vistas = casillas([r("1", "2026-12-10T14:00:00Z", 399), r("2", "2026-12-10T14:30:00Z", 400)]);
    expect(vistas).toEqual(["400"]);
  });
  it("desde mil, compacto con un decimal: «14,9 mil»", () => {
    const vistas = casillas([r("1", "2026-12-10T14:00:00Z", 14_900), r("2", "2026-12-10T14:30:00Z", 14_898)]);
    expect(vistas).toEqual(["14,9 mil"]);
  });
});
