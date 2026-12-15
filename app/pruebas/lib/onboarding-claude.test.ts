// @vitest-environment jsdom
// P3 (FR-003): en la entrada, Claude es lo único obligatorio. Sin probar (sin configurar o configurada sin probar) o con error,
// «Continuar» no deja seguir y explica qué hacer; probada, sí. Zernio y ElevenLabs no bloquean nunca.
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
const { traducir } = await import("@/i18n/textos");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Estado = "sin_configurar" | "configurada" | "probada" | "error";
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const conexion = (servicio: string, estado: Estado) => ({ servicio, estado, configurada: estado !== "sin_configurar", ultimos4: null, comprobada_en: null });
let raiz: Root | null = null;
let caja: HTMLDivElement;

afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.unstubAllGlobals();
});

const CONTINUAR = traducir("es", "onb.continuar");
const FALTA = traducir("es", "onb.con_falta_claude");
const continuar = () => [...caja.querySelectorAll("button")].find((b) => b.textContent?.trim() === CONTINUAR) ?? null;

async function pintar(claude: Estado, otros: Estado) {
  localStorage.setItem("mclips_idioma", "es");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entrada: RequestInfo | URL) => {
      const url = String(entrada);
      if (url === "/api/sesion") return json({ hay_cuenta: true, sesion_abierta: true, persona: null });
      if (url === "/api/marca/publica") return json({ nombre: null, logo: false });
      if (url === "/api/conexiones") return json({ conexiones: [conexion("claude", claude), conexion("zernio", otros), conexion("elevenlabs", otros), conexion("scrapecreators", otros)] });
      if (url.includes("requisitos")) return json({ requisitos: [] });
      return json({ error: { codigo: "no_encontrado", mensaje: url } }, 404);
    }),
  );
  caja = document.createElement("div");
  document.body.appendChild(caja);
  raiz = createRoot(caja);
  await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(Onboarding))));
  for (let i = 0; i < 40 && !continuar(); i++) await act(async () => new Promise((r) => setTimeout(r, 10)));
  expect(continuar(), "el paso de conexiones").not.toBeNull();
}

describe("Entrada · Claude obligatorio (P3, FR-003)", () => {
  for (const claude of ["sin_configurar", "configurada", "error"] as const) {
    it(`con Claude «${claude}» no deja seguir y dice qué hacer, aunque lo demás esté probado`, async () => {
      await pintar(claude, "probada");
      expect(continuar()!.disabled).toBe(true);
      expect(caja.textContent).toContain(FALTA);
    });
  }

  it("con Claude «probada» deja seguir aunque Zernio y ElevenLabs no estén conectados o den error", async () => {
    for (const otros of ["sin_configurar", "error"] as const) {
      await pintar("probada", otros);
      expect(continuar()!.disabled).toBe(false);
      expect(caja.textContent).not.toContain(FALTA);
      await act(async () => continuar()!.click());
      // Sigue al paso de la ubicación: ya no está el botón de las conexiones con la lista de servicios.
      expect(caja.querySelector("#onb-ubi-ciudad")).not.toBeNull();
      await act(async () => raiz!.unmount());
      raiz = null;
      caja.remove();
    }
  });
});
