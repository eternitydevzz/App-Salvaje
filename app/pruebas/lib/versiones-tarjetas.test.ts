// @vitest-environment jsdom
// R3-11: cada tarjeta de versión enseña un fotograma real de su vídeo (GET /api/versiones/:id/video), no solo un fondo azul.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { BVersiones } from "@/componentes/BVersiones";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;

const CLIP = { id: "C1", inicio_s: 0, fin_s: 6, puntuacion: 0.9, bruto_id: "B1" };
const VERSIONES = [
  { id: "V1", formato: "titulo_arriba", limpio: true, gancho: null, descripcion: null },
  { id: "V2", formato: "zoom", limpio: true, gancho: null, descripcion: null },
];
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const fetchFalso = vi.fn(async (entrada: RequestInfo | URL) => {
  const url = String(entrada);
  if (url === "/api/clips") return json({ clips: [CLIP] });
  if (url === "/api/estilos") return json({ estilos: [] });
  if (url.endsWith("/paginas")) return json({ paginas: [], buscado_en: null });
  if (url === "/api/clips/C1/versiones") return json({ versiones: VERSIONES });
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

afterEach(() => {
  raiz.unmount();
  caja.remove();
  vi.unstubAllGlobals();
});

describe("Versiones · tarjetas con fotograma", () => {
  it("cada tarjeta lleva el vídeo de su versión, mudo, sin cargarlo entero y en su segundo 1", async () => {
    localStorage.setItem("mclips_idioma", "es");
    vi.stubGlobal("fetch", fetchFalso);
    window.history.replaceState(null, "", "/versiones?clip=C1");
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
    raiz.render(createElement(ProveedorIdioma, null, createElement(BVersiones)));
    await esperar(() => caja.querySelectorAll("ol video").length === 2, "los fotogramas");
    const videos = [...caja.querySelectorAll("ol video")] as HTMLVideoElement[];
    expect(videos.map((v) => v.getAttribute("src"))).toEqual(["/api/versiones/V1/video#t=1", "/api/versiones/V2/video#t=1"]);
    for (const v of videos) {
      expect(v.muted).toBe(true);
      expect(v.getAttribute("preload")).toBe("metadata");
      expect(v.hasAttribute("playsinline")).toBe(true);
      expect(v.getAttribute("aria-hidden")).toBe("true"); // el nombre de la tarjeta ya lo dice «Versión n»
    }
  });
});
