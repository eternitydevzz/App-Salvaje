// @vitest-environment jsdom
// Logs a 640–1280 px (docs/superpowers/specs/2026-12-14-logs-tablas-anchos-design.md). Medido con los datos sembrados:
// · Errores: la tabla medía 1472 px en una caja de 574–938 px; «Marcar arreglado» quedaba fuera de la vista en todos los anchos
//   desde sm. Un mensaje largo sin espacios (JSON de un servicio) no se partía y el sitio es un chip que no se parte.
// · Actividad: 720 px en 574–702 px (640, 768 y 1024): el chip de resultado («ok: 0 lecturas, …») no se partía.
// Arreglo, con el patrón de Inicio: la tabla de Errores solo cuando su caja da para ella (consulta de contenedor) y la lista
// por debajo; mensajes y chips que se parten; el botón dice qué error marca y mide 40 px en la lista.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { traducir, type ClaveTexto } from "@/i18n/textos";
import type { Actividad, ErrorRegistrado } from "@/contratos/tipos";

const idiomaPrueba = vi.hoisted(() => ({ actual: "es" as "es" | "en" }));
vi.mock("@/componentes/Idioma", async (original) => {
  const real = await original<typeof import("@/componentes/Idioma")>();
  return {
    ...real,
    useIdioma: () => ({ idioma: idiomaPrueba.actual, cambiar: () => undefined, t: (k: ClaveTexto, v?: Record<string, string | number>) => traducir(idiomaPrueba.actual, k, v) }),
  };
});
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/logs", useRouter: () => ({ push: () => undefined }) }));

import { ListaActividad, ListaErrores } from "@/componentes/Logs";

afterEach(() => {
  idiomaPrueba.actual = "es";
});

const JSON_LARGO = 'sin_permiso (403): {"success":true,"credits_remaining":1245,"credits_charged":0,"error":"forbidden_for_this_plan_xxxxxxxxxxxxxxxx"}';

function errores(): ErrorRegistrado[] {
  const base = { marca_id: "M", veces: 1, codigo: null, arreglado_en: null, arreglado_por: null, creado_en: "2026-12-11T10:00:00Z" } as const;
  return [
    { ...base, id: "E1", sitio: "conexion.probar.scrapecreators", texto: JSON_LARGO, veces: 4, primero_en: "2026-12-11T10:00:00Z", ultimo_en: "2026-12-14T12:48:38Z" },
    { ...base, id: "E2", sitio: "publicar.zernio", texto: "Fallo de Zernio", primero_en: "2026-12-11T10:00:00Z", ultimo_en: "2026-12-12T12:27:20Z" },
    { ...base, id: "E3", sitio: "trabajo.reelkit", texto: "No se pudo renderizar el reel.", primero_en: "2026-12-11T10:00:00Z", ultimo_en: "2026-12-11T19:48:23Z", arreglado_en: "2026-12-11T20:00:00Z", arreglado_por: "persona" },
  ] as ErrorRegistrado[];
}

function vistaErrores(idioma: "es" | "en" = "es"): HTMLElement {
  idiomaPrueba.actual = idioma;
  const html = renderToStaticMarkup(createElement(ListaErrores, { datos: errores(), marcando: null, onMarcar: () => undefined }));
  return new DOMParser().parseFromString(`<body><div id="r">${html}</div></body>`, "text/html").getElementById("r")!;
}

function vistaActividad(): HTMLElement {
  const datos = [
    { id: "A1", marca_id: "M", quien: "sistema", tipo: "lector.horario", donde: "lector horario", resultado: "ok: 0 lecturas, 0 publicaciones actualizadas, 10 sin datos", nota: null, creado_en: "2026-12-14T20:33:27Z" },
  ] as Actividad[];
  const html = renderToStaticMarkup(createElement(ListaActividad, { datos }));
  return new DOMParser().parseFromString(`<body><div id="r">${html}</div></body>`, "text/html").getElementById("r")!;
}

const clases = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/);

