// Next busca la raíz del proyecto subiendo por las carpetas y avisaba de un package-lock.json suelto fuera del repo
// (p. ej. en ~/: hallazgo de R3-11, 2026-12-10). La raíz se fija en next.config.ts: es app/, la misma que Next ya
// elegía, así que no cambia nada de la compilación y el aviso desaparece.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import config from "../../next.config";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

describe("next.config.ts · raíz del proyecto", () => {
  it("fija turbopack.root en la carpeta app/ (sin depender de lockfiles de fuera del repo)", () => {
    expect(config.turbopack?.root).toBe(APP);
  });

  it("es la misma raíz que Next ya deducía con el package-lock.json de app/", async () => {
    const { findRootDirAndLockFiles } = await import("next/dist/lib/find-root.js");
    expect(findRootDirAndLockFiles(APP).rootDir).toBe(APP);
  });
});
