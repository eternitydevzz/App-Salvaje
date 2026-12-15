// N9 (b): contratos/tipos.ts recoge los campos de las reglas 31 y 32. Es una prueba de tipos: el rojo lo da `tsc`.
import { describe, it, expectTypeOf } from "vitest";
import type { Marca, VistaPrevia } from "@/contratos/tipos";

describe("contratos/tipos.ts · reglas 31 y 32", () => {
  it("Marca lleva umbral_pegando (regla 31)", () => {
    expectTypeOf<Marca>().toHaveProperty("umbral_pegando").toEqualTypeOf<number>();
  });
  it("VistaPrevia lleva que_pasara_en (regla 32: publicar y buscar en la competencia)", () => {
    expectTypeOf<VistaPrevia>().toHaveProperty("que_pasara_en").toEqualTypeOf<string>();
  });
});
