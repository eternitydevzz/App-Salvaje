// B1 · configuración del central: sin las dos variables, modo local (v1); con ellas, modo central.
import { describe, it, expect, afterEach } from "vitest";
import { modoCentral } from "@/lib/central/config";
import { crearClienteCentral, fijarFabricaCentral } from "@/lib/central/cliente";
import { ErrorApiLocal } from "@/lib/api";
import type { SupabaseClient } from "@supabase/supabase-js";

const guardadas = { url: process.env.MCLIPS_CENTRAL_URL, anon: process.env.MCLIPS_CENTRAL_ANON };

afterEach(() => {
  if (guardadas.url === undefined) delete process.env.MCLIPS_CENTRAL_URL;
  else process.env.MCLIPS_CENTRAL_URL = guardadas.url;
  if (guardadas.anon === undefined) delete process.env.MCLIPS_CENTRAL_ANON;
  else process.env.MCLIPS_CENTRAL_ANON = guardadas.anon;
  fijarFabricaCentral(null);
});

describe("modoCentral", () => {
  it("sin variables es null (modo local de la v1)", () => {
    delete process.env.MCLIPS_CENTRAL_URL;
    delete process.env.MCLIPS_CENTRAL_ANON;
    expect(modoCentral()).toBeNull();
  });

  it("con una sola de las dos variables sigue en modo local", () => {
    process.env.MCLIPS_CENTRAL_URL = "http://127.0.0.1:54321";
    delete process.env.MCLIPS_CENTRAL_ANON;
    expect(modoCentral()).toBeNull();
    delete process.env.MCLIPS_CENTRAL_URL;
    process.env.MCLIPS_CENTRAL_ANON = "anon";
    expect(modoCentral()).toBeNull();
  });

  it("con las dos devuelve sus valores", () => {
    process.env.MCLIPS_CENTRAL_URL = "http://127.0.0.1:54321";
    process.env.MCLIPS_CENTRAL_ANON = "clave-anon";
    expect(modoCentral()).toEqual({ url: "http://127.0.0.1:54321", anon: "clave-anon" });
  });

  it("con una URL que no es http(s) lanza config_central", () => {
    process.env.MCLIPS_CENTRAL_URL = "ftp://central.ejemplo";
    process.env.MCLIPS_CENTRAL_ANON = "clave-anon";
    let error: unknown = null;
    try {
      modoCentral();
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ErrorApiLocal);
    expect((error as ErrorApiLocal).codigo).toBe("config_central");
  });

  it("con una URL que no se entiende lanza config_central", () => {
    process.env.MCLIPS_CENTRAL_URL = "no es una url";
    process.env.MCLIPS_CENTRAL_ANON = "clave-anon";
    expect(() => modoCentral()).toThrowError(ErrorApiLocal);
  });
});

describe("crearClienteCentral", () => {
  it("usa la fábrica fijada en pruebas y le pasa el token", () => {
    const vistos: (string | null)[] = [];
    const doble = { soyDoble: true } as unknown as SupabaseClient;
    fijarFabricaCentral((t) => {
      vistos.push(t);
      return doble;
    });
    expect(crearClienteCentral("tok-1")).toBe(doble);
    expect(crearClienteCentral(null)).toBe(doble);
    expect(vistos).toEqual(["tok-1", null]);
  });

  it("sin fábrica y sin central configurado lanza config_central", () => {
    delete process.env.MCLIPS_CENTRAL_URL;
    delete process.env.MCLIPS_CENTRAL_ANON;
    expect(() => crearClienteCentral(null)).toThrowError(ErrorApiLocal);
  });

  it("sin fábrica y con central configurado crea un cliente real de supabase-js (sin llamar a la red)", () => {
    process.env.MCLIPS_CENTRAL_URL = "http://127.0.0.1:54321";
    process.env.MCLIPS_CENTRAL_ANON = "clave-anon";
    const c = crearClienteCentral("tok");
    expect(typeof c.from).toBe("function");
    expect(typeof c.rpc).toBe("function");
  });
});
