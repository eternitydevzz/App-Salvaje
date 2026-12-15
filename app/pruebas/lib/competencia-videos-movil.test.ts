// @vitest-environment jsdom
// T1 · «Vídeos de la competencia» en móvil (docs/superpowers/specs/2026-12-14-competencia-videos-movil-design.md).
// La tabla pedía 648 px y se deslizaba de lado en cuanto su caja era más estrecha (390, 640 y 900–989 px con la barra
// lateral): rendimiento y duración quedaban fuera. Ahora la caja es un contenedor: con ≥ 672 px (@2xl) la tabla; si no,
// una lista con todo a la vista. El enlace dice a qué cuenta lleva.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { BCompetencia } from "@/componentes/BCompetencia";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const CUENTAS = [
  { id: "K1", usuario: "rival", media_vistas: 9477 },
  { id: "K2", usuario: "otra.cuenta", media_vistas: 1200 },
];
const VIDEOS = [
  { id: "V1", cuenta_competencia_id: "K1", url: "https://www.instagram.com/reel/a/", vistas: 1, veces_sobre_media: 1, duracion_s: 30 },
  { id: "V2", cuenta_competencia_id: "K2", url: "https://www.instagram.com/reel/b/", vistas: 9477, veces_sobre_media: 0.5, duracion_s: 70, gancho_tipo: "pregunta" },
  { id: "V3", cuenta_competencia_id: "K1", url: "https://www.instagram.com/reel/c/", vistas: 120000, veces_sobre_media: 4.25, duracion_s: 25 },
  { id: "V4", cuenta_competencia_id: "K9", url: "https://www.instagram.com/reel/d/", vistas: null, veces_sobre_media: null, duracion_s: null },
];
const fetchFalso = vi.fn(async (entrada: RequestInfo | URL) => {
  const url = String(entrada);
  if (url === "/api/competencia") return json({ competencia: CUENTAS });
  if (url === "/api/videos-competencia") return json({ videos: VIDEOS });
  if (url === "/api/reels") return json({ reels: [] });
  return json({ error: { codigo: "no_encontrado", mensaje: url } }, 404);
});

