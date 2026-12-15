// Formatos comunes de las gráficas (auditoría 14-dic).
import { describe, expect, it } from "vitest";
import { compacto, conteoCompacto, diaCorto, numero, porcentaje, recortar } from "@/lib/formato-graficos";

describe("formato-graficos", () => {
  it("número con miles también en 4 cifras; null y NaN son «—»", () => {
    expect(numero(8121, "es")).toBe("8.121");
    expect(numero(117775.4, "es")).toBe("117.775");
    expect(numero(8121, "en")).toBe("8,121");
    expect(numero(null, "es")).toBe("—");
    expect(numero(Number.NaN, "es")).toBe("—");
    expect(numero(0, "es")).toBe("0");
  });
  it("compacto, porcentaje, recortar y día corto", () => {
    expect(compacto(2200, "es")).toBe("2,2 mil");
    expect(porcentaje(0.1012, "es")).toBe("10,1 %");
    expect(porcentaje(0.5, "es", 0)).toBe("50 %");
    expect(porcentaje(18.797, "es")).toBe("1.879,7 %"); // miles también en %, como en los números
    expect(recortar("abcdefgh", 5)).toBe("abcd…");
    expect(diaCorto("2026-12-13", "es")).toBe("13 dic");
  });
  it("conteoCompacto: recuentos sin decimales por debajo de mil, compacto con un decimal desde mil", () => {
    expect(conteoCompacto(399.5, "es")).toBe("400");
    expect(conteoCompacto(761.5, "es")).toBe("762");
    expect(conteoCompacto(761.4, "en")).toBe("761");
    expect(conteoCompacto(0, "es")).toBe("0");
    expect(conteoCompacto(-0.4, "es")).toBe("0"); // nunca «-0»
    expect(conteoCompacto(999.4, "es")).toBe("999");
    // Intl separa la unidad con un espacio duro ( ).
    expect(conteoCompacto(999.5, "es")).toBe("1 mil"); // frontera: ni «1.000» ni «1000 mil»
    expect(conteoCompacto(999.5, "en")).toBe("1k");
    expect(conteoCompacto(14949, "es")).toBe("14,9 mil");
    expect(conteoCompacto(14949, "en")).toBe("14.9k");
    expect(conteoCompacto(999_950, "es")).toBe("1 M");
    expect(conteoCompacto(1_449_999, "es")).toBe("1,4 M");
    expect(conteoCompacto(null, "es")).toBe("—");
    expect(conteoCompacto(Number.NaN, "es")).toBe("—");
  });
  it("compacto (ejes) conserva el decimal: las marcas pequeñas de recharts no se repiten", () => {
    const marcas = [0, 0.5, 1, 1.5, 2].map((n) => compacto(n, "es"));
    expect(marcas).toEqual(["0", "0,5", "1", "1,5", "2"]);
    expect(new Set(marcas).size).toBe(marcas.length);
  });
});
