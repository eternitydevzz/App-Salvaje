// Capa visual tipo Arko (diseño 2026-12-14-capa-visual-arko): mini gráfica de los KPI en SVG propio.
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MiniLinea, puntosMiniLinea } from "@/componentes/MiniLinea";

describe("puntosMiniLinea", () => {
  it("reparte los días a lo ancho y escala de 0 al máximo; los null se saltan (no son 0)", () => {
    expect(puntosMiniLinea([0, null, 10], 100, 20)).toEqual([[0, 20], [100, 0]]);
    expect(puntosMiniLinea([5, 5], 100, 20)).toEqual([[0, 10], [100, 10]]); // todo igual: a media altura
  });
  it("con menos de 2 puntos con dato, nada", () => {
    expect(puntosMiniLinea([null, 3, null], 100, 20)).toEqual([]);
  });
});

describe("MiniLinea", () => {
  it("decorativa (aria-hidden), con línea y área; sin datos suficientes no sale", () => {
    const html = renderToStaticMarkup(createElement(MiniLinea, { valores: [1, 4, null, 2] }));
    expect(html).toContain('aria-hidden="true"');
    expect(html.match(/<path/g)).toHaveLength(2);
    expect(html).toContain("var(--primario)");
    expect(renderToStaticMarkup(createElement(MiniLinea, { valores: [null, 1] }))).toBe("");
  });
});
