// @vitest-environment jsdom
// Ensayo R3-11 (11-dic, hallazgo 2): tras «Transcribir» un reel de la competencia, su fila seguía en «Sin transcribir»
// hasta recargar la página: al terminar solo se volvían a leer los brutos, no los vídeos de la competencia (cuya
// `transcripcion` decide el chip). La pantalla Vídeos de verdad, en jsdom, con fetch simulado.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { BVideos } from "@/componentes/BVideos";
import { traducir } from "@/i18n/textos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const URL_REEL = "https://www.instagram.com/reel/ABC/";
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
let transcrito = false;
const fetchFalso = vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = String(entrada);
  const metodo = init?.method ?? "GET";
  if (url === "/api/brutos") return json({ brutos: [{ id: "B1", origen: "url", url: URL_REEL, ruta: "brutos/B1/original.mp4", duracion_s: 46, transcripcion_ruta: transcrito ? "brutos/B1/transcripcion.json" : null }] });
  if (url === "/api/videos-competencia") return json({ videos: [{ id: "V1", url: URL_REEL, vistas: 1000, duracion_s: 46, transcripcion: transcrito ? "Hola a todos" : null }] });
  if (url === "/api/transcripciones" && metodo === "POST") return json({ trabajo_id: "T1" }, 202);
  if (url === "/api/trabajos/T1") {
    transcrito = true;
    return json({ id: "T1", tipo: "transcribir", estado: "hecho", progreso: 1, paso: null, resultado: { datos: {} } });
  }
  if (url.startsWith("/api/estructuras") || url.startsWith("/api/guiones")) return json({ estructuras: [], guiones: [] });
  return json({ error: { codigo: "no_encontrado", mensaje: url } }, 404);
});

let raiz: Root;
let caja: HTMLDivElement;
async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 150; i++) {
    if (condicion()) return;
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
  }
  throw new Error(`No llegó: ${que}`);
}
const filaReel = () => [...caja.querySelectorAll("li")].find((li) => li.querySelector(`a[href="${URL_REEL}"]`)) ?? null;

beforeEach(() => localStorage.setItem("mclips_idioma", "es"));
afterEach(async () => {
  await act(async () => raiz.unmount());
  caja.remove();
  vi.unstubAllGlobals();
});

describe("Vídeos · transcribir un reel de la competencia", () => {
  it("al terminar, su fila pasa a «Transcrito» sin recargar la página", async () => {
    vi.stubGlobal("fetch", fetchFalso);
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
    await act(async () => raiz.render(createElement(ProveedorIdioma, null, createElement(BVideos))));
    await esperar(() => filaReel()?.textContent?.includes(traducir("es", "b.vid.sin_transcribir")), "la fila del reel sin transcribir");
    const boton = [...filaReel()!.querySelectorAll("button")].find((b) => b.textContent?.trim() === traducir("es", "b.vid.transcribir"))!;
    await act(async () => boton.click());
    await esperar(() => transcrito && !filaReel()?.querySelector("button[disabled]"), "que termine");
    await esperar(() => filaReel()?.textContent?.includes(traducir("es", "b.vid.transcrito")), "el chip «Transcrito» en la fila del reel");
    expect(filaReel()!.textContent).not.toContain(traducir("es", "b.vid.sin_transcribir"));
  });
});

// Revisión de código (11-dic): recargar la lista de la competencia la ponía en «cargando», se desmontaban las filas y el
// error de la descarga (con su ayuda N4) se perdía en una fila que ya no estaba.
describe("Vídeos · falla la descarga de un reel de la competencia", () => {
  it("el error se queda a la vista en su fila, con la ayuda de subirlo a mano", async () => {
    const URL2 = "https://www.instagram.com/reel/ROTO/";
    let lecturasComp = 0;
    vi.stubGlobal("fetch", vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = String(entrada);
      const metodo = init?.method ?? "GET";
      if (url === "/api/brutos" && metodo === "POST") return json({ trabajo_id: "T2" }, 202);
      if (url === "/api/brutos") return json({ brutos: [] });
      if (url === "/api/videos-competencia" && lecturasComp++ > 0) await new Promise((r) => setTimeout(r, 80)); // una red real tarda
      if (url === "/api/videos-competencia") return json({ videos: [{ id: "V2", url: URL2, vistas: 1000, duracion_s: 46, transcripcion: null }] });
      if (url === "/api/trabajos/T2") return json({ id: "T2", tipo: "descargar", estado: "fallido", progreso: 0, paso: null, resultado: { error: "El enlace no se pudo bajar (HTTP 404)." } });
      if (url.startsWith("/api/estructuras") || url.startsWith("/api/guiones")) return json({ estructuras: [], guiones: [] });
      return json({ error: { codigo: "no_encontrado", mensaje: url } }, 404);
    }));
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
    await act(async () => raiz.render(createElement(ProveedorIdioma, null, createElement(BVideos))));
    const fila = () => [...caja.querySelectorAll("li")].find((li) => li.querySelector(`a[href="${URL2}"]`)) ?? null;
    await esperar(() => fila(), "la fila del reel");
    const boton = [...fila()!.querySelectorAll("button")].find((b) => b.textContent?.trim() === traducir("es", "b.vid.transcribir"))!;
    const original = fila();
    let quitada = false;
    const obs = new MutationObserver((ms) => { for (const m of ms) for (const n of m.removedNodes) if (n === original || (n as Element).contains?.(original)) quitada = true; });
    obs.observe(caja, { childList: true, subtree: true });
    await act(async () => boton.click());
    await esperar(() => fila()?.textContent?.includes("HTTP 404"), "el error de la descarga en la fila");
    obs.disconnect();
    // Sigue a la vista un rato después (no lo borra una recarga que desmonta la fila).
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    expect(quitada, "la fila no se desmonta al recargar").toBe(false);
    expect(fila()!.textContent).toContain("HTTP 404");
    expect(fila()!.textContent).toContain(traducir("es", "n4.descarga_ayuda").slice(0, 20));
  });
});
