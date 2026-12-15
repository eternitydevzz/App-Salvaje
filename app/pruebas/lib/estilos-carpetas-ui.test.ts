// @vitest-environment jsdom
// F7 (V2-FR-060): panel de carpetas de estilos (maqueta V.estilos) en modo central, con fetch falso.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { EEstilosCarpetas } from "@/componentes/EEstilosCarpetas";
import { traducir } from "@/i18n/textos";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ES = (k: Parameters<typeof traducir>[1], v?: Record<string, string | number>) => traducir("es", k, v);
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const e = (id: string, nombre: string, carpeta_menu: string, origen = "local") => ({ id, nombre, motor: "reelkit", carpeta_menu, origen, publicado_id: null, publicado_version: null });
const nodo = (ruta: string, estilos: unknown[] = [], subcarpetas: unknown[] = []) => ({ ruta, nombre: ruta.split("/").at(-1), estilos, subcarpetas, total: estilos.length });

const CARPETAS = {
  central: true,
  carpetas: [
    nodo("Viral", [e("E1", "Explosivo", "Viral")]),
    nodo("Motion"),
    nodo("Talking head"),
    nodo("Clientes", [], [nodo("Clientes/Hugo", [e("E2", "Hugo claro", "Clientes/Hugo", "central")])]),
  ],
  rotos: [{ id: "E3", nombre: "Roto", motivo: "spec.json no es un objeto JSON válido ({ … })." }],
  puede: { publicar_cliente: true, publicar_global: false },
};

let raiz: Root;
let caja: HTMLDivElement;
async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 150; i++) {
    if (condicion()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  throw new Error(`No llegó: ${que}`);
}
const boton = (texto: string) => [...caja.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(texto)) ?? null;

async function pintar(fetchFalso: ReturnType<typeof vi.fn>) {
  vi.stubGlobal("fetch", fetchFalso);
  await act(async () => {
    raiz.render(createElement(ProveedorIdioma, null, createElement(EEstilosCarpetas)));
  });
}

beforeEach(() => {
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
});
afterEach(() => {
  act(() => raiz.unmount());
  caja.remove();
  vi.unstubAllGlobals();
});

describe("EEstilosCarpetas", () => {
  it("en modo local no pinta nada (la v1 no cambia)", async () => {
    const f = vi.fn(async () => json({ ...CARPETAS, central: false }));
    await pintar(f);
    await esperar(() => f.mock.calls.length > 0, "la llamada");
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    expect(caja.textContent).toBe("");
  });

  it("enseña las carpetas, los estilos de la elegida y los rotos aparte", async () => {
    await pintar(vi.fn(async () => json(CARPETAS)));
    await esperar(() => boton("Viral"), "las carpetas");
    for (const c of ["Viral", "Motion", "Talking head", "Clientes", "Hugo"]) expect(boton(c), c).not.toBeNull();
    expect(caja.textContent).toContain("Explosivo");
    await act(async () => boton("Hugo")!.click());
    expect(caja.textContent).toContain("Hugo claro");
    expect(caja.textContent).toContain(ES("v2.f7.del_central"));
    expect(caja.textContent).not.toContain("Explosivo");
    expect(caja.textContent).toContain(ES("v2.f7.rotos_titulo"));
    expect(caja.textContent).toContain("Roto");
  });

  it("publica para el cliente (si el rol puede) y sincroniza", async () => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/estilos/E1/publicar") {
        expect(JSON.parse(String(init?.body))).toEqual({ ambito: "cliente" });
        return json({ publicado: { id: "P1", version: 1, archivos: 2, omitidos: [], carpeta: "Clientes/Hugo" } });
      }
      if (url === "/api/estilos/sincronizar") return json({ bajados: ["A", "B"], al_dia: 1, rotos: [], quitados: 0 });
      return json(CARPETAS);
    });
    await pintar(f);
    await esperar(() => boton(ES("v2.f7.publicar_cliente")), "el botón de publicar");
    expect(boton(ES("v2.f7.publicar_global"))).toBeNull();
    await act(async () => boton(ES("v2.f7.publicar_cliente"))!.click());
    await esperar(() => caja.textContent?.includes(ES("v2.f7.publicado", { nombre: "Explosivo", version: 1 })), "publicado");
    await act(async () => boton(ES("v2.f7.sincronizar"))!.click());
    await esperar(() => caja.textContent?.includes(ES("v2.f7.sincronizado", { bajados: 2, al_dia: 1, quitados: 0 })), "sincronizado");
  });
});
