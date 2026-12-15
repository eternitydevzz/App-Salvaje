// @vitest-environment jsdom
// Pasada visual, hallazgo 5: el logo propio de la marca (p. ej. una M marino sobre transparente) desaparecía en oscuro.
// Ahora va siempre dentro de una placa (.logo-propio): clara por defecto y marina solo si el logo es claro de verdad.
// Diseño: docs/superpowers/specs/2026-12-14-logo-propio-placa-design.md
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push() {}, replace() {} }) }));

const { ProveedorIdioma } = await import("@/componentes/Idioma");
const { Cabecera, LogoPropio, placaParaLogo } = await import("@/componentes/Cabecera");
const { FilaLogo } = await import("@/componentes/GMarca");
const { EncabezadoBienvenida, CapaBienvenida } = await import("@/componentes/Onboarding");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Imagen de n píxeles RGBA iguales más `transparentes` píxeles con alfa 0. */
function pixeles(rgba: [number, number, number, number], n: number, transparentes = 0): Uint8ClampedArray {
  const d = new Uint8ClampedArray((n + transparentes) * 4);
  for (let i = 0; i < n; i++) d.set(rgba, i * 4);
  return d;
}

describe("placaParaLogo", () => {
  it("logo oscuro o de color sobre transparente: placa clara", () => {
    expect(placaParaLogo(pixeles([13, 27, 70, 255], 100, 300))).toBe("clara"); // la M marino de los datos sembrados
    expect(placaParaLogo(pixeles([192, 44, 59, 255], 100, 300))).toBe("clara"); // rojo
  });

  it("logo claro sobre transparente (blanco, amarillo): placa oscura", () => {
    expect(placaParaLogo(pixeles([255, 255, 255, 255], 100, 300))).toBe("oscura");
    expect(placaParaLogo(pixeles([250, 220, 60, 255], 100, 300))).toBe("oscura");
  });

  it("logo con su propio fondo (casi sin transparencia): placa clara, solo de marco", () => {
    expect(placaParaLogo(pixeles([255, 255, 255, 255], 400))).toBe("clara");
    expect(placaParaLogo(pixeles([255, 255, 255, 255], 380, 20))).toBe("clara");
  });

  it("sin píxeles visibles o sin datos: placa clara", () => {
    expect(placaParaLogo(pixeles([255, 255, 255, 0], 0, 400))).toBe("clara");
    expect(placaParaLogo(new Uint8ClampedArray(0))).toBe("clara");
    // Casi transparentes (alfa < 50 %) no cuentan.
    expect(placaParaLogo(pixeles([255, 255, 255, 60], 100, 300))).toBe("clara");
  });
});

const conIdioma = (hijo: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ProveedorIdioma, null, hijo));
/** El primer `<span class="logo-propio …" data-placa="…"><img …></span>` del HTML. */
const placa = (html: string) => /<span class="logo-propio[^"]*" data-placa="(clara|oscura)"><img [^>]*src="(\/api\/marca\/logo[^"]*)"[^>]*\/?><\/span>/.exec(html);

describe("LogoPropio y sus sitios", () => {
  it("pinta la placa (clara mientras carga) con la imagen dentro", () => {
    const html = renderToStaticMarkup(createElement(LogoPropio, { src: "/api/marca/logo?v=1", className: "h-10 w-10" }));
    const p = placa(html);
    expect(p, html).not.toBeNull();
    expect(p![1]).toBe("clara");
    expect(html).toContain("h-10 w-10");
  });

  it("Mi marca, la entrada y la capa «Bienvenida» usan la placa con el logo propio", () => {
    for (const html of [
      conIdioma(createElement(FilaLogo, { ruta: "marca/logo-X.png", ocupado: null, alQuitar: () => {} })),
      conIdioma(createElement(EncabezadoBienvenida, { marca: { nombre: "Estudio Ana", tiene_logo: true } })),
      conIdioma(createElement(CapaBienvenida, { marca: { nombre: "Estudio Ana", tiene_logo: true }, saliendo: false })),
    ]) {
      expect(placa(html), html).not.toBeNull();
    }
  });

  it("sin logo propio, sigue el de Maestria sin placa", () => {
    const html = conIdioma(createElement(FilaLogo, { ruta: null, ocupado: null, alQuitar: () => {} }));
    expect(html).toContain("logo-maestria");
    expect(html).not.toContain("logo-propio");
  });
});

describe("cabecera (barra lateral) con logo propio", () => {
  let raiz: Root | null = null;
  let caja: HTMLDivElement;
  afterEach(async () => {
    if (raiz) await act(async () => raiz!.unmount());
    raiz = null;
    caja?.remove();
    vi.unstubAllGlobals();
  });

  it("al cargar el logo, lo pinta dentro de la placa", async () => {
    const json = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { "content-type": "application/json" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (entrada: RequestInfo | URL) => {
        const url = String(entrada);
        if (url === "/api/sesion") return json({ hay_cuenta: true, sesion_abierta: true, persona: { email: "a@b.c" } });
        if (url === "/api/marca") return json({ nombre: "Marca" });
        if (url === "/api/marca/publica") return json({ nombre: "Marca", tiene_logo: true });
        if (url.startsWith("/api/errores")) return json({ errores: [] });
        return json({});
      }),
    );
    // jsdom no carga imágenes: la precarga de LogoMarca responde enseguida.
    vi.stubGlobal(
      "Image",
      class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_: string) {
          setTimeout(() => this.onload?.(), 0);
        }
      },
    );
    caja = document.createElement("div");
    document.body.appendChild(caja);
    raiz = createRoot(caja);
    await act(async () => raiz!.render(createElement(ProveedorIdioma, null, createElement(Cabecera, null, createElement("p", null, "x")))));
    for (let i = 0; i < 100 && !caja.querySelector(".logo-propio"); i++) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });
    }
    const p = caja.querySelector(".logo-propio");
    expect(p, caja.innerHTML).not.toBeNull();
    expect(p!.getAttribute("data-placa")).toBe("clara");
    expect(p!.querySelector("img")?.getAttribute("src")).toMatch(/^\/api\/marca\/logo\?v=/);
  });
});

describe("globals.css", () => {
  const css = readFileSync(join(__dirname, "../../src/app/globals.css"), "utf8");
  const reglas = [...css.matchAll(/([^{}]*\.logo-propio[^{}]*)\{([^}]*)\}/g)].map((m) => ({ selector: m[1].trim(), cuerpo: m[2] }));

  it("tiene la placa clara y la oscura, con relleno y la imagen en contain", () => {
    expect(reglas.some((r) => /^\.logo-propio$/.test(r.selector.split("\n").pop()!.trim()) && /background/.test(r.cuerpo))).toBe(true);
    expect(reglas.some((r) => r.selector.includes('[data-placa="oscura"]') && /--marino/.test(r.cuerpo))).toBe(true);
    // El margen lo da el tamaño de la imagen (un padding en % se calcularía sobre el ancho del padre, no de la placa).
    const img = reglas.find((r) => r.selector.includes("> img"));
    expect(img?.cuerpo).toMatch(/object-fit:\s*contain/);
    expect(img?.cuerpo).toMatch(/width:\s*76%/);
    for (const r of reglas) expect(r.cuerpo, r.selector).not.toMatch(/padding:\s*[\d.]+%/);
  });

  it("no recolorea el logo (ni filter ni invert)", () => {
    for (const r of reglas) expect(r.cuerpo, r.selector).not.toMatch(/filter|invert|mix-blend/);
  });
});
