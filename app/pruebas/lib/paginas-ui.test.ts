// FR-043 fase C: páginas oficiales en Versiones. Lógica pura (cuerpo de «editar», contradicciones, estado de cada página)
// y la lista pintada en el servidor (capturas con zoom, aviso de contradicción, un selector por hueco del estilo).
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { ConfirmarMontaje, ListaPaginas, VisorCaptura } from "@/componentes/PPaginas";
import { cuerpoEditar, contradicciones, estadoPagina, urlCaptura, claveAvisoContradiccion, type PaginaVista } from "@/lib/paginas-ui";
import { traducir } from "@/i18n/textos";

const P1: PaginaVista = { id: "p1", nombre: "Ejemplo Pro", url: "https://www.ejemplo.com/precios", frase: "cuesta 5 euros", captura: true, contradice: true, explicacion: "La página dice 19 €." };
const P2: PaginaVista = { id: "p2", nombre: "Ejemplo Org", url: "https://www.ejemplo.org/", frase: "es gratis", captura: true, contradice: false, explicacion: "Coincide." };
const P3: PaginaVista = { id: "p3", nombre: "Sin foto", url: "https://sinfoto.example/", frase: "algo", captura: false, contradice: null, explicacion: null };
const PAGINAS = [P1, P2, P3];

const pintar = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ProveedorIdioma, null, el));

describe("paginas-ui · lógica", () => {
  it("cuerpoEditar: solo huecos del estilo con una página que tiene captura; sin elección, sin `paginas`", () => {
    expect(cuerpoEditar("e1", {}, ["producto"], PAGINAS)).toEqual({ estilo_id: "e1" });
    expect(cuerpoEditar("e1", { producto: "p1", otro: "p2" }, ["producto"], PAGINAS)).toEqual({ estilo_id: "e1", paginas: { producto: "p1" } });
    expect(cuerpoEditar("e1", { producto: "p3" }, ["producto"], PAGINAS)).toEqual({ estilo_id: "e1" });
    expect(cuerpoEditar("e1", { producto: "p9" }, ["producto"], PAGINAS)).toEqual({ estilo_id: "e1" });
    expect(cuerpoEditar("e1", { producto: "" }, ["producto"], PAGINAS)).toEqual({ estilo_id: "e1" });
  });

  it("contradicciones: solo las que contradicen de verdad (null no cuenta)", () => {
    expect(contradicciones(PAGINAS).map((p) => p.id)).toEqual(["p1"]);
    expect(contradicciones([P2, P3])).toEqual([]);
  });

  it("estadoPagina: contradice → mal, coincide → ok, sin comprobar → gris", () => {
    expect(estadoPagina(P1)).toEqual({ clave: "pag.contradice", clase: "mal" });
    expect(estadoPagina(P2)).toEqual({ clave: "pag.coincide", clase: "ok" });
    expect(estadoPagina(P3)).toEqual({ clave: "pag.sin_comprobar", clase: "gris" });
  });

  it("urlCaptura codifica el clip y cambia con cada búsqueda", () => {
    expect(urlCaptura("a b", "p1", "2026-12-11T10:00:00Z")).toBe("/api/clips/a%20b/paginas/p1/captura?v=2026-12-11T10%3A00%3A00Z");
  });

  it("claveAvisoContradiccion: singular y plural", () => {
    expect(claveAvisoContradiccion(1)).toBe("pag.aviso_una");
    expect(claveAvisoContradiccion(2)).toBe("pag.aviso_varias");
  });

  it("los textos existen en los dos idiomas y son distintos", () => {
    for (const k of ["pag.titulo", "pag.sub", "pag.buscar", "pag.buscar_otra_vez", "pag.buscando", "pag.trabajo", "pag.ninguna", "pag.elige_clip", "pag.contradice", "pag.coincide", "pag.sin_comprobar", "pag.sin_captura", "pag.ampliar", "pag.captura_de", "pag.en_video", "pag.huecos", "pag.hueco", "pag.la_del_estilo", "pag.aviso_una", "pag.aviso_varias", "pag.confirmar", "pag.montar_igual", "pag.no_montar", "pag.cerrar", "pag.abrir"] as const) {
      expect(traducir("en", k), k).not.toBe(k);
      expect(traducir("en", k), k).not.toBe(traducir("es", k));
    }
  });
});

