// Icono de la pestaña (ensayo del 11-dic: /favicon.ico daba 404). Next lo sirve desde src/app/icon.png y pone su <link rel="icon">.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("icono de la app", () => {
  it("existe src/app/icon.png, es un PNG cuadrado de al menos 32 px", () => {
    const f = path.join(__dirname, "../../src/app/icon.png");
    expect(fs.existsSync(f)).toBe(true);
    const b = fs.readFileSync(f);
    expect(b.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    const ancho = b.readUInt32BE(16), alto = b.readUInt32BE(20);
    expect(ancho).toBe(alto);
    expect(ancho).toBeGreaterThanOrEqual(32);
  });

  it("existe src/app/favicon.ico (para /favicon.ico, que piden Safari y otras herramientas), un ICO con 16, 32 y 48 px", () => {
    const f = path.join(__dirname, "../../src/app/favicon.ico");
    expect(fs.existsSync(f)).toBe(true);
    const b = fs.readFileSync(f);
    expect(b.readUInt16LE(0)).toBe(0); // reservado
    expect(b.readUInt16LE(2)).toBe(1); // 1 = icono
    const n = b.readUInt16LE(4);
    const lados = Array.from({ length: n }, (_, i) => b[6 + i * 16] || 256);
    expect(lados).toEqual(expect.arrayContaining([16, 32, 48]));
  });
});
