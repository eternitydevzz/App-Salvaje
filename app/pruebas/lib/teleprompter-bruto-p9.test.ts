// @vitest-environment jsdom
// P9 (FR-016): «El sistema DEBE ofrecer teleprompter para grabar el guion, y permitir llevar el bruto al Editor.»
// En la app: guion → «Teleprompter» (el texto a pantalla completa) → «Subir el bruto» cierra el teleprompter y lleva al
// formulario de subida → el bruto subido sale en la lista → sus clips llevan a Versiones, donde está el Editor.
// Desde la 0019 la subida lleva el `guion_id` del guion del teleprompter (regla 57; pruebas en api/bruto-guion.test.ts y lib/bruto-guion-ui.test.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { BVideos } from "@/componentes/BVideos";
import { traducir } from "@/i18n/textos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const GUION = { id: "G1", estructura_id: null, tema: "Mi tema", texto: "Hola, esto es lo que voy a leer en el teleprompter.", version: 1, creado_en: "2026-12-11T10:00:00Z" };
const BRUTO = { id: "B1", origen: "archivo", url: null, nombre: "grabacion.mp4", creado_en: "2026-12-12T10:00:00Z", duracion_s: 40, transcripcion_ruta: "t.json" };
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const ES = (c: Parameters<typeof traducir>[1]) => traducir("es", c);

let raiz: Root;
let caja: HTMLDivElement;
let subido = false;
const posts: unknown[] = [];

async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 200; i++) {
    if (condicion()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  throw new Error(`No llegó: ${que}`);
}
const boton = (texto: string) => [...caja.querySelectorAll("button")].find((b) => b.textContent?.trim() === texto) ?? null;

afterEach(async () => {
  await act(async () => raiz.unmount());
  caja.remove();
  vi.unstubAllGlobals();
});

describe("Teleprompter → bruto → Editor (P9, FR-016)", () => {
  it("se graba el guion con el teleprompter, «Subir el bruto» lleva a subirlo y sus clips llevan a Versiones (Editor)", async () => {
    localStorage.setItem("mclips_idioma", "es");
    Element.prototype.scrollIntoView = () => undefined;
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
        const url = String(entrada);
        if (url === "/api/brutos" && init?.method === "POST") {
          posts.push(JSON.parse(String(init.body)));
          subido = true;
          return json({ bruto: BRUTO }, 201);
        }
        if (url === "/api/brutos") return json({ brutos: subido ? [BRUTO] : [] });
        if (url === "/api/brutos/B1/clips") return json({ clips: [{ id: "C1", inicio_s: 0, fin_s: 35, puntuacion: 0.8 }] });
        if (url === "/api/guiones") return json({ guiones: [GUION] });
        if (url === "/api/estructuras") return json({ estructuras: [] });
        if (url === "/api/videos-competencia") return json({ videos: [] });
        return json({ error: { codigo: "no_encontrado", mensaje: url } }, 404);
      }),
    );
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
    await act(async () => raiz.render(createElement(ProveedorIdioma, null, createElement(BVideos))));

    // 1. Abrir el guion y su teleprompter: el texto del guion a pantalla completa.
    await esperar(() => boton(ES("bib7.abrir_guion")), "el guion en la biblioteca");
    await act(async () => boton(ES("bib7.abrir_guion"))!.click());
    await act(async () => boton(ES("p.tel_abrir"))!.click());
    const dialogo = document.querySelector("[role=dialog][aria-modal=true]"); // en un portal al <body>
    expect(dialogo?.textContent).toContain(GUION.texto);

    // 2. «Subir el bruto» desde el teleprompter: se cierra y el foco va al campo de subida.
    const subirDesdeTele = [...dialogo!.querySelectorAll("button")].find((b) => b.textContent?.trim() === ES("p.tel_subir_bruto"))!;
    await act(async () => subirDesdeTele.click());
    await esperar(() => document.activeElement?.id === "vid-ruta", "el foco en el campo de subida");
    expect(document.querySelector("[role=dialog][aria-modal=true]")).toBeNull();

    // 3. Subir lo grabado.
    const campo = caja.querySelector("#vid-ruta") as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, "/Users/ana/Movies/grabacion.mp4");
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => boton(ES("b.vid.subir_boton"))!.click());
    expect(posts).toEqual([{ archivo: "/Users/ana/Movies/grabacion.mp4", guion_id: "G1" }]);

    // 4. El bruto sale en la lista y sus clips llevan a Versiones, donde está el Editor.
    await esperar(() => boton(ES("b.vid.ver_clips")), "el bruto subido");
    await act(async () => boton(ES("b.vid.ver_clips"))!.click());
    await esperar(() => caja.querySelector('a[href="/versiones?clip=C1"]'), "el enlace a Versiones");
    expect(caja.querySelector('a[href="/versiones?clip=C1"]')?.textContent).toContain(ES("b.vid.hacer_versiones"));
  });
});
