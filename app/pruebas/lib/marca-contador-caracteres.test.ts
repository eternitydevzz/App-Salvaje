// Mi marca, contador de caracteres de los textos del perfil: las cifras de 4 dígitos llevan separador de miles en los dos
// idiomas (toLocaleString("es-ES") deja «1200» sin punto); se usa numero() de lib/formato-graficos, como el resto de la app.
import { describe, expect, it } from "vitest";
import { contadorCaracteres } from "@/componentes/GMarca";

describe("contadorCaracteres", () => {
  it("en español, con punto de miles también en 4 cifras", () => {
    expect(contadorCaracteres(1200, "es")).toBe("1.200 de 50.000 caracteres");
    expect(contadorCaracteres(0, "es")).toBe("0 de 50.000 caracteres");
  });

  it("en inglés, con coma de miles", () => {
    expect(contadorCaracteres(1200, "en")).toBe("1,200 of 50,000 characters");
  });
});
