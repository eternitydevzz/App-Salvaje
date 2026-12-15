// @vitest-environment jsdom
// H36 (segunda auditoría, FR-046, regla 45): un vídeo por enlace de más de 5 GB no falla al pedirlo (202): su trabajo de
// descarga termina fallido con `archivo_grande`. La pantalla enseña la misma confirmación de tamaño que la subida local y,
// si se acepta, vuelve a pedir ese enlace con `aceptar_grande: true` (una sola vez, solo al pulsar).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { BVideos } from "@/componentes/BVideos";
import { traducir } from "@/i18n/textos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ENLACE = "https://ejemplo.com/enorme.mp4";
const MENSAJE = "«enorme.mp4» pesa 6,2 GB, más de 5 GB: tardará bastante y ocupará mucho. Si quieres guardarlo igualmente, vuelve a intentarlo aceptando el tamaño.";
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const ES = (c: Parameters<typeof traducir>[1], v?: Record<string, string | number>) => traducir("es", c, v);

let raiz: Root;
let caja: HTMLDivElement;
let posts: unknown[] = [];

async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 200; i++) {
    if (condicion()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  throw new Error(`No llegó: ${que}\n${caja.innerHTML.slice(0, 3000)}`);
}
const boton = (texto: string) => [...caja.querySelectorAll("button")].find((b) => b.textContent?.trim() === texto) ?? null;
function escribir(input: HTMLInputElement, valor: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, valor);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(() => {
  localStorage.setItem("mclips_idioma", "es");
  posts = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
      const url = String(entrada);
      const metodo = init?.method ?? "GET";
      if (url === "/api/brutos" && metodo === "POST") {
        const cuerpo = JSON.parse(String(init!.body));
        posts.push(cuerpo);
        return json({ trabajo_id: cuerpo.aceptar_grande ? "T2" : "T1" }, 202);
      }
      if (url === "/api/brutos") return json({ brutos: [] });
      if (url === "/api/videos-competencia") return json({ videos: [] });
      if (url === "/api/trabajos/T1") return json({ id: "T1", tipo: "descargar", estado: "fallido", progreso: 0.4, paso: null, resultado: { error: MENSAJE, codigo: "archivo_grande" } });
      if (url === "/api/trabajos/T2") return json({ id: "T2", tipo: "descargar", estado: "hecho", progreso: 1, paso: null, resultado: { datos: { bruto_id: "B9" } } });
      if (url.startsWith("/api/estructuras") || url.startsWith("/api/guiones")) return json({ estructuras: [], guiones: [] });
      return json({ error: { codigo: "no_encontrado", mensaje: url } }, 404);
    }),
  );
});
afterEach(async () => {
  await act(async () => raiz.unmount());
  caja.remove();
  vi.unstubAllGlobals();
});

async function pedirEnlace() {
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz.render(createElement(ProveedorIdioma, null, createElement(BVideos))));
  await esperar(() => caja.querySelector("input[value=enlace]"), "el formulario");
  await act(async () => (caja.querySelector("input[value=enlace]") as HTMLInputElement).click());
  await act(async () => escribir(caja.querySelector("#vid-ruta") as HTMLInputElement, ENLACE));
  await act(async () => boton(ES("b.vid.subir_boton"))!.click());
  await esperar(() => caja.querySelector("[role=alertdialog]"), "la confirmación de tamaño");
}

describe("Vídeos · enlace de más de 5 GB (H36)", () => {
  it("la descarga fallida por tamaño ofrece la confirmación de la subida local, con los GB", async () => {
    await pedirEnlace();
    const dialogo = caja.querySelector("[role=alertdialog]")!;
    expect(dialogo.textContent).toContain(ES("cont5.grande_titulo", { gb: "6,2" }));
    expect(dialogo.textContent).toContain(ENLACE);
    expect(posts).toEqual([{ url: ENLACE }]);
  });

  it("«Sí, subirlo» vuelve a pedir ese enlace con aceptar_grande: true, una sola vez", async () => {
    await pedirEnlace();
    await act(async () => boton(ES("cont5.grande_subir"))!.click());
    await esperar(() => posts.length === 2, "el segundo pedido");
    expect(posts[1]).toEqual({ url: ENLACE, aceptar_grande: true });
    await esperar(() => !caja.querySelector("[role=alertdialog]"), "que se cierre la confirmación");
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(posts).toHaveLength(2);
  });

  it("textos: trab_err.archivo_grande y trab_err.resultado_invalido en es/en; err6.archivo_grande alineado con el 409 nuevo", () => {
    for (const idioma of ["es", "en"] as const) {
      for (const clave of ["trab_err.archivo_grande", "trab_err.resultado_invalido"] as const) {
        expect(traducir(idioma, clave), `${idioma} ${clave}`).not.toBe(clave);
      }
    }
    expect(traducir("es", "trab_err.archivo_grande")).toContain("aceptando el tamaño");
    expect(traducir("en", "trab_err.archivo_grande")).toContain("accept the size");
    expect(traducir("es", "err6.archivo_grande")).toContain("vuelve a intentarlo aceptando el tamaño");
    expect(traducir("en", "err6.archivo_grande")).toContain("try again and accept the size");
  });

  it("«Cancelar» no vuelve a pedir nada", async () => {
    await pedirEnlace();
    await act(async () => boton(ES("cont5.grande_cancelar"))!.click());
    expect(caja.querySelector("[role=alertdialog]")).toBeNull();
    expect(posts).toHaveLength(1);
  });
});
