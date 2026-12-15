import { describe, it, expect } from "vitest";
import { TEXTOS, traducir } from "@/i18n/textos";

describe("textos de la interfaz en español e inglés (FR-009)", () => {
  it("los dos idiomas tienen exactamente las mismas claves y ninguna vacía", () => {
    const es = Object.keys(TEXTOS.es).sort();
    const en = Object.keys(TEXTOS.en).sort();
    expect(en).toEqual(es);
    for (const idioma of ["es", "en"] as const) {
      for (const [clave, valor] of Object.entries(TEXTOS[idioma])) expect(valor.trim(), `${idioma}.${clave}`).not.toBe("");
    }
  });

  it("sustituye variables y, si falta la clave, devuelve la propia clave", () => {
    expect(traducir("es", "logs.veces", { n: 3 })).toContain("3");
    expect(traducir("en", "no.existe" as never)).toBe("no.existe");
  });
});
