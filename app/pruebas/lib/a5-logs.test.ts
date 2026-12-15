// A5 · Logs: la columna «Qué» en el idioma de la interfaz (no el código crudo) y pestañas que se manejan con el teclado.
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TEXTOS, traducir, type ClaveTexto } from "@/i18n/textos";
import type { Actividad } from "@/contratos/tipos";

const idiomaPrueba = vi.hoisted(() => ({ actual: "es" as "es" | "en" }));
vi.mock("@/componentes/Idioma", async (original) => {
  const real = await original<typeof import("@/componentes/Idioma")>();
  return {
    ...real,
    useIdioma: () => ({ idioma: idiomaPrueba.actual, cambiar: () => undefined, t: (k: ClaveTexto, v?: Record<string, string | number>) => traducir(idiomaPrueba.actual, k, v) }),
  };
});

import { claveActividad, textoActividad } from "@/lib/actividad-textos";
import { ListaActividad, Logs, pestanaPorTecla } from "@/componentes/Logs";

afterEach(() => {
  idiomaPrueba.actual = "es";
});

/** Todos los `tipo` de actividad que usa la app: el primer argumento de `conSesion(...)` y los `tipo: "…"` de `registrarActividad`. */
function tiposUsados(): string[] {
  const tipos = new Set<string>();
  const recorrer = (dir: string) => {
    for (const nombre of readdirSync(dir)) {
      const ruta = join(dir, nombre);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else if (/\.tsx?$/.test(nombre)) {
        const codigo = readFileSync(ruta, "utf8");
        for (const m of codigo.matchAll(/conSesion(?:<[^>]*>)?\(\s*"([^"]+)"/g)) tipos.add(m[1]);
        if (codigo.includes("registrarActividad(")) for (const m of codigo.matchAll(/tipo:\s*"([a-z_]+\.[a-z_.]+)"/g)) tipos.add(m[1]);
      }
    }
  };
  recorrer(join(__dirname, "../../src"));
  return [...tipos].sort();
}

describe("A5 · tipos de actividad con texto en español e inglés", () => {
  it("encuentra los tipos de la app (la búsqueda no se ha quedado vacía)", () => {
    const tipos = tiposUsados();
    expect(tipos.length).toBeGreaterThan(50);
    for (const t of ["sesion.crear_cuenta", "clip.versiones", "estilo.borrar", "trabajo.cierre_inesperado", "metricas.leer_horaria"]) expect(tipos).toContain(t);
  });

  it("cada tipo usado en app/src tiene su texto en es y en", () => {
    const faltan: string[] = [];
    for (const tipo of tiposUsados()) {
      const clave = claveActividad(tipo);
      for (const idioma of ["es", "en"] as const) {
        if (!(TEXTOS[idioma] as Record<string, string>)[clave]) faltan.push(`${idioma}:${clave}`);
      }
    }
    expect(faltan).toEqual([]);
  });

  it("traduce un tipo conocido y deja el código crudo si no lo conoce", () => {
    expect(claveActividad("sesion.crear_cuenta")).toBe("a5.act.sesion_crear_cuenta");
    expect(textoActividad("sesion.crear_cuenta", "es")).not.toBe("sesion.crear_cuenta");
    expect(textoActividad("sesion.crear_cuenta", "en")).not.toBe(textoActividad("sesion.crear_cuenta", "es"));
    expect(textoActividad("algo.nuevo_que_aun_no_existe", "es")).toBe("algo.nuevo_que_aun_no_existe");
    expect(textoActividad("algo.nuevo_que_aun_no_existe", "en")).toBe("algo.nuevo_que_aun_no_existe");
  });

  it("la lista de Logs enseña la frase y no el código, en los dos idiomas", () => {
    const fila: Actividad = { id: "01A", creado_en: "2026-12-09T10:00:00.000Z", marca_id: "m", quien: "persona", tipo: "estilo.borrar", donde: "DELETE /api/estilos/01X", resultado: "ok", nota: null } as Actividad;
    const rara: Actividad = { ...fila, id: "01B", tipo: "zzz.desconocido" };
    for (const idioma of ["es", "en"] as const) {
      idiomaPrueba.actual = idioma;
      const h = renderToStaticMarkup(createElement(ListaActividad, { datos: [fila, rara] }));
      expect(h).toContain(textoActividad("estilo.borrar", idioma));
      expect(h).not.toContain(">estilo.borrar<");
      expect(h).toContain("zzz.desconocido");
    }
  });
});

describe("A5 · pestañas de Logs con el teclado (patrón ARIA de pestañas)", () => {
  const lista = ["actividad", "errores"] as const;

  it("← y → cambian de pestaña dando la vuelta; Inicio y Fin van a la primera y la última", () => {
    expect(pestanaPorTecla(lista, "actividad", "ArrowRight")).toBe("errores");
    expect(pestanaPorTecla(lista, "errores", "ArrowRight")).toBe("actividad");
    expect(pestanaPorTecla(lista, "actividad", "ArrowLeft")).toBe("errores");
    expect(pestanaPorTecla(lista, "errores", "ArrowLeft")).toBe("actividad");
    expect(pestanaPorTecla(lista, "errores", "Home")).toBe("actividad");
    expect(pestanaPorTecla(lista, "actividad", "End")).toBe("errores");
  });

  it("otras teclas no hacen nada", () => {
    expect(pestanaPorTecla(lista, "actividad", "Enter")).toBeNull();
    expect(pestanaPorTecla(lista, "actividad", "a")).toBeNull();
    expect(pestanaPorTecla(lista, "actividad", "ArrowDown")).toBeNull();
  });

  it("solo la pestaña activa entra en el orden del tabulador y lleva aria-selected", () => {
    const h = renderToStaticMarkup(createElement(Logs));
    const pestanas = [...h.matchAll(/<button[^>]*role="tab"[^>]*>/g)].map((m) => m[0]);
    expect(pestanas).toHaveLength(2);
    const activa = pestanas.find((p) => p.includes('id="pestana-actividad"'))!;
    const otra = pestanas.find((p) => p.includes('id="pestana-errores"'))!;
    expect(activa).toMatch(/aria-selected="true"/);
    expect(activa).toMatch(/tabindex="0"/i);
    expect(otra).toMatch(/aria-selected="false"/);
    expect(otra).toMatch(/tabindex="-1"/i);
  });
});

describe("Repaso 22 · Logs › Actividad: los resultados «ok: …» se ven como correctos", () => {
  const base: Actividad = { id: "01A", creado_en: "2026-12-09T10:00:00.000Z", marca_id: "m", quien: "sistema", tipo: "metricas.leer_horaria", donde: null, resultado: "ok", nota: null } as Actividad;
  /** Clases del chip de resultado de cada fila (móvil y tabla), en orden. */
  const chipsResultado = (resultado: string | null) => {
    const h = renderToStaticMarkup(createElement(ListaActividad, { datos: [{ ...base, resultado }] }));
    const texto = resultado ?? "—";
    // Solo la clase de color (ok / mal / gris); las de maquetación móvil se miran en su propia prueba.
    return [...h.matchAll(/<span class="chip ([^"]*)">([^<]*)<\/span>/g)].filter((m) => m[2] === texto).map((m) => m[1].split(" ")[0]);
  };

  it("«ok: 3 lecturas, …» lleva el chip verde (ok), no el rojo (mal), en móvil y en tabla", () => {
    const clases = chipsResultado("ok: 3 lecturas, 0 fallidas");
    expect(clases).toHaveLength(2);
    for (const c of clases) expect(c).toBe("ok");
  });

  it("«ok» sigue verde y los fallos siguen rojos", () => {
    expect(chipsResultado("ok")).toEqual(["ok", "ok"]);
    for (const r of ["error 500", "fallido", "okupa"]) expect(chipsResultado(r)).toEqual(["mal", "mal"]);
    expect(chipsResultado(null)).toEqual(["gris", "gris"]);
  });
});

describe("Repaso 22 · Logs › Actividad a 375 px: un resultado largo no se sale de la tarjeta", () => {
  it("en la vista móvil, el chip de resultado puede partirse en líneas", () => {
    const fila: Actividad = { id: "01L", creado_en: "2026-12-09T10:00:00.000Z", marca_id: "m", quien: "sistema", tipo: "metricas.leer_horaria", donde: null, resultado: "ok: 6 lecturas, 0 publicaciones actualizadas, 0 sin datos", nota: null } as Actividad;
    const h = renderToStaticMarkup(createElement(ListaActividad, { datos: [fila] }));
    const movil = h.slice(0, h.indexOf("</ul>"));
    const clases = movil.match(/<span class="(chip [^"]*)">ok: 6 lecturas/)?.[1] ?? "";
    expect(clases, "no se encontró el chip en la vista móvil").not.toBe("");
    expect(clases).toMatch(/!whitespace-normal/);
    expect(clases).toMatch(/\[overflow-wrap:anywhere\]/);
  });
});