describe("Logs › Errores entre 640 y 1280 px", () => {
  it("la tabla y la lista se alternan por el ancho de su caja (consulta de contenedor), no por el de la ventana", () => {
    const r = vistaErrores();
    const raiz = r.firstElementChild!;
    expect(clases(raiz)).toContain("@container");
    const caja = r.querySelector(".overflow-x-auto")!;
    const punto = clases(caja).find((c) => /^@\w+:block$/.test(c));
    expect(punto, "la caja de la tabla se enseña con @…:block").toBeDefined();
    expect(clases(caja)).toEqual(expect.arrayContaining(["hidden", "relative"]));
    expect(clases(caja).some((c) => c.startsWith("sm:"))).toBe(false);
    const lista = r.querySelector("ul")!;
    expect(clases(lista)).toContain(punto!.replace(":block", ":hidden"));
    expect(clases(lista).some((c) => c.startsWith("sm:"))).toBe(false);
  });

  it("los textos largos se parten: mensaje con overflow-wrap:anywhere y el sitio como chip que puede bajar de línea", () => {
    const r = vistaErrores();
    const filas = r.querySelectorAll<HTMLTableRowElement>("tbody tr");
    expect(filas).toHaveLength(3);
    const mensaje = [...filas[0].querySelectorAll("p")].find((p) => p.textContent === JSON_LARGO)!;
    expect(clases(mensaje)).toContain("[overflow-wrap:anywhere]");
    const sitio = filas[0].querySelector("code")!;
    expect(clases(sitio)).toContain("!whitespace-normal");
    expect(sitio.textContent).toBe("conexion.probar.scrapecreators");
    expect(sitio.querySelectorAll("wbr")).toHaveLength(2);
    // La fecha de la columna «Cuándo» puede ir en dos líneas (fecha / hora).
    expect(clases(filas[0].cells[1])).not.toContain("whitespace-nowrap");
    expect(clases(filas[0].querySelector("td:last-child"))).toContain("!text-right");
  });

  it("la lista no pierde nada: estado, veces, sitio, mensaje, fechas y el botón de 40 px", () => {
    const r = vistaErrores();
    const items = r.querySelectorAll("ul > li");
    expect(items).toHaveLength(3);
    const t = items[0].textContent!;
    for (const trozo of ["Pendiente", "4 veces", "conexion.probar.scrapecreators", JSON_LARGO, "Primera vez", "Última vez"]) expect(t).toContain(trozo);
    expect(clases([...items[0].querySelectorAll("p")].find((p) => p.textContent === JSON_LARGO))).toContain("[overflow-wrap:anywhere]");
    expect(clases(items[0].querySelector("button"))).toContain("!min-h-10");
    // El arreglado no tiene botón, pero sí quién y cuándo lo arregló.
    expect(items[2].querySelector("button")).toBeNull();
    expect(items[2].textContent).toContain("Arreglado");
    expect(items[2].textContent).toContain("(Tú)");
  });

  it("«Marcar arreglado» dice qué error marca (sitio y última vez), con el texto visible al principio, en español e inglés", () => {
    const es = vistaErrores("es");
    const nombres = [...es.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
    expect(nombres).toHaveLength(4); // 2 pendientes × (lista + tabla)
    expect(nombres[0]).toMatch(/^Marcar arreglado: conexion\.probar\.scrapecreators, /);
    expect(nombres[1]).toMatch(/^Marcar arreglado: publicar\.zernio, /);
    expect(nombres.slice(2)).toEqual(nombres.slice(0, 2));
    for (const b of es.querySelectorAll("button")) expect(b.textContent).toBe("Marcar arreglado");
    const en = vistaErrores("en");
    expect(en.querySelector("button")?.getAttribute("aria-label")).toMatch(/^Mark as fixed: conexion\.probar\.scrapecreators, /);
  });
});

describe("Logs › Actividad entre 640 y 1024 px", () => {
  it("el chip de resultado de la tabla se parte en vez de ensanchar la tabla", () => {
    const r = vistaActividad();
    const chip = r.querySelector("table td:last-child .chip")!;
    expect(chip.textContent).toBe("ok: 0 lecturas, 0 publicaciones actualizadas, 10 sin datos");
    expect(clases(chip)).toEqual(expect.arrayContaining(["!whitespace-normal", "[overflow-wrap:anywhere]"]));
    // En varias líneas, esquinas de 8 px (con 99 px el chip era una mancha) y la columna «Qué» no se queda tan estrecha
    // que parta «automática» a mitad de palabra.
    expect(clases(chip)).toContain("!rounded-lg");
    expect(clases(r.querySelector("table td:nth-child(3)"))).toContain("min-w-[7rem]");
    expect(clases(r.querySelector("table td:last-child"))).toContain("min-w-[8rem]"); // «publicaciones» entera
    // La fecha baja de línea (fecha / hora) para que «/api/sesion» quepa entero a 640 px.
    expect(clases(r.querySelector("table td:first-child"))).not.toContain("whitespace-nowrap");
  });
});
