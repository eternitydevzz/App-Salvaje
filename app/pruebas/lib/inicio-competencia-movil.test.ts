// @vitest-environment jsdom
// Hallazgo 6 de la pasada visual (docs/superpowers/specs/2026-12-14-inicio-competencia-movil-design.md): en móvil la tabla
// «Competencia · lo que más les funciona» dejaba «Ver reel» fuera de la pantalla. Desde sm, la tabla; por debajo, una lista
// con todo visible. El enlace dice a qué cuenta lleva.
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { traducir, type ClaveTexto } from "@/i18n/textos";

const idiomaPrueba = vi.hoisted(() => ({ actual: "es" as "es" | "en" }));
vi.mock("@/componentes/Idioma", async (original) => {
  const real = await original<typeof import("@/componentes/Idioma")>();
  return {
    ...real,
    useIdioma: () => ({ idioma: idiomaPrueba.actual, cambiar: () => undefined, t: (k: ClaveTexto, v?: Record<string, string | number>) => traducir(idiomaPrueba.actual, k, v) }),
  };
});

import { InicioVista, resumenInicio, type DatosInicio } from "@/componentes/Inicio";

afterEach(() => {
  idiomaPrueba.actual = "es";
});

const AHORA = new Date("2026-12-10T18:00:00Z");

function datos(): DatosInicio {
  return {
    brutos: [],
    clips: [],
    publicaciones: [],
    metricas: [],
    creditos: null,
    trabajos: [],
    competencia: [
      { id: "K1", usuario: "rival.ai" },
      { id: "K2", usuario: "otra.agencia" },
    ],
    videos: [
      { id: "V1", cuenta_competencia_id: "K1", url: "https://instagram.com/reel/1", vistas: 90000, veces_sobre_media: 4.2 },
      { id: "V2", cuenta_competencia_id: "K2", url: "https://instagram.com/reel/2", vistas: null, veces_sobre_media: 2.1 },
      { id: "V3", cuenta_competencia_id: "K1", url: "https://instagram.com/reel/3", vistas: 1, veces_sobre_media: 0.5 },
    ],
    conexiones: [{ servicio: "claude", configurada: true }],
  };
}

function seccion(idioma: "es" | "en" = "es"): HTMLElement {
  idiomaPrueba.actual = idioma;
  const html = renderToStaticMarkup(createElement(InicioVista, { resumen: resumenInicio(datos(), AHORA) }));
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  return doc.querySelector('section[aria-labelledby="inicio-competencia"]') as HTMLElement;
}

describe("Inicio · competencia en móvil", () => {
  it("la tabla solo se ve desde sm y sin deslizar de lado", () => {
    const s = seccion();
    const tabla = s.querySelector("table")!;
    expect(tabla.className.split(/\s+/)).toEqual(expect.arrayContaining(["hidden", "sm:table"]));
    expect(s.querySelector(".overflow-x-auto")).toBeNull();
    expect(tabla.querySelectorAll('th[scope="col"]').length).toBe(4);
  });

  it("por debajo de sm, una lista con un elemento por reel: cuenta, chip con contexto, vistas y Ver reel", () => {
    const s = seccion();
    const lista = s.querySelector("ul")!;
    expect(lista.className.split(/\s+/)).toContain("sm:hidden");
    const items = [...lista.querySelectorAll(":scope > li")];
    expect(items).toHaveLength(3);
    const [primero, segundo, tercero] = items;
    expect(primero.textContent).toContain("@rival.ai");
    expect(primero.querySelector(".chip.ok")?.textContent).toBe("4,2× su media");
    expect(primero.textContent).toContain("90.000 vistas");
    expect(tercero.textContent).toContain("1 vista");
    expect(tercero.textContent).not.toContain("1 vistas");
    expect(tercero.querySelector(".chip.gris")?.textContent).toBe("0,5× su media");
    // Un null no se pinta: ni 0 ni guion.
    expect(segundo.textContent).not.toMatch(/vista|—|\b0\b/);
    const a = primero.querySelector("a")!;
    expect(a.getAttribute("href")).toBe("https://instagram.com/reel/1");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.textContent).toBe("Ver reel");
    // Alto táctil de 40 px y botón de la tabla a la derecha: con «!», porque .btn-peq y th/td de globals.css van fuera de capa.
    expect(a.className.split(/\s+/)).toContain("!min-h-10");
    expect(s.querySelector("table td:last-child")?.className).toBe("!text-right");
  });

  it("el enlace dice a qué cuenta lleva (tabla y lista), en español y en inglés", () => {
    const es = seccion("es");
    const nombres = [...es.querySelectorAll("a")].map((a) => a.getAttribute("aria-label"));
    expect(nombres).toEqual([
      "Ver reel de @rival.ai",
      "Ver reel de @otra.agencia",
      "Ver reel de @rival.ai",
      "Ver reel de @rival.ai",
      "Ver reel de @otra.agencia",
      "Ver reel de @rival.ai",
    ]);
    const en = seccion("en");
    expect(en.querySelector("ul a")?.getAttribute("aria-label")).toBe("View reel by @rival.ai");
    expect(en.querySelector("ul .chip")?.textContent).toBe("4.2× their average");
    expect(en.querySelector("ul")?.textContent).toContain("90,000 views");
  });

  it("los números de Inicio usan el formato común de la app (localDe: en-GB en inglés), no uno propio en en-US", () => {
    const codigo = readFileSync(join(__dirname, "../../src/componentes/Inicio.tsx"), "utf8");
    expect(codigo).not.toContain("en-US");
    expect(codigo).toMatch(/import \{[^}]*\bnumero\b[^}]*\} from "@\/lib\/formato-graficos"/);
  });
});
