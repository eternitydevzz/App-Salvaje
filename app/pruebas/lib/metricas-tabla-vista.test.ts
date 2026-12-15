// @vitest-environment jsdom
// Tabla de lecturas de Métricas (diseño 2026-12-14-tabla-lecturas): una fila por publicación con su última lectura,
// «Historial (n)» con aria-expanded que abre las anteriores de 12 en 12, y un tope de 10 publicaciones con «Ver más».
// La vista de escritorio (tabla) y la de móvil (tarjetas) están las dos en el DOM: se comprueba cada una por separado.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { TablaLecturas } from "@/componentes/CMetricas";
import { traducir } from "@/i18n/textos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const ES = (c: Parameters<typeof traducir>[1], v?: Record<string, string | number>) => traducir("es", c, v);

// 15 publicaciones con 30 lecturas cada una (una por hora); la P00 es la más reciente.
const PUBS = Array.from({ length: 15 }, (_, i) => `P${String(i).padStart(2, "0")}`);
const fechas = new Map(PUBS.map((p, i) => [p, `2026-12-${String(14 - i).padStart(2, "0")}T08:00:00Z`]));
const lecturas = PUBS.flatMap((p) =>
  Array.from({ length: 30 }, (_, h) => ({
    id: `${p}-L${String(h).padStart(2, "0")}`,
    publicacion_id: p,
    leida_en: new Date(Date.UTC(2026, 11, 15) + h * 3_600_000).toISOString(),
    vistas: h === 29 ? null : 1000 + h,
    likes: 5,
    comentarios: null,
    compartidos: 1,
    guardados: 2,
    retencion: null,
  })),
);

let raiz: Root;
let caja: HTMLDivElement;
beforeEach(async () => {
  localStorage.setItem("mclips_idioma", "es");
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => {
    raiz.render(
      createElement(ProveedorIdioma, null, createElement(TablaLecturas, { lecturas, fechas, nombre: (id: string) => `pub ${id}`, marcas: (m: { publicacion_id: string }) => createElement("span", { className: "marca" }, `marca ${m.publicacion_id}`) })),
    );
  });
});
afterEach(async () => {
  await act(async () => raiz.unmount());
  caja.remove();
});

const tabla = () => caja.querySelector("table")!;
const movil = () => caja.querySelector("ul")!;
const botones = (dentro: Element, texto: string) => [...dentro.querySelectorAll("button")].filter((b) => b.textContent?.trim() === texto);
const pulsar = async (b: HTMLElement) => act(async () => b.click());

describe("TablaLecturas", () => {
  it("una fila por publicación (su última lectura), solo 10 de entrada, y null como «no disponible»", () => {
    const filas = [...tabla().querySelectorAll("tbody tr")];
    expect(filas).toHaveLength(10);
    expect(filas[0].textContent).toContain("pub P00");
    expect(filas[9].textContent).toContain("pub P09");
    expect(tabla().textContent).not.toContain("pub P10");
    // La última lectura de cada publicación es la L29 (vistas null): «no disponible», nunca 0.
    expect(filas[0].textContent).toContain(ES("c.met_no_disponible"));
    expect(filas[0].textContent).not.toContain("1029");
    // Las marcas (chips y «Marcar como ganador») van una vez por publicación, en su fila.
    expect(tabla().querySelectorAll(".marca")).toHaveLength(10);
    expect(movil().querySelectorAll(":scope > li")).toHaveLength(10);
    expect(caja.textContent).toContain(ES("c.met_pubs_cuenta", { n: 10, total: 15 }));
  });

  it("«Ver más publicaciones» enseña el resto y deja el foco en la primera nueva", async () => {
    const [mas] = botones(tabla().closest("[data-vista]")!, ES("c.met_pubs_mas", { n: 5 }));
    expect(mas).toBeTruthy();
    await pulsar(mas);
    expect(tabla().querySelectorAll("tbody tr")).toHaveLength(15);
    expect(botones(caja, ES("c.met_pubs_mas", { n: 5 }))).toHaveLength(0);
    expect(document.activeElement?.textContent).toContain("pub P10");
    expect(tabla().contains(document.activeElement)).toBe(true);
  });

  it("«Historial (29)» es un botón con aria-expanded que abre las anteriores de 12 en 12", async () => {
    const hist = tabla().querySelector<HTMLButtonElement>("button[aria-expanded]")!;
    expect(hist.textContent).toContain(ES("c.met_historial_ver", { n: 29 }));
    expect(hist.getAttribute("aria-expanded")).toBe("false");
    expect(hist.getAttribute("aria-label")).toBe(ES("c.met_historial_aria", { nombre: "pub P00", n: 29 }));
    await pulsar(hist);
    expect(hist.getAttribute("aria-expanded")).toBe("true");
    const historial = () => [...tabla().querySelectorAll("tbody tr[data-historial]")];
    expect(historial()).toHaveLength(12);
    expect(historial()[0].textContent).toContain("1.028"); // la anterior a la última, primero (miles también en 4 cifras)
    const mas = () => botones(tabla().closest("[data-vista]")!, ES("c.met_historial_mas", { n: 17 }))[0];
    await pulsar(mas());
    expect(historial()).toHaveLength(24);
    expect(document.activeElement?.closest("tr")).toBe(historial()[12]);
    await pulsar(botones(tabla().closest("[data-vista]")!, ES("c.met_historial_mas", { n: 5 }))[0]);
    expect(historial()).toHaveLength(29);
    expect(tabla().textContent).not.toContain(ES("c.met_historial_mas", { n: 0 }));
    // Se cierra con el mismo botón.
    await pulsar(hist);
    expect(hist.getAttribute("aria-expanded")).toBe("false");
    expect(historial()).toHaveLength(0);
  });

  it("en móvil, el historial se abre dentro de la tarjeta", async () => {
    const tarjeta = movil().querySelector(":scope > li")!;
    const hist = tarjeta.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
    await pulsar(hist);
    expect(tarjeta.querySelectorAll("[data-historial]")).toHaveLength(12);
  });

  it("una publicación con una sola lectura no tiene botón de historial", async () => {
    await act(async () => {
      raiz.render(createElement(ProveedorIdioma, null, createElement(TablaLecturas, { lecturas: [lecturas[0]], fechas, nombre: (id: string) => id, marcas: () => null })));
    });
    expect(caja.querySelectorAll("button[aria-expanded]")).toHaveLength(0);
    expect(tabla().querySelectorAll("tbody tr")).toHaveLength(1);
  });
});
