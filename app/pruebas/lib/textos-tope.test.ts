// N12 (FR-012): la confirmación extra salta al ALCANZAR el tope, así que los textos dicen «alcanzar o superar».
import { describe, it, expect } from "vitest";
import { TEXTOS } from "@/i18n/textos";

describe("textos del tope de créditos (FR-012: al alcanzarlo)", () => {
  it("en español dicen «alcanzar o superar»", () => {
    expect(TEXTOS.es["b.comp.confirmar_tope"]).toMatch(/alcanzarías o superarías/i);
    expect(TEXTOS.es["b.comp.confirmar_tope_marca"]).toMatch(/alcanzar o superar el tope/i);
    expect(TEXTOS.es["est8.creditos_aviso"]).toMatch(/lo alcance o lo supere/i);
  });

  it("en inglés dicen «reach or exceed»", () => {
    expect(TEXTOS.en["b.comp.confirmar_tope"]).toMatch(/reach or exceed/i);
    expect(TEXTOS.en["b.comp.confirmar_tope_marca"]).toMatch(/reach or exceed the cap/i);
    expect(TEXTOS.en["est8.creditos_aviso"]).toMatch(/reaches or exceeds/i);
  });
});
