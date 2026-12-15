// A11 · F1b: config.ts lee la URL y la anon guardadas desde Ajustes; las variables de entorno siguen mandando.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { modoCentral, ARCHIVO_SERVIDOR } from "@/lib/central/config";

function carpetaCon(guardado: Record<string, unknown>): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-servidor-"));
  fs.writeFileSync(path.join(d, ARCHIVO_SERVIDOR), JSON.stringify(guardado));
  return d;
}

const ACTIVO = { ref: "abcdefghijklmnopqrst", url: "https://abcdefghijklmnopqrst.supabase.co", anon: "anon-guardada", token_cifrado: null, activo: true };

describe("modoCentral con el servidor guardado desde Ajustes", () => {
  it("sin variables, usa la URL y la anon guardadas si el servidor está activo", () => {
    expect(modoCentral({ MCLIPS_SIMULAR: "1", MCLIPS_DATOS: carpetaCon(ACTIVO) })).toEqual({ url: ACTIVO.url, anon: "anon-guardada" });
  });

  it("las variables de entorno mandan sobre lo guardado", () => {
    const entorno = { MCLIPS_DATOS: carpetaCon(ACTIVO), MCLIPS_CENTRAL_URL: "http://127.0.0.1:54321", MCLIPS_CENTRAL_ANON: "anon-local" };
    expect(modoCentral(entorno)).toEqual({ url: "http://127.0.0.1:54321", anon: "anon-local" });
  });

  it("preparado pero sin primera cuenta (activo: false) sigue en modo local", () => {
    expect(modoCentral({ MCLIPS_DATOS: carpetaCon({ ...ACTIVO, activo: false }) })).toBeNull();
  });

  it("en simulación sin MCLIPS_DATOS no lee la carpeta de datos de siempre", () => {
    expect(modoCentral({ MCLIPS_SIMULAR: "1" })).toBeNull();
  });

  it("un archivo roto cuenta como modo local", () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-servidor-"));
    fs.writeFileSync(path.join(d, ARCHIVO_SERVIDOR), "{no es json");
    expect(modoCentral({ MCLIPS_DATOS: d })).toBeNull();
  });
});
