// Antes (arreglo 7, 11-dic) los carruseles estaban fuera de la v1 y Ajustes y Mi marca no podían prometerlos. El dueño los
// volvió a meter el 14-dic (diseño 2026-12-14 carruseles, C5): ahora sí los nombran, porque Claude también escribe sus textos.
import { describe, it, expect } from "vitest";
import { TEXTOS } from "@/i18n/textos";
import { NAVEGACION } from "@/componentes/navegacion";

const CLAVES = ["g.aju_idioma_ayuda", "g.mar_sub"] as const;

describe("textos de Ajustes y Mi marca con carruseles (vuelven a la v1 el 14-dic)", () => {
  it("en español hablan de carruseles", () => {
    for (const c of CLAVES) expect(TEXTOS.es[c], c).toMatch(/carrusel/i);
  });

  it("en inglés hablan de carousels", () => {
    for (const c of CLAVES) expect(TEXTOS.en[c], c).toMatch(/carousel/i);
  });

  it("y el menú tiene la pantalla Carruseles", () => {
    expect(NAVEGACION.map((n) => n.href)).toContain("/carruseles");
  });
});
