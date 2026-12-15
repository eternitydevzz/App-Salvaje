// @vitest-environment jsdom
// Repaso visual A5 (como el hallazgo de los 404 del logo, A3): la entrada sin sesión no pide rutas con sesión. Antes miraba
// si ya había sesión con GET /api/conexiones, que sin sesión da 401 y deja un error en la consola en cada visita. Ahora usa
// GET /api/sesion (nunca 401) y, con la sesión abierta, sigue yendo directo a las conexiones.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next/navigation", () => {
  const router = { push: () => undefined, replace: () => undefined };
  const params = new URLSearchParams();
  return { useRouter: () => router, usePathname: () => "/bienvenida", useSearchParams: () => params };
});

const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { Onboarding } = await import("@/componentes/Onboarding");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
let raiz: Root | null = null;
let caja: HTMLDivElement;

afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.unstubAllGlobals();
});

async function pintar(sesionAbierta: boolean) {
  const pedidas: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entrada: RequestInfo | URL) => {
      const url = String(entrada);
      pedidas.push(url);
      if (url === "/api/sesion") return json({ hay_cuenta: true, sesion_abierta: sesionAbierta, persona: null });
      if (url === "/api/marca/publica") return json({ nombre: null, logo: false });
      if (url === "/api/conexiones") return sesionAbierta ? json({ conexiones: [] }) : json({ error: { codigo: "sin_sesion", mensaje: "x" } }, 401);
      if (url.startsWith("/api/requisitos")) return json({ requisitos: [] });
      return json({ error: { codigo: "no_encontrado", mensaje: url } }, 404);
    }),
  );
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(Onboarding))));
  for (let i = 0; i < 20; i++) await act(async () => new Promise((r) => setTimeout(r, 10)));
  return pedidas;
}

describe("entrada sin 401 en la consola", () => {
  it("sin sesión no pide /api/conexiones (solo /api/sesion, que no da 401)", async () => {
    const pedidas = await pintar(false);
    expect(pedidas).toContain("/api/sesion");
    expect(pedidas).not.toContain("/api/conexiones");
    expect(caja.querySelector("input[type=password]")).not.toBeNull();
  });

  it("con la sesión abierta sigue yendo directo a las conexiones", async () => {
    const pedidas = await pintar(true);
    expect(caja.querySelector("input[type=password]")).toBeNull();
    expect(pedidas).toContain("/api/conexiones");
  });
});
