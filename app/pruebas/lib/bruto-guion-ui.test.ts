// @vitest-environment jsdom
// FR-016 en la pantalla (regla 57): «Subir el bruto» desde el guion (su teleprompter o el botón de al lado) lleva al
// formulario de subida con ese guion puesto: se ve «Grabación del guion «…»» con «Quitar», la subida manda `guion_id`
// y, tras subir bien, se suelta. La tarjeta del bruto dice de qué guion salió (`guion_tema` de GET /api/brutos).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { BVideos } from "@/componentes/BVideos";
import { traducir } from "@/i18n/textos";
import { conGuion, pedirSubirBruto, escucharSubirBruto } from "@/lib/pantallas-b";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const GUION = { id: "G1", estructura_id: null, tema: "Mi tema", texto: "Hola, esto es lo que voy a leer.", version: 1, creado_en: "2026-12-11T10:00:00Z" };
const BRUTO = { id: "B1", origen: "archivo", url: null, nombre: "grabacion.mp4", creado_en: "2026-12-12T10:00:00Z", duracion_s: 40, transcripcion_ruta: null, guion_id: "G1", guion_tema: "Mi tema" };
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const ES = (c: Parameters<typeof traducir>[1], v?: Record<string, string | number>) => traducir("es", c, v);

let raiz: Root;
let caja: HTMLDivElement;
let subido: boolean;
let posts: unknown[];

async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 200; i++) {
    if (condicion()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  throw new Error(`No llegó: ${que}`);
}
const boton = (texto: string, dentro: ParentNode = caja) => [...dentro.querySelectorAll("button")].find((b) => b.textContent?.trim() === texto) ?? null;
const formulario = () => caja.querySelector("#vid-ruta")!.closest("form")!;
async function escribirRuta(valor: string) {
  const campo = caja.querySelector("#vid-ruta") as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, valor);
    campo.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(async () => {
  localStorage.setItem("mclips_idioma", "es");
  subido = false;
  posts = [];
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
  await esperar(() => boton(ES("bib7.abrir_guion")), "el guion en la biblioteca");
  await act(async () => boton(ES("bib7.abrir_guion"))!.click());
});

afterEach(async () => {
  await act(async () => raiz.unmount());
  caja.remove();
  vi.unstubAllGlobals();
});

describe("Subir el bruto de un guion (FR-016)", () => {
  it("desde el teleprompter: el formulario enseña el guion, la subida manda guion_id, se suelta y la tarjeta dice de qué guion salió", async () => {
    expect(formulario().textContent).not.toContain(ES("fr016.grabacion_guion", { tema: "Mi tema" }));
    await act(async () => boton(ES("p.tel_abrir"))!.click());
    const dialogo = document.querySelector("[role=dialog][aria-modal=true]")!;
    await act(async () => boton(ES("p.tel_subir_bruto"), dialogo)!.click());
    await esperar(() => document.activeElement?.id === "vid-ruta", "el foco en el campo de subida");

    expect(formulario().textContent).toContain(ES("fr016.grabacion_guion", { tema: "Mi tema" }));
    expect(boton(ES("fr016.quitar_guion"), formulario())).not.toBeNull();

    await escribirRuta("/Users/ana/Movies/grabacion.mp4");
    await act(async () => boton(ES("b.vid.subir_boton"))!.click());
    expect(posts).toEqual([{ archivo: "/Users/ana/Movies/grabacion.mp4", guion_id: "G1" }]);

    await esperar(() => caja.textContent?.includes(ES("fr016.del_guion", { tema: "Mi tema" })), "el guion en la tarjeta del bruto");
    expect(formulario().textContent).not.toContain(ES("fr016.grabacion_guion", { tema: "Mi tema" }));
  });

  it("el botón «Subir el bruto» de al lado del guion también lo pone, y «Quitar» sube sin guion", async () => {
    await act(async () => boton(ES("p.tel_subir_bruto"))!.click()); // con el teleprompter cerrado, el único es el del guion abierto
    expect(formulario().textContent).toContain(ES("fr016.grabacion_guion", { tema: "Mi tema" }));

    await act(async () => boton(ES("fr016.quitar_guion"), formulario())!.click());
    expect(formulario().textContent).not.toContain(ES("fr016.grabacion_guion", { tema: "Mi tema" }));
    await escribirRuta("/Users/ana/Movies/otra.mp4");
    await act(async () => boton(ES("b.vid.subir_boton"))!.click());
    expect(posts).toEqual([{ archivo: "/Users/ana/Movies/otra.mp4" }]);
  });
});

describe("piezas sin pantalla", () => {
  it("conGuion añade guion_id solo si hay guion", () => {
    expect(conGuion({ archivo: "/a.mp4" }, { id: "G1", tema: "T" })).toEqual({ archivo: "/a.mp4", guion_id: "G1" });
    expect(conGuion({ carpeta: "/c" }, null)).toEqual({ carpeta: "/c" });
  });
  it("pedirSubirBruto avisa a quien escucha con el guion (o null) y deja de avisar al quitarlo", () => {
    const objetivo = new EventTarget();
    const recibido = vi.fn();
    const quitar = escucharSubirBruto(objetivo, recibido);
    pedirSubirBruto(objetivo, { id: "G1", tema: "T" });
    pedirSubirBruto(objetivo, null);
    quitar();
    pedirSubirBruto(objetivo, { id: "G2", tema: "U" });
    expect(recibido.mock.calls).toEqual([[{ id: "G1", tema: "T" }], [null]]);
  });
});
