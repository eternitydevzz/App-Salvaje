// P6 · Onboarding: paso opcional de ubicación (FR-010, regla 20) y clave de recuperación que no se parte dentro de un grupo.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { ClaveRecuperacion, ORDEN_PASOS, guardarUbicacionOnboarding } from "@/componentes/Onboarding";

const CAMPOS = { ciudad: "Puerto Vallarta", estado: "Jalisco", pais: "México", codigo: "48300", latitud: "20.6597", longitud: "-105.2253" };

describe("pasos del onboarding", () => {
  it("la ubicación va después de las conexiones y antes de «Listo»", () => {
    expect(ORDEN_PASOS).toEqual(["cuenta", "clave", "conexiones", "ubicacion", "listo"]);
  });
});

describe("guardarUbicacionOnboarding", () => {
  afterEach(() => vi.unstubAllGlobals());

  function fetchFalso(respuestas: Array<{ status: number; cuerpo: unknown }>) {
    const llamadas: Array<{ url: string; metodo: string; cuerpo: unknown }> = [];
    vi.stubGlobal("localStorage", { getItem: () => null });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        llamadas.push({ url, metodo: init.method ?? "GET", cuerpo: init.body ? JSON.parse(String(init.body)) : undefined });
        const r = respuestas.shift()!;
        return new Response(JSON.stringify(r.cuerpo), { status: r.status });
      }),
    );
    return llamadas;
  }

  it("crea la ubicación y la pone como la de la marca", async () => {
    const llamadas = fetchFalso([
      { status: 201, cuerpo: { ubicacion: { id: "U1", ciudad: "Puerto Vallarta", estado: "Jalisco", pais: "México", codigo: "48300", latitud: 20.6597, longitud: -105.2253 } } },
      { status: 200, cuerpo: { id: "M1", nombre: "Maestria", ubicacion_defecto_id: "U1" } },
    ]);
    const r = await guardarUbicacionOnboarding(CAMPOS);
    expect(r).toEqual({ ok: true, texto: "Puerto Vallarta, Jalisco, México" });
    expect(llamadas).toEqual([
      { url: "/api/ubicaciones", metodo: "POST", cuerpo: { ciudad: "Puerto Vallarta", estado: "Jalisco", pais: "México", codigo: "48300", latitud: 20.6597, longitud: -105.2253 } },
      { url: "/api/marca", metodo: "PUT", cuerpo: { ubicacion_defecto_id: "U1" } },
    ]);
  });

  it("si la latitud o la longitud no son números, no llama a la API", async () => {
    const llamadas = fetchFalso([]);
    expect(await guardarUbicacionOnboarding({ ...CAMPOS, latitud: "norte" })).toEqual({ ok: false, numeros: true });
    expect(llamadas).toEqual([]);
  });

  it("si la API rechaza la ubicación, no toca la marca y devuelve el error", async () => {
    const llamadas = fetchFalso([{ status: 400, cuerpo: { error: { codigo: "datos_invalidos", mensaje: "La latitud va de -90 a 90." } } }]);
    const r = await guardarUbicacionOnboarding({ ...CAMPOS, latitud: "120" });
    expect(r).toEqual({ ok: false, error: { codigo: "datos_invalidos", mensaje: "La latitud va de -90 a 90." } });
    expect(llamadas.map((l) => l.url)).toEqual(["/api/ubicaciones"]);
  });
});

describe("clave de recuperación", () => {
  it("cada grupo de 4 va entero (no se parte a 375 px) y el texto sigue siendo la clave", () => {
    const clave = "ABCD-EFGH-IJKL-MNOP-QRST-UVWX";
    const html = renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(ClaveRecuperacion, { clave })));
    const grupos = [...html.matchAll(/<span class="[^"]*whitespace-nowrap[^"]*">([^<]*)<\/span>/g)].map((m) => m[1]);
    expect(grupos).toEqual(["ABCD-", "EFGH-", "IJKL-", "MNOP-", "QRST-", "UVWX"]);
    expect(grupos.join("")).toBe(clave);
  });
});

describe("paso «Todo listo» (hallazgo 7 del ensayo)", () => {
  it("lleva a Inicio y, aparte, a Logs", async () => {
    const { PasoListo } = await import("@/componentes/Onboarding");
    const html = renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(PasoListo)));
    const enlaces = [...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)/g)].map((m) => [m[1], m[2]]);
    expect(enlaces).toEqual([
      ["/", "Ir a Inicio"],
      ["/logs", "Ver Logs"],
    ]);
  });
});
