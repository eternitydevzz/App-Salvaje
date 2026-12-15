// @vitest-environment jsdom
// B4 (integración de la oleada 2): «Repetir onboarding» en Ajustes, como V.ajustes de docs/maqueta-v2.html. Solo en modo
// central: al pulsarlo se abre el onboarding de la v2 (OnboardingV2). En modo local no se pinta nada.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";

const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { AjOnboarding } = await import("@/componentes/AjOnboarding");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

let raiz: Root | null = null;
let caja: HTMLDivElement;
let pedidas: string[] = [];

afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.unstubAllGlobals();
});

const esperar = async () => {
  for (let i = 0; i < 20; i++) await act(async () => new Promise((r) => setTimeout(r, 5)));
};

async function pintar(sesion: Record<string, unknown>) {
  pedidas = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entrada: RequestInfo | URL) => {
      const url = String(entrada);
      pedidas.push(url);
      if (url === "/api/sesion") return json(sesion);
      if (url === "/api/central/formacion/onboarding") return json({ progreso: { plataforma: "mac", hechos: [], pospuesto: true }, pasos: [], mostrar: false });
      return json({ error: { codigo: "no_encontrado", mensaje: "no" } }, 404);
    }),
  );
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(AjOnboarding))));
  await esperar();
}

const boton = () => [...caja.querySelectorAll("button")].find((b) => b.textContent?.includes("Repetir onboarding"));
const ventana = () => document.body.querySelector('[role="dialog"]');

describe("Ajustes → Repetir onboarding", () => {
  it("modo central: sale el botón y al pulsarlo se abre el onboarding de la v2", async () => {
    await pintar({ modo: "central", hay_cuenta: true, sesion_abierta: true, rol: "clipper" });
    expect(boton()).toBeTruthy();
    expect(ventana()).toBeNull();
    expect(pedidas).not.toContain("/api/central/formacion/onboarding");
    await act(async () => boton()!.click());
    await esperar();
    expect(pedidas).toContain("/api/central/formacion/onboarding");
    expect(ventana()?.textContent).toContain("Bienvenido a Maestria Clips");
  });

  it("al cerrar la ventana se puede volver a abrir", async () => {
    await pintar({ modo: "central", hay_cuenta: true, sesion_abierta: true, rol: "director" });
    await act(async () => boton()!.click());
    await esperar();
    const cerrar = ventana()!.querySelector<HTMLButtonElement>('button[aria-label]')!;
    await act(async () => cerrar.click());
    expect(ventana()).toBeNull();
    await act(async () => boton()!.click());
    await esperar();
    expect(ventana()).not.toBeNull();
  });

  it("modo local: no pinta nada", async () => {
    await pintar({ modo: "local", hay_cuenta: true, sesion_abierta: true });
    expect(caja.innerHTML).toBe("");
  });

  it("sin sesión o si /api/sesion falla: no pinta nada", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: { codigo: "x", mensaje: "x" } }, 500)));
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
    await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(AjOnboarding))));
    await esperar();
    expect(caja.innerHTML).toBe("");
  });
});
