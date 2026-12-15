// R3-11, hallazgo 4: «Marcar como borrada» en Publicaciones recientes. Solo en las publicadas que aún no constan como
// borradas, y con un segundo paso de confirmación (no se puede deshacer desde la app).
import { describe, it, expect } from "vitest";
import { ofreceMarcarBorrada } from "@/lib/publicar-ui";
import { TEXTOS } from "@/i18n/textos";

describe("¿lleva «Marcar como borrada»?", () => {
  it("sí en una publicada que no consta como borrada", () => {
    expect(ofreceMarcarBorrada({ estado: "publicada", retirada_en: null })).toBe(true);
    expect(ofreceMarcarBorrada({ estado: "publicada" })).toBe(true);
  });
  it("no si ya consta como borrada, ni en pendientes o fallidas", () => {
    expect(ofreceMarcarBorrada({ estado: "publicada", retirada_en: "2026-12-12T22:10:00Z" })).toBe(false);
    expect(ofreceMarcarBorrada({ estado: "pendiente", retirada_en: null })).toBe(false);
    expect(ofreceMarcarBorrada({ estado: "fallida", retirada_en: null })).toBe(false);
  });
});

describe("textos del botón y su confirmación", () => {
  it("en español y en inglés", () => {
    expect(TEXTOS.es["c.pub_marcar_borrada"]).toBe("Marcar como borrada");
    expect(TEXTOS.en["c.pub_marcar_borrada"]).toBe("Mark as deleted");
    expect(TEXTOS.es["c.pub_marcar_borrada_pregunta"]).toMatch(/Instagram/);
    expect(TEXTOS.en["c.pub_marcar_borrada_pregunta"]).toMatch(/Instagram/);
    expect(TEXTOS.es["c.pub_marcar_borrada_si"]).toBeTruthy();
    expect(TEXTOS.en["c.pub_marcar_borrada_si"]).toBeTruthy();
    expect(TEXTOS.es["a5.act.publicacion_marcar_borrada"]).toBe("Marcar una publicación como borrada");
    expect(TEXTOS.en["a5.act.publicacion_marcar_borrada"]).toBe("Mark a post as deleted");
  });
});
