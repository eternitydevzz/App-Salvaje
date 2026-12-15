// Recorrido del 12-dic: plurales («1 veces», «1 créditos este mes», «Coste: 1 crédito(s)», «1 reel(s)») y «Publicada» repetido en Publicar.
// traducir() usa la clave «<clave>_uno» cuando n vale 1 y esa clave existe (la convención de n4.subidos_uno).
import { describe, it, expect } from "vitest";
import { TEXTOS, traducir, type ClaveTexto } from "@/i18n/textos";

const c = (k: string) => k as ClaveTexto;

describe("plurales con n = 1", () => {
  it("Errores: 1 vez / 1 time, y 3 veces / 3 times", () => {
    expect(traducir("es", c("logs.veces"), { n: 1 })).toBe("1 vez");
    expect(traducir("es", c("logs.veces"), { n: 3 })).toBe("3 veces");
    expect(traducir("en", c("logs.veces"), { n: 1 })).toBe("1 time");
    expect(traducir("en", c("logs.veces"), { n: 3 })).toBe("3 times");
  });

  it("Ajustes: 1 crédito este mes, sin «(s)» ni «1 créditos»", () => {
    expect(traducir("es", c("est8.creditos_sin_tope"), { n: 1 })).toBe("1 crédito este mes (sin tope)");
    expect(traducir("es", c("est8.creditos_sin_tope"), { n: 12 })).toBe("12 créditos este mes (sin tope)");
    expect(traducir("en", c("est8.creditos_sin_tope"), { n: 1 })).toBe("1 credit this month (no cap)");
  });

  it("Competencia: el coste sin «(s)»", () => {
    expect(traducir("es", c("b.comp.coste"), { n: 1 })).toBe("Coste: 1 crédito");
    expect(traducir("es", c("b.comp.coste"), { n: 2 })).toBe("Coste: 2 créditos");
    expect(traducir("en", c("b.comp.coste"), { n: 1 })).toBe("Cost: 1 credit");
    expect(traducir("en", c("b.comp.coste"), { n: 2 })).toBe("Cost: 2 credits");
  });

  it("Competencia: el resumen no usa «(s)» en ningún idioma", () => {
    for (const idioma of ["es", "en"] as const) {
      for (const [n, cr] of [[1, 1], [2, 3], [0, 1]]) {
        expect(traducir(idioma, c("b.comp.hecho"), { n, usuario: "coach.demo", c: cr })).not.toMatch(/\(s\)/);
      }
    }
  });

  it("ningún texto de la interfaz usa «(s)» para el plural", () => {
    for (const idioma of ["es", "en"] as const) {
      const tabla = TEXTOS[idioma] as Record<string, string>;
      const conS = Object.entries(tabla).filter(([, v]) => /\w\(s\)/.test(v)).map(([k]) => k);
      expect(conS, idioma).toEqual([]);
    }
  });

  it("sin n, o con una clave sin «_uno», no cambia nada", () => {
    expect(traducir("es", c("n1.req_falta"))).toBe("Falta");
    expect(traducir("es", c("n4.subidos"), { n: 1 })).toBe(traducir("es", c("n4.subidos_uno")));
    expect(traducir("es", c("est8.creditos_linea"), { n: 1, tope: 45, p: 2 })).toBe("Créditos de este mes: 1 de 45 (2 %)");
  });
});

describe("Publicar: el resultado no repite «Publicada»", () => {
  it("el texto junto al chip dice algo más que el chip", () => {
    for (const idioma of ["es", "en"] as const) {
      const chip = traducir(idioma, c("c.pub_estado_publicada")).toLowerCase();
      const texto = traducir(idioma, c("c.pub_ok_publicada")).toLowerCase().replace(/[.\s]+$/, "");
      expect(texto, idioma).not.toBe(chip);
    }
  });
});