let raiz: Root;
let caja: HTMLDivElement;
async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 100; i++) {
    if (condicion()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error(`No llegó: ${que}`);
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchFalso);
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
});
afterEach(() => {
  raiz.unmount();
  caja.remove();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** Pinta la pantalla y devuelve la tarjeta «Vídeos de la competencia» con su lista ya cargada. */
async function tarjeta(idioma: "es" | "en" = "es"): Promise<HTMLElement> {
  localStorage.setItem("mclips_idioma", idioma);
  raiz.render(createElement(ProveedorIdioma, null, createElement(BCompetencia)));
  const titulo = idioma === "es" ? "Vídeos de la competencia" : "Competitor videos";
  let t: HTMLElement | null = null;
  await esperar(() => {
    t = ([...caja.querySelectorAll("h2")].find((h) => h.textContent === titulo)?.closest(".tarjeta") as HTMLElement) ?? null;
    // Espera también a las cuentas: sin ellas, el nombre de la cuenta aún no se conoce.
    return t?.querySelector("ul.videos-lista > li") && t.textContent?.includes("@otra.cuenta");
  }, "la lista de vídeos");
  return t!;
}

const clases = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/);

describe("Competencia · vídeos en móvil", () => {
  it("la caja es un contenedor: la tabla solo con ≥ 672 px de caja (@2xl) y la lista por debajo; nunca las dos a la vez", async () => {
    const t = await tarjeta();
    const tabla = t.querySelector("table")!;
    const lista = t.querySelector("ul.videos-lista")!;
    expect(clases(tabla)).toEqual(expect.arrayContaining(["hidden", "@2xl:table"]));
    expect(clases(lista)).toContain("@2xl:hidden");
    expect(clases(tabla.closest(".\\@container"))).toContain("@container");
    expect(tabla.querySelectorAll('th[scope="col"]').length).toBe(5);
  });

  it("la lista conserva el orden elegido y un elemento por vídeo", async () => {
    const t = await tarjeta();
    const urls = () => [...t.querySelectorAll("ul.videos-lista > li a[href]")].map((a) => a.getAttribute("href")!.slice(-2));
    expect(urls()).toEqual(["c/", "a/", "b/", "d/"]);
    const vistas = [...t.querySelectorAll('[role="group"] button')].find((b) => b.textContent === "Vistas") as HTMLButtonElement;
    vistas.click();
    // Por vistas: 120000, 9477, 1 y el null al final; coincide con la tabla.
    await esperar(() => urls().join() === "c/,b/,a/,d/", "orden por vistas");
    const tablaUrls = [...t.querySelectorAll("tbody tr a[href]")].map((a) => a.getAttribute("href")!.slice(-2));
    expect(urls()).toEqual(tablaUrls);
  });

  it("cada elemento lleva cuenta, rendimiento, chips, vistas, duración y el enlace al reel", async () => {
    const t = await tarjeta();
    const [c, a, b, d] = [...t.querySelectorAll("ul.videos-lista > li")] as HTMLElement[];
    expect(c.textContent).toContain("@rival");
    expect(c.querySelector(".chip.ok")?.textContent).toBe("4,25× sobre la media");
    expect([...c.querySelectorAll(".chip")].map((x) => x.textContent)).toContain("Sobre la media");
    expect(c.textContent).toContain("120.000 vistas");
    expect(c.textContent).toContain("0:25");
    expect(a.querySelector(".chip.gris")?.textContent).toBe("1× sobre la media");
    expect(a.textContent).not.toContain("Sobre la media");
    expect(a.textContent).toContain("1 vista");
    expect(a.textContent).not.toContain("1 vistas");
    // Chip del gancho.
    expect(b.textContent).toContain("@otra.cuenta");
    expect(b.textContent).toContain("9.477 vistas");
    expect(b.querySelector(".chip.morado")).not.toBeNull();
    expect(b.textContent).toContain("1:10");
  });

  it("un null no se pinta como 0: sin vistas ni duración no sale nada en su sitio", async () => {
    const t = await tarjeta();
    const d = [...t.querySelectorAll("ul.videos-lista > li")].at(-1) as HTMLElement;
    expect(d.textContent).not.toMatch(/vista|\b0\b|0:00/);
    expect(d.querySelector(".chip.gris")?.textContent).toBe("— sobre la media");
  });

  it("el enlace se toca bien (40 px) y dice a qué cuenta lleva, en la lista y en la tabla", async () => {
    const t = await tarjeta();
    const enlaceLista = t.querySelector("ul.videos-lista > li a[href]")!;
    expect(enlaceLista.getAttribute("aria-label")).toBe("Abrir el reel de @rival");
    expect(enlaceLista.textContent).toBe("Abrir el reel");
    expect(clases(enlaceLista)).toContain("!min-h-10");
    expect(enlaceLista.getAttribute("target")).toBe("_blank");
    const enlaceTabla = t.querySelector("tbody tr a[href]")!;
    expect(enlaceTabla.getAttribute("aria-label")).toBe("Abrir el reel de @rival");
    // Cuenta desconocida: el nombre accesible es el texto visible, sin «@» suelto.
    const ultimo = [...t.querySelectorAll("ul.videos-lista > li a[href]")].at(-1)!;
    expect(ultimo.getAttribute("aria-label")).toBeNull();
    expect(ultimo.textContent).toBe("Abrir el reel");
  });

  it("en inglés", async () => {
    const t = await tarjeta("en");
    const [c, a] = [...t.querySelectorAll("ul.videos-lista > li")] as HTMLElement[];
    expect(c.textContent).toContain("120,000 views");
    expect(a.textContent).toContain("1 view");
    expect(a.textContent).not.toContain("1 views");
    expect(c.querySelector("a[href]")!.getAttribute("aria-label")).toBe("Open the reel by @rival");
  });
});