describe("ListaPaginas", () => {
  const html = pintar(createElement(ListaPaginas, { clipId: "c1", paginas: PAGINAS, buscadoEn: "2026-12-11T10:00:00Z", huecos: ["producto"], eleccion: { producto: "p1" }, alElegir: () => {}, alAmpliar: () => {}, desactivado: false }));

  it("cada página con su nombre, su URL en un enlace que abre fuera y lo que se dice en el vídeo", () => {
    expect(html).toContain("Ejemplo Pro");
    expect(html).toMatch(/<a [^>]*href="https:\/\/www\.ejemplo\.com\/precios"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
    expect(html).toContain("cuesta 5 euros");
  });

  it("la contradicción sale como aviso con su explicación; las demás, con su chip", () => {
    expect(html).toContain(traducir("es", "pag.contradice"));
    expect(html).toContain("La página dice 19 €.");
    expect(html).toContain(traducir("es", "pag.coincide"));
    expect(html).toContain(traducir("es", "pag.sin_comprobar"));
    expect(html).toContain(traducir("es", "pag.aviso_una"));
  });

  it("la captura es un botón que la amplía, con nombre accesible; sin captura, lo dice", () => {
    expect(html).toContain(`aria-label="${traducir("es", "pag.ampliar", { nombre: "Ejemplo Pro" })}"`);
    expect(html).toContain('src="/api/clips/c1/paginas/p1/captura?v=2026-12-11T10%3A00%3A00Z"');
    expect(html).toContain(traducir("es", "pag.sin_captura"));
  });

  it("un selector por hueco, con «la del estilo» y solo las páginas con captura", () => {
    expect(html).toContain(traducir("es", "pag.hueco", { hueco: "producto" }));
    expect(html).toContain(traducir("es", "pag.la_del_estilo"));
    const select = /<select[^>]*>([\s\S]*?)<\/select>/.exec(html)![1];
    expect(select).toContain('value="p1" selected=""');
    expect(select).toContain('value="p2"');
    expect(select).not.toContain('value="p3"');
  });

  it("sin huecos en el estilo, no hay selectores", () => {
    const sin = pintar(createElement(ListaPaginas, { clipId: "c1", paginas: PAGINAS, buscadoEn: null, huecos: [], eleccion: {}, alElegir: () => {}, alAmpliar: () => {}, desactivado: false }));
    expect(sin).not.toContain("<select");
  });

  it("sin páginas encontradas, lo dice", () => {
    const vacio = pintar(createElement(ListaPaginas, { clipId: "c1", paginas: [], buscadoEn: "2026-12-11T10:00:00Z", huecos: ["producto"], eleccion: {}, alElegir: () => {}, alAmpliar: () => {}, desactivado: false }));
    expect(vacio).toContain(traducir("es", "pag.ninguna"));
  });
});

describe("VisorCaptura", () => {
  it("es un diálogo modal con título, la imagen grande y un botón de cerrar", () => {
    const html = pintar(createElement(VisorCaptura, { src: "/x.jpg", nombre: "Ejemplo Pro", url: "https://www.ejemplo.com/precios", alCerrar: () => {} }));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain(traducir("es", "pag.captura_de", { nombre: "Ejemplo Pro" }));
    expect(html).toContain('src="/x.jpg"');
    expect(html).toContain(traducir("es", "pag.cerrar"));
    // Empieza ajustada a la pantalla; un botón (con aria-pressed) la pone a tamaño real para leer el dato.
    expect(html).toContain(traducir("es", "pag.tamano_real"));
    expect(html).toContain('aria-pressed="false"');
    for (const k of ["pag.tamano_real", "pag.ajustar"] as const) expect(traducir("en", k)).not.toBe(traducir("es", k));
  });
});

describe("ConfirmarMontaje", () => {
  it("avisa con role=alertdialog y deja montar igualmente o no montar; nombra las páginas que contradicen", () => {
    const html = pintar(createElement(ConfirmarMontaje, { paginas: [P1], alMontar: () => {}, alCancelar: () => {} }));
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain(traducir("es", "pag.confirmar"));
    expect(html).toContain("Ejemplo Pro");
    expect(html).toContain(traducir("es", "pag.montar_igual"));
    expect(html).toContain(traducir("es", "pag.no_montar"));
  });
});
