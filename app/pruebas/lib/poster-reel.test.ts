// @vitest-environment jsdom
// Póster de reel con respaldo (diseño 2026-12-14-poster-reel): si /api/versiones/:id/poster falla, queda el icono de
// película sobre --panel-2, nunca una imagen rota; el mismo componente en el Top 5, la tarjeta de Reels e Inicio.
import { afterEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { PosterReel } from "@/componentes/PosterReel";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { ReelsVista } from "@/componentes/CReels";
import { Rendimiento } from "@/componentes/InicioRendimiento";
import type { ReelLista } from "@/lib/reels-calculos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;

let raiz: Root | null = null;
let caja: HTMLDivElement;
function montar(versionId: string | null) {
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  flushSync(() => raiz!.render(createElement(PosterReel, { versionId, className: "h-[48px] w-[27px] rounded-md" })));
}
const envolt = () => caja.querySelector("[data-poster-reel]") as HTMLElement;
const img = () => caja.querySelector("img");
const icono = () => caja.querySelector("svg");
async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 100; i++) {
    if (condicion()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error(`No llegó: ${que}`);
}

afterEach(() => {
  raiz?.unmount();
  raiz = null;
  caja?.remove();
});

describe("PosterReel", () => {
  it("pinta el póster de la versión (id codificado), decorativo y transparente hasta que carga", () => {
    montar("V 1/x");
    const i = img()!;
    expect(i.getAttribute("src")).toBe("/api/versiones/V%201%2Fx/poster");
    expect(i.getAttribute("alt")).toBe("");
    expect(i.getAttribute("loading")).toBe("lazy");
    expect(i.className).toContain("opacity-0");
    expect(envolt().getAttribute("aria-hidden")).toBe("true");
    expect(envolt().className).toContain("h-[48px] w-[27px] rounded-md");
    expect(envolt().className).toContain("bg-[var(--panel-2)]");
    expect(icono()).toBeNull();
  });

  it("cuando carga, se ve", async () => {
    montar("V1");
    img()!.dispatchEvent(new Event("load"));
    await esperar(() => !img()!.className.includes("opacity-0"), "el póster visible");
    expect(envolt().getAttribute("data-poster-reel")).toBe("listo");
  });

  it("si el póster falla, desaparece la imagen y queda el icono de película: nunca una imagen rota", async () => {
    montar("V1");
    img()!.dispatchEvent(new Event("error"));
    await esperar(() => img() === null, "el respaldo");
    expect(icono()).not.toBeNull();
    expect(envolt().getAttribute("data-poster-reel")).toBe("roto");
  });

  it("sin versión, el respaldo directamente y sin pedir nada", () => {
    montar(null);
    expect(img()).toBeNull();
    expect(icono()).not.toBeNull();
  });

  it("si cambia la versión tras un fallo, vuelve a intentarlo", async () => {
    montar("V1");
    img()!.dispatchEvent(new Event("error"));
    await esperar(() => img() === null, "el respaldo");
    flushSync(() => raiz!.render(createElement(PosterReel, { versionId: "V2", className: "h-[48px] w-[27px]" })));
    expect(img()?.getAttribute("src")).toBe("/api/versiones/V2/poster");
  });
});

describe("los tres sitios usan PosterReel", () => {
  const r = (id: string): ReelLista => ({
    id, version_id: `V${id}`, tipo: "trial", publicada_en: "2026-12-10T12:00:00Z", retirada_en: null, gancho: `Gancho ${id}`,
    formato: "vertical_completo", estilo: null, duracion_s: 31, cuenta: "maestria", leida_en: "2026-12-14T11:00:00Z",
    vistas: 100 * Number(id), likes: 1, comentarios: null, compartidos: null, guardados: null, vistas_hace_24h: null,
  });
  const cuenta = (html: string, s: string) => html.split(s).length - 1;

  it("Reels: Top 5 y tarjetas, cada póster dentro de su caja de respaldo", () => {
    const html = renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(ReelsVista, { reels: [r("1"), r("2")], ahora: new Date("2026-12-14T12:00:00Z") })));
    expect(cuenta(html, "/poster\"")).toBe(4); // 2 en el Top 5 + 2 tarjetas
    expect(cuenta(html, "data-poster-reel=")).toBe(4);
  });

  it("Inicio · lo mejor del periodo", () => {
    const html = renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(Rendimiento, {
      lecturas: [{ id: "1", publicacion_id: "1", leida_en: "2026-12-10T10:00:00Z", vistas: 500, likes: 5, comentarios: null, compartidos: null, guardados: null }],
      publicaciones: [{ id: "1", estado: "publicada", version_id: "V1", publicada_en: "2026-12-09T08:00:00Z" }],
      reels: [r("1")], hoy: "2026-12-14", diaDe: (iso: string) => iso.slice(0, 10),
    })));
    expect(cuenta(html, "/poster\"")).toBe(1);
    expect(cuenta(html, "data-poster-reel=")).toBe(1);
  });
});
