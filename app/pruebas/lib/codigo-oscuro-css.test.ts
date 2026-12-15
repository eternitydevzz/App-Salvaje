// Repaso 22 · En oscuro, el bloque `.codigo` de Sistema (#0d1b46) casi no se distinguía de la tarjeta.
// Lee globals.css (solo lectura) y mide: el modo claro no cambia y en oscuro el bloque se separa de la tarjeta.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const css = fs.readFileSync(path.resolve(__dirname, "../../src/app/globals.css"), "utf8");

/** Declaraciones de la regla cuyo selector es exactamente `selector` (sin @media). */
function regla(selector: string): Record<string, string> | null {
  const re = new RegExp(`(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`);
  const m = css.match(re);
  if (!m) return null;
  const decl: Record<string, string> = {};
  for (const d of m[1].split(";")) {
    const i = d.indexOf(":");
    if (i > 0) decl[d.slice(0, i).trim()] = d.slice(i + 1).trim();
  }
  return decl;
}

function rgb(color: string): [number, number, number] {
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) as [number, number, number];
  throw new Error(`color no soportado en la prueba: ${color}`);
}
function luminancia(c: [number, number, number]): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contraste = (a: [number, number, number], b: [number, number, number]) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// Tarjeta en oscuro: --panel rgb(22 32 64 / .48) sobre --fondo #060a18 (sin contar los degradados) y,
// con «reducir transparencia», el panel opaco #101a38.
const fondo = [6, 10, 24];
const tarjetaVidrio = [22, 32, 64].map((v, i) => Math.round(v * 0.48 + fondo[i] * 0.52)) as [number, number, number];
const tarjetaOpaca = rgb("#101a38");

describe("Repaso 22 · bloque .codigo de Sistema", () => {
  it("el modo claro: fondo azul medianoche #081224 y texto marfil #F7ECD8 (SALVAJE)", () => {
    const claro = regla(".codigo");
    expect(claro).not.toBeNull();
    expect(claro!.background).toBe("#081224");
    expect(claro!.color).toBe("#F7ECD8");
  });

  it("en oscuro tiene regla propia, con fondo más oscuro que la tarjeta y un contorno visible", () => {
    const oscuro = regla(".dark .codigo");
    expect(oscuro, "falta .dark .codigo en globals.css").not.toBeNull();
    const bg = rgb(oscuro!.background);
    // Antes: #0d1b46 era MÁS claro que la tarjeta de vidrio y casi igual que la opaca (contraste 1.05).
    expect(contraste(rgb("#0d1b46"), tarjetaOpaca)).toBeLessThan(1.1);
    expect(luminancia(bg)).toBeLessThan(luminancia(tarjetaVidrio));
    expect(luminancia(bg)).toBeLessThan(luminancia(tarjetaOpaca));
    expect(contraste(bg, tarjetaOpaca)).toBeGreaterThanOrEqual(1.15);
    // Contorno de 1 px por dentro (no mueve el tamaño del bloque) con alfa suficiente para verse.
    const sombra = oscuro!["box-shadow"] ?? "";
    const alfa = sombra.match(/inset\s+0\s+0\s+0\s+1px\s+rgb\(\s*\d+\s+\d+\s+\d+\s*\/\s*([.\d]+)\s*\)/);
    expect(alfa, `contorno inset 1px esperado, hay: «${sombra}»`).not.toBeNull();
    expect(Number(alfa![1])).toBeGreaterThanOrEqual(0.2);
  });

  it("en oscuro el texto sigue con contraste AAA (≥ 7) sobre el fondo nuevo", () => {
    const oscuro = regla(".dark .codigo")!;
    const texto = rgb(oscuro.color ?? regla(".codigo")!.color);
    expect(contraste(texto, rgb(oscuro.background))).toBeGreaterThanOrEqual(7);
  });
});
