// N7 · FR-006: el nombre y el logo de la marca salen en la entrada, la bienvenida y la cabecera, también sin sesión (regla 39).
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { cargarEstadoCabecera } from "@/componentes/Cabecera";
import { EncabezadoBienvenida, cargarMarcaPublica } from "@/componentes/Onboarding";

afterEach(() => vi.unstubAllGlobals());

function fetchFalso(rutas: Record<string, { status: number; cuerpo: unknown }>) {
  const pedidas: string[] = [];
  vi.stubGlobal("localStorage", { getItem: () => null });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      pedidas.push(url);
      const r = rutas[url] ?? { status: 404, cuerpo: { error: { codigo: "no_encontrado", mensaje: "No existe." } } };
      return new Response(JSON.stringify(r.cuerpo), { status: r.status });
    }),
  );
  return pedidas;
}

const SIN_SESION = { status: 200, cuerpo: { hay_cuenta: true, sesion_abierta: false, persona: null } };

describe("cargarMarcaPublica (GET /api/marca/publica)", () => {
  it("devuelve el nombre y si hay logo", async () => {
    const pedidas = fetchFalso({ "/api/marca/publica": { status: 200, cuerpo: { nombre: "Estudio Ana", tiene_logo: true } } });
    expect(await cargarMarcaPublica()).toEqual({ nombre: "Estudio Ana", tiene_logo: true });
    expect(pedidas).toEqual(["/api/marca/publica"]);
  });

  it("si falla o el nombre viene vacío, cae a Maestria (null / false)", async () => {
    fetchFalso({});
    expect(await cargarMarcaPublica()).toEqual({ nombre: null, tiene_logo: false });
    fetchFalso({ "/api/marca/publica": { status: 200, cuerpo: { nombre: "   ", tiene_logo: false } } });
    expect(await cargarMarcaPublica()).toEqual({ nombre: null, tiene_logo: false });
  });
});

describe("EncabezadoBienvenida (entrada y bienvenida)", () => {
  const pintar = (marca: { nombre: string | null; tiene_logo: boolean } | null) =>
    renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(EncabezadoBienvenida, { marca })));

  it("con marca propia: su nombre en el título y su logo", () => {
    const html = pintar({ nombre: "Estudio Ana", tiene_logo: true });
    expect(html).toContain("Bienvenida a Estudio Ana");
    expect(html).toContain('src="/api/marca/logo');
    expect(html).not.toContain("Maestria Clips");
  });

  it("con nombre y sin logo: su nombre y el logo de Maestria", () => {
    const html = pintar({ nombre: "Estudio Ana", tiene_logo: false });
    expect(html).toContain("Bienvenida a Estudio Ana");
    expect(html).toContain("/maestria-m.png");
    expect(html).not.toContain("/api/marca/logo");
  });

  it("sin cuenta o mientras carga: «Maestria Clips» y el logo de Maestria", () => {
    for (const marca of [null, { nombre: null, tiene_logo: false }]) {
      const html = pintar(marca);
      expect(html).toContain("Bienvenida a Maestria Clips");
      expect(html).toContain("/maestria-m.png");
    }
  });
});

describe("cargarEstadoCabecera sin sesión (regla 39)", () => {
  it("con cuenta y sin sesión: el nombre de GET /api/marca/publica, sin menús", async () => {
    const pedidas = fetchFalso({ "/api/sesion": SIN_SESION, "/api/marca/publica": { status: 200, cuerpo: { nombre: "Estudio Ana", tiene_logo: false } } });
    expect(await cargarEstadoCabecera()).toEqual({ sesion: false, nombre: "Estudio Ana", email: null, errores: 0 });
    expect(pedidas).toEqual(["/api/sesion", "/api/marca/publica"]);
  });

  it("si /api/marca/publica falla, sin nombre (cae a «Maestria Clips»)", async () => {
    fetchFalso({ "/api/sesion": SIN_SESION });
    expect(await cargarEstadoCabecera()).toEqual({ sesion: false, nombre: null, email: null, errores: 0 });
  });
});

describe("Mi marca avisa a la cabecera al guardar el nombre", () => {
  function preparar(respuesta: { status: number; cuerpo: unknown }) {
    const avisos: string[] = [];
    vi.stubGlobal("window", { dispatchEvent: (e: Event) => avisos.push(e.type) });
    vi.stubGlobal("localStorage", { getItem: () => null });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(respuesta.cuerpo), { status: respuesta.status })));
    return avisos;
  }
  const cuerpo = { nombre: "Estudio Ana", tono: "", cliente_ideal: "", oferta: "", competencia: "" };

  it("al guardar bien, lanza el evento que la cabecera escucha (mclips:logo) para que relea el nombre", async () => {
    const { guardarPerfilMarca } = await import("@/componentes/GMarca");
    const { EVENTO_LOGO } = await import("@/componentes/Cabecera");
    const avisos = preparar({ status: 200, cuerpo: { id: "M", nombre: "Estudio Ana" } });
    const r = await guardarPerfilMarca(cuerpo);
    expect(r.datos?.nombre).toBe("Estudio Ana");
    expect(avisos).toEqual([EVENTO_LOGO]);
  });

  it("si falla, no avisa", async () => {
    const { guardarPerfilMarca } = await import("@/componentes/GMarca");
    const avisos = preparar({ status: 400, cuerpo: { error: { codigo: "datos_invalidos", mensaje: "No." } } });
    const r = await guardarPerfilMarca(cuerpo);
    expect(r.error?.codigo).toBe("datos_invalidos");
    expect(avisos).toEqual([]);
  });
});

describe("textos sin uso", () => {
  it("p.gan_sub y p.gan_sin_pub ya no existen (Métricas usa pub3.gan_sub y pub3.gan_sin_pub)", async () => {
    const { TEXTOS } = await import("@/i18n/textos");
    for (const idioma of ["es", "en"] as const) {
      expect(Object.keys(TEXTOS[idioma])).not.toContain("p.gan_sub");
      expect(Object.keys(TEXTOS[idioma])).not.toContain("p.gan_sin_pub");
    }
  });
});
