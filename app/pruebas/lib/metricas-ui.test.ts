// N2 · Métricas (FR-034): en cada publicación publicada, «Resubir» (a Publicar con su versión) y la línea de «Pasar al feed».
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { PublicadasVista, publicadasParaResubir, textoResultadoLectura } from "@/componentes/CMetricas";
import { traducir } from "@/i18n/textos";

const pubs = [
  { id: "P1", estado: "publicada", version_id: "V1", cuenta_social_id: "C", publicada_en: "2026-12-08T18:00:05Z", creado_en: "2026-12-08T17:00:00Z" },
  { id: "P2", estado: "pendiente", version_id: "V2", cuenta_social_id: "C", publicada_en: null, creado_en: "2026-12-08T17:00:00Z" },
  { id: "P3", estado: "fallida", version_id: "V3", cuenta_social_id: "C", publicada_en: null, creado_en: "2026-12-08T17:00:00Z" },
  { id: "P4", estado: "publicada", version_id: null, cuenta_social_id: "C", publicada_en: "2026-12-07T18:00:00Z", creado_en: "2026-12-07T17:00:00Z" },
];

describe("publicadasParaResubir", () => {
  it("solo las publicadas; el enlace lleva a /publicar?version=<version_id> (sin versión, sin enlace)", () => {
    expect(publicadasParaResubir(pubs)).toEqual([
      { id: "P1", enlace: "/publicar?version=V1" },
      { id: "P4", enlace: null },
    ]);
  });

  it("codifica el id de la versión en el enlace", () => {
    expect(publicadasParaResubir([{ ...pubs[0], version_id: "a b&c" }])[0].enlace).toBe("/publicar?version=a%20b%26c");
  });
});

describe("PublicadasVista", () => {
  it("cada publicada lleva «Resubir» y la línea de «Pasar al feed» a mano; las demás no salen", () => {
    const html = renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(PublicadasVista, { pubs, nombre: (id: string) => `pub ${id}` })));
    expect(html).toContain("pub P1");
    expect(html).not.toContain("pub P2");
    expect(html).not.toContain("pub P3");
    expect(html).toContain('href="/publicar?version=V1"');
    expect(html.split(`>${traducir("es", "n2.resubir")}</a>`).length - 1).toBe(1); // P4 no tiene versión: sin enlace
    expect(html.split("hazlo a mano en Instagram (la app nunca lo hace sola)").length - 1).toBe(2);
  });

  it("sin publicadas no pinta nada", () => {
    const html = renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(PublicadasVista, { pubs: [pubs[1]], nombre: (id: string) => id })));
    expect(html).toBe("");
  });
});

describe("textoResultadoLectura", () => {
  it("añade cuántas pendientes cambiaron de estado (regla 37) solo si hay alguna", () => {
    const t = (c: string, v?: Record<string, string | number>) => traducir("es", c as never, v);
    expect(textoResultadoLectura({ lecturas: 2, sin_datos: [], actualizadas: 0 }, t)).toBe(t("c.met_resultado", { n: 2 }));
    expect(textoResultadoLectura({ lecturas: 2, sin_datos: ["X"], actualizadas: 1 }, t)).toBe(
      `${t("c.met_resultado", { n: 2 })} ${t("c.met_sin_datos_pubs", { n: 1 })} ${t("n2.actualizadas", { n: 1 })}`,
    );
  });

  it("los textos n2 existen en es y en", () => {
    for (const c of ["n2.resubir", "n2.feed", "n2.actualizadas", "n2.publicadas_titulo"]) {
      expect(traducir("es", c as never)).not.toBe(c);
      expect(traducir("en", c as never)).not.toBe(c);
    }
    expect(traducir("es", "n2.feed" as never)).toBe("Para pasarla al feed, hazlo a mano en Instagram (la app nunca lo hace sola).");
  });
});
