// @vitest-environment jsdom
// H21 (auditoría, FR-038): al marcar un error como arreglado en Logs → Errores, el contador de «Errores» de la barra lateral
// baja sin cambiar de pantalla (Logs avisa con EVENTO_ERRORES y la cabecera se vuelve a leer).
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { traducir } from "@/i18n/textos";

vi.mock("next/navigation", () => {
  const params = new URLSearchParams("pestana=errores");
  const router = { push: () => undefined, replace: () => undefined };
  return { useSearchParams: () => params, usePathname: () => "/logs", useRouter: () => router };
});

const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { Cabecera } = await import("@/componentes/Cabecera");
const { Logs } = await import("@/componentes/Logs");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
const error = (id: string, arreglado: boolean) => ({
  id,
  marca_id: "M",
  sitio: "publicar.zernio",
  texto: `Fallo ${id}`,
  veces: 1,
  primero_en: "2026-12-11T10:00:00Z",
  ultimo_en: "2026-12-11T10:00:00Z",
  arreglado_en: arreglado ? "2026-12-11T11:00:00Z" : null,
  arreglado_por: arreglado ? "persona" : null,
  creado_en: "2026-12-11T10:00:00Z",
});

let raiz: Root | null = null;
let caja: HTMLDivElement;

afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount());
  raiz = null;
  caja?.remove();
  vi.unstubAllGlobals();
});

async function esperar(condicion: () => unknown, que: string) {
  for (let i = 0; i < 100; i++) {
    if (condicion()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  throw new Error(`No llegó: ${que}\n${caja.innerHTML}`);
}

describe("contador de Errores (H21)", () => {
  it("baja al marcar uno como arreglado", async () => {
    const arreglados = new Set<string>();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
        const url = String(entrada);
        if (url === "/api/sesion") return json({ hay_cuenta: true, sesion_abierta: true, persona: { email: "a@b.c" } });
        if (url === "/api/marca") return json({ nombre: "Marca" });
        const m = url.match(/^\/api\/errores\/(\w+)\/arreglado$/);
        if (m && init?.method === "POST") {
          arreglados.add(m[1]);
          return json(error(m[1], true));
        }
        if (url.startsWith("/api/errores")) {
          const todos = ["E1", "E2"].map((id) => error(id, arreglados.has(id)));
          return json({ errores: url.includes("pendientes") ? todos.filter((e) => !e.arreglado_en) : todos });
        }
        if (url.startsWith("/api/actividad")) return json({ actividad: [] });
        return json({ error: { codigo: "no_encontrado", mensaje: url } }, 404);
      }),
    );
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
    await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(Cabecera, null, createElement(Logs)))));
    const contador = () => caja.querySelector("a[href^='/logs'] .num")?.textContent ?? null;
    await esperar(() => contador() === "2", "el contador a 2");
    const marcar = traducir("es", "logs.marcar");
    await esperar(() => [...caja.querySelectorAll("button")].some((b) => b.textContent?.trim() === marcar), "el botón Marcar arreglado");
    const boton = [...caja.querySelectorAll("button")].find((b) => b.textContent?.trim() === marcar)!;
    await act(async () => boton.click());
    await esperar(() => contador() === "1", "el contador a 1");
  });
});
