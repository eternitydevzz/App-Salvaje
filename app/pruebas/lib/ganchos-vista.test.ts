// Tarjeta «Ganchos: tú vs ellos» en Competencia (diseño 2026-12-14-etiquetas-gancho).
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { GanchosVista, type DatosGanchos } from "@/componentes/BGanchos";
import { traducir } from "@/i18n/textos";
import { TIPOS_GANCHO } from "@/lib/ganchos-calculos";
import { porcentaje } from "@/lib/formato-graficos";

const base: DatosGanchos = {
  tipos: [...TIPOS_GANCHO],
  ellos: [
    { id: "a", cuenta_competencia_id: "A", vistas: 4000, gancho_tipo: "dato" },
    { id: "b", cuenta_competencia_id: "A", vistas: 2000, gancho_tipo: "dato" },
    { id: "c", cuenta_competencia_id: "A", vistas: 1000, gancho_tipo: "pregunta" },
    { id: "d", cuenta_competencia_id: "A", vistas: 1000, gancho_tipo: null },
  ],
  tuyos: [{ id: "p", version_id: "v", vistas: 500, publicada_en: "2026-12-10T00:00:00Z", gancho_tipo: "pregunta" }],
  pendientes: { ellos: 1, tuyos: 0, total: 1 },
  tope: 40,
};
const pintar = (o: Partial<Parameters<typeof GanchosVista>[0]> = {}) =>
  renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(GanchosVista, { datos: base, confirmando: false, enviando: false, alPedir: () => {}, alConfirmar: () => {}, alCancelar: () => {}, ...o })));

describe("GanchosVista", () => {
  it("título y una fila por tipo usado, con el nombre traducido, las cuotas y las vistas medias", () => {
    const html = pintar();
    expect(html).toContain(traducir("es", "gch.titulo"));
    expect(html).toContain(traducir("es", "gch.tipo.dato"));
    expect(html).toContain(traducir("es", "gch.tipo.pregunta"));
    expect(html).not.toContain(traducir("es", "gch.tipo.historia"));
    // Dato: ellos 2 de 3 etiquetados (67 %), media 3.000; tú, ninguno.
    expect(html).toContain(porcentaje(2 / 3, "es", 0));
    expect(html).toContain("3.000");
    // Pregunta: tú 1 de 1 (100 %), media 500.
    expect(html).toContain(porcentaje(1, "es", 0));
    expect(html).toContain("500");
    // Primero el que más usan ellos.
    expect(html.indexOf(traducir("es", "gch.tipo.dato"))).toBeLessThan(html.indexOf(traducir("es", "gch.tipo.pregunta")));
  });

  it("con pendientes, el botón dice cuántos vídeos y cuántas llamadas; nada se pide sin confirmar", () => {
    const html = pintar();
    expect(html).toContain(traducir("es", "gch.etiquetar"));
    expect(html).toContain(traducir("es", "gch.pendientes", { n: 1, l: 1 }));
    expect(html).not.toContain('role="dialog"');
  });

  it("al confirmar, dice cuántas llamadas hará con la sesión de Claude y, si pasa del tope, que el resto va después", () => {
    const html = pintar({ confirmando: true, datos: { ...base, pendientes: { ellos: 50, tuyos: 3, total: 53 } } });
    expect(html).toContain('role="dialog"');
    expect(html).toContain(traducir("es", "gch.confirmar_texto", { n: 40 }));
    expect(html).toContain(traducir("es", "gch.tope", { total: 53, n: 40 }));
    expect(html).toContain(traducir("es", "gch.seguir", { n: 40 }));
  });

  it("sin pendientes no hay botón; sin nada etiquetado, el vacío", () => {
    const sinNada = pintar({ datos: { ...base, ellos: [], tuyos: [], pendientes: { ellos: 0, tuyos: 0, total: 0 } } });
    expect(sinNada).not.toContain(traducir("es", "gch.etiquetar"));
    expect(sinNada).toContain(traducir("es", "gch.nada"));
    const sinEtiquetas = pintar({ datos: { ...base, ellos: [{ ...base.ellos[3] }], tuyos: [] } });
    expect(sinEtiquetas).toContain(traducir("es", "gch.vacio"));
  });

  it("un trabajo en marcha se enseña en lugar del botón", () => {
    const html = pintar({ trabajo: createElement("span", null, "SIGUIENDO") });
    expect(html).toContain("SIGUIENDO");
    expect(html).not.toContain(traducir("es", "gch.etiquetar"));
  });
});
