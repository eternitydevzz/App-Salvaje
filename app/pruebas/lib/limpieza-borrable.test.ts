// H42 · la última barrera antes de borrar: borrableEnDatos.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { borrableEnDatos } from "@/lib/limpieza";

describe("H42 · borrableEnDatos", () => {
  const raiz = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mclips-raiz-")));
  const fuera = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mclips-fuera-")));
  fs.mkdirSync(path.join(raiz, "trabajos", "T1", "salida"), { recursive: true });
  fs.writeFileSync(path.join(raiz, "trabajos", "T1", "salida", "v.mp4"), "x");
  for (const d of ["brutos", "estilos", "modelos"]) {
    fs.mkdirSync(path.join(raiz, d, "X"), { recursive: true });
  }
  fs.writeFileSync(path.join(raiz, "maestria.db"), "x");
  fs.writeFileSync(path.join(fuera, "f.mp4"), "x");
  fs.mkdirSync(path.join(fuera, "T2"));
  fs.symlinkSync(fuera, path.join(raiz, "enlace"));
  fs.symlinkSync(path.join(fuera, "f.mp4"), path.join(raiz, "trabajos", "T1", "enlace.mp4"));

  it("acepta lo normal dentro de datos", () => {
    expect(borrableEnDatos(raiz, path.join(raiz, "trabajos", "T1"))).toBe(true);
    expect(borrableEnDatos(raiz, path.join(raiz, "trabajos", "T1", "salida", "v.mp4"))).toBe(true);
  });

  it("rechaza fuera de datos, la raíz y las carpetas de primer nivel", () => {
    expect(borrableEnDatos(raiz, raiz)).toBe(false);
    expect(borrableEnDatos(raiz, path.join(raiz, "trabajos"))).toBe(false);
    expect(borrableEnDatos(raiz, path.join(fuera, "f.mp4"))).toBe(false);
    expect(borrableEnDatos(raiz, path.join(raiz, "trabajos", "..", "..", path.basename(fuera), "f.mp4"))).toBe(false);
  });

  it("rechaza brutos/, estilos/, modelos/ y la base", () => {
    for (const d of ["brutos", "estilos", "modelos"]) expect(borrableEnDatos(raiz, path.join(raiz, d, "X"))).toBe(false);
    expect(borrableEnDatos(raiz, path.join(raiz, "maestria.db"))).toBe(false);
  });

  it("rechaza enlaces simbólicos y lo que cuelga de una carpeta enlazada", () => {
    expect(borrableEnDatos(raiz, path.join(raiz, "trabajos", "T1", "enlace.mp4"))).toBe(false);
    expect(borrableEnDatos(raiz, path.join(raiz, "enlace", "T2"))).toBe(false);
    expect(borrableEnDatos(raiz, path.join(raiz, "enlace", "f.mp4"))).toBe(false);
  });
});
