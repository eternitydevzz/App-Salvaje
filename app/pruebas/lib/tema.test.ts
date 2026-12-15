// F0 · Tema claro / oscuro / sistema (docs/PLAN-FRONTEND-maqueta-v1.md §3). La lógica vive en lib/tema.ts; el script
// SCRIPT_TEMA va en el <head> y pone la clase `dark` antes de pintar (sin parpadeo). Aquí se ejecuta con un DOM falso.
import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CLAVE_TEMA,
  SCRIPT_TEMA,
  aplicarTema,
  guardarPreferencia,
  leerPreferencia,
  siguientePreferencia,
  temaOscuro,
} from "@/lib/tema";

afterEach(() => vi.unstubAllGlobals());

function almacen(inicial: Record<string, string> = {}) {
  const datos = new Map(Object.entries(inicial));
  return {
    datos,
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
}

function raizFalsa() {
  const clases = new Set<string>();
  return {
    clases,
    classList: { toggle: (c: string, f: boolean) => (f ? clases.add(c) : clases.delete(c), f) },
    style: { colorScheme: "" },
  };
}

/** Ejecuta SCRIPT_TEMA como lo haría el navegador en el <head>, con almacén, sistema y <html> falsos. */
function ejecutarScript(guardado: string | null, sistemaOscuro: boolean, almacenRoto = false) {
  const raiz = raizFalsa();
  const ls = almacenRoto
    ? { getItem: () => { throw new Error("bloqueado"); } }
    : { getItem: (k: string) => (k === CLAVE_TEMA ? guardado : null) };
  new Function("localStorage", "matchMedia", "document", SCRIPT_TEMA)(
    ls,
    (q: string) => ({ matches: q === "(prefers-color-scheme: dark)" && sistemaOscuro }),
    { documentElement: raiz },
  );
  return raiz;
}

describe("lib/tema · preferencia", () => {
  // SALVAJE: el oscuro es el modo principal (decisión del dueño, 15/12/2026).
  it("por defecto es «oscuro» (sin nada guardado, con un valor raro o si el almacén falla)", () => {
    expect(leerPreferencia(almacen())).toBe("oscuro");
    expect(leerPreferencia(almacen({ [CLAVE_TEMA]: "azul" }))).toBe("oscuro");
    expect(leerPreferencia({ getItem: () => { throw new Error("x"); } })).toBe("oscuro");
    expect(leerPreferencia(null)).toBe("oscuro");
  });

  it("se guarda en localStorage y se vuelve a leer igual; «sistema» también se guarda", () => {
    const a = almacen();
    guardarPreferencia(a, "oscuro");
    expect(a.datos.get(CLAVE_TEMA)).toBe("oscuro");
    expect(leerPreferencia(a)).toBe("oscuro");
    guardarPreferencia(a, "claro");
    expect(leerPreferencia(a)).toBe("claro");
    guardarPreferencia(a, "sistema");
    expect(a.datos.get(CLAVE_TEMA)).toBe("sistema");
    expect(leerPreferencia(a)).toBe("sistema");
  });

  it("el botón pasa por Sistema → Claro → Oscuro → Sistema", () => {
    expect(siguientePreferencia("sistema")).toBe("claro");
    expect(siguientePreferencia("claro")).toBe("oscuro");
    expect(siguientePreferencia("oscuro")).toBe("sistema");
  });

  it("«sistema» sigue al sistema; claro y oscuro mandan sobre él", () => {
    expect(temaOscuro("sistema", true)).toBe(true);
    expect(temaOscuro("sistema", false)).toBe(false);
    expect(temaOscuro("claro", true)).toBe(false);
    expect(temaOscuro("oscuro", false)).toBe(true);
  });

  it("aplicarTema pone o quita la clase `dark` en <html> y el color-scheme de los controles nativos", () => {
    const r = raizFalsa();
    aplicarTema(r, true);
    expect(r.clases.has("dark")).toBe(true);
    expect(r.style.colorScheme).toBe("dark");
    aplicarTema(r, false);
    expect(r.clases.has("dark")).toBe(false);
    expect(r.style.colorScheme).toBe("light");
  });
});

describe("lib/tema · SCRIPT_TEMA (en el <head>, antes de pintar)", () => {
  it("pone `dark` con «oscuro» guardado aunque el sistema esté en claro", () => {
    expect(ejecutarScript("oscuro", false).clases.has("dark")).toBe(true);
  });
  it("no pone `dark` con «claro» guardado aunque el sistema esté en oscuro", () => {
    expect(ejecutarScript("claro", true).clases.has("dark")).toBe(false);
  });
  it("sin nada guardado abre en oscuro aunque el sistema esté en claro", () => {
    expect(ejecutarScript(null, true).clases.has("dark")).toBe(true);
    expect(ejecutarScript(null, false).clases.has("dark")).toBe(true);
  });
  it("con «sistema» guardado sigue al sistema", () => {
    expect(ejecutarScript("sistema", true).clases.has("dark")).toBe(true);
    expect(ejecutarScript("sistema", false).clases.has("dark")).toBe(false);
  });
  it("si localStorage falla no rompe la página y abre en oscuro", () => {
    expect(ejecutarScript(null, true, true).clases.has("dark")).toBe(true);
    expect(ejecutarScript(null, false, true).clases.has("dark")).toBe(true);
  });
});

describe("layout.tsx carga el tema antes de pintar", () => {
  const layout = fs.readFileSync(path.resolve(__dirname, "../../src/app/layout.tsx"), "utf8");
  it("mete SCRIPT_TEMA en el <head> y avisa a React de que <html> cambia antes de hidratar", () => {
    expect(layout).toMatch(/<head>[\s\S]*SCRIPT_TEMA[\s\S]*<\/head>/);
    expect(layout).toMatch(/<html[^>]*suppressHydrationWarning/);
  });
});

describe("BotonTema", () => {
  it("es un botón con nombre accesible en el idioma de la interfaz que dice el tema actual", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null });
    const { ProveedorIdioma } = await import("@/componentes/Idioma");
    const { BotonTema } = await import("@/componentes/Tema");
    const html = renderToStaticMarkup(createElement(ProveedorIdioma, null, createElement(BotonTema)));
    expect(html).toMatch(/<button[^>]*type="button"/);
    expect(html).toMatch(/aria-label="Tema: Sistema[^"]*"/);
  });
});
