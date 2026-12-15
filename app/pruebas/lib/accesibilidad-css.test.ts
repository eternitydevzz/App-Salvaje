// N9 (e) · FR-042: reducir movimiento y transparencia. Lee globals.css (solo lectura) y comprueba que sus reglas existen
// y quitan lo que deben. MCLIPS_CSS_PRUEBA permite apuntar a otra hoja para ver el rojo sin tocar globals.css.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const RUTA = process.env.MCLIPS_CSS_PRUEBA || path.resolve(__dirname, "../../src/app/globals.css");
const css = fs.readFileSync(RUTA, "utf8");

/** Cuerpo de cada bloque `@media <condición> { … }` con esa condición exacta (llaves equilibradas). */
function bloques(condicion: string): string[] {
  const salida: string[] = [];
  let desde = 0;
  for (;;) {
    const i = css.indexOf(`@media ${condicion}`, desde);
    if (i < 0) return salida;
    const abre = css.indexOf("{", i);
    let nivel = 0;
    let j = abre;
    for (; j < css.length; j++) {
      if (css[j] === "{") nivel++;
      else if (css[j] === "}" && --nivel === 0) break;
    }
    salida.push(css.slice(abre + 1, j));
    desde = j;
  }
}

describe("FR-042 · globals.css respeta las preferencias de accesibilidad del sistema", () => {
  it("con «reducir movimiento» quita animaciones y transiciones a todo", () => {
    const b = bloques("(prefers-reduced-motion: reduce) {").join("\n");
    expect(b, "falta @media (prefers-reduced-motion: reduce)").not.toBe("");
    expect(b).toMatch(/\*\s*,\s*\*::before\s*,\s*\*::after\s*\{[^}]*animation:\s*none\s*!important/);
    expect(b).toMatch(/\*\s*,\s*\*::before\s*,\s*\*::after\s*\{[^}]*transition:\s*none\s*!important/);
  });

  it("con «reducir transparencia» quita el desenfoque del vidrio y vuelve opacos los paneles (claro y oscuro)", () => {
    const b = bloques("(prefers-reduced-transparency: reduce) {").join("\n");
    expect(b, "falta @media (prefers-reduced-transparency: reduce)").not.toBe("");
    expect(b).toMatch(/\.vidrio\s*\{[^}]*(?:^|[\s;{])backdrop-filter:\s*none/);
    expect(b).toMatch(/\.vidrio\s*\{[^}]*-webkit-backdrop-filter:\s*none/);
    // F0: el oscuro va por la clase `.dark` en <html> (botón de tema), no por prefers-color-scheme.
    for (const [nombre, selector] of [["claro", ":root"], ["oscuro", ":root.dark"]] as const) {
      const r = regla(b, selector);
      expect(r, `falta la regla ${selector} dentro de reducir transparencia`).not.toBeNull();
      for (const v of ["--panel", "--panel-2"]) {
        const m = r!.match(new RegExp(`${v}:\\s*([^;}]+)`));
        expect(m, `${nombre}: falta ${v}`).not.toBeNull();
        expect(m![1].trim(), `${nombre}: ${v} debe ser un color opaco`).toMatch(/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i);
      }
    }
  });
});

describe("H22 · FR-042: el teleprompter y Publicar también respetan las preferencias", () => {
  const componente = (n: string) => fs.readFileSync(path.resolve(__dirname, "../../src/componentes", n), "utf8");

  it("la barra de mandos del teleprompter no lleva desenfoque fijo: usa .mandos-tele, que «reducir transparencia» vuelve opaca", () => {
    const tele = componente("PTeleprompter.tsx");
    expect(tele).not.toMatch(/backdrop-blur/);
    expect(tele).toMatch(/className="[^"]*\bmandos-tele\b/);
    expect(css).toMatch(/\.mandos-tele\s*\{[^}]*backdrop-filter:\s*blur/);
    const b = bloques("(prefers-reduced-transparency: reduce) {").join("\n");
    const r = regla(b, ".mandos-tele");
    expect(r, "falta .mandos-tele dentro de reducir transparencia").not.toBeNull();
    expect(r!).toMatch(/(?:^|[\s;])backdrop-filter:\s*none/);
    expect(r!).toMatch(/-webkit-backdrop-filter:\s*none/);
    expect(r!).toMatch(/background:\s*#[0-9a-f]{3,6}\b/i);
  });

  it("Publicar no hace scroll suave con «reducir movimiento» (como Vídeos)", () => {
    const pub = componente("CPublicar.tsx");
    expect(pub).not.toMatch(/behavior:\s*"smooth"/);
    expect(pub).toMatch(/prefers-reduced-motion: reduce/);
  });
});

/** Cuerpo de la primera regla `<selector> { … }` del texto (selector exacto, sin anidar). */
function regla(texto: string, selector: string): string | null {
  const m = texto.match(new RegExp(`(?:^|[}\\s])${selector.replace(/[.:]/g, "\\$&")}\\s*\\{([^}]*)\\}`));
  return m ? m[1] : null;
}

/** Tokens de color de docs/maqueta-v1.html que cambian entre claro y oscuro. */
const TOKENS_DOS_MODOS = [
  "--fondo", "--fondo-2", "--panel", "--panel-2", "--solido", "--borde", "--borde-fuerte", "--brillo", "--apagado",
  "--texto", "--texto-2", "--texto-3", "--primario", "--primario-2", "--primario-suave",
  "--oro", "--oro-suave", "--ok", "--ok-suave", "--mal", "--mal-suave", "--aviso", "--aviso-suave", "--morado", "--morado-suave", "--sombra",
];

describe("F0 · tokens de la maqueta v1 y tema por clase", () => {
  it("el oscuro va por la clase `.dark` (botón de tema), nunca por @media (prefers-color-scheme)", () => {
    expect(css).not.toMatch(/prefers-color-scheme/);
    expect(regla(css, ".dark"), "falta la regla .dark { … }").not.toBeNull();
  });

  it("cada token de color está en claro (:root) y en oscuro (.dark), y --marino en :root", () => {
    const claro = regla(css, ":root")!;
    const oscuro = regla(css, ".dark")!;
    for (const v of TOKENS_DOS_MODOS) {
      expect(claro, `claro: falta ${v}`).toMatch(new RegExp(`${v}:`));
      expect(oscuro, `oscuro: falta ${v}`).toMatch(new RegExp(`${v}:`));
    }
    expect(claro).toMatch(/--marino:\s*#081224/); // SALVAJE: azul medianoche
  });

  // SALVAJE: los dos resplandores del panel SALVAJE (azul arriba y ámbar en la esquina) en claro y en oscuro.
  it("el fondo claro tiene los 2 resplandores SALVAJE y el oscuro los suyos", () => {
    const body = regla(css, "body")!;
    expect(body.match(/radial-gradient\(/g)?.length).toBe(2);
    expect(body).toMatch(/var\(--resplandor-a\)/);
    expect(body).toMatch(/var\(--resplandor-b\)/);
    const bodyOscuro = regla(css, ".dark body");
    expect(bodyOscuro, "falta .dark body { … }").not.toBeNull();
    expect(bodyOscuro!.match(/radial-gradient\(/g)?.length).toBe(2);
  });

  it("los controles nativos siguen al tema (color-scheme)", () => {
    expect(regla(css, ":root")).toMatch(/color-scheme:\s*light/);
    expect(regla(css, ".dark")).toMatch(/color-scheme:\s*dark/);
  });
});
