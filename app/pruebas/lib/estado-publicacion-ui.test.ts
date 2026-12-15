// R3-11 (hallazgo 1): Publicar enseña «Borrada en Instagram» si Zernio detectó que el Reel ya no está.
import { describe, it, expect } from "vitest";
import { estadoVisible } from "@/lib/publicar-ui";
import { TEXTOS } from "@/i18n/textos";

describe("estado visible de una publicación", () => {
  it("retirada manda sobre publicada, con chip gris", () => {
    expect(estadoVisible({ estado: "publicada", retirada_en: "2026-12-12T20:45:00Z" })).toEqual({ clave: "c.pub_estado_retirada", chip: "gris" });
  });
  it("lo demás como siempre", () => {
    expect(estadoVisible({ estado: "publicada", retirada_en: null })).toEqual({ clave: "c.pub_estado_publicada", chip: "ok" });
    expect(estadoVisible({ estado: "fallida" })).toEqual({ clave: "c.pub_estado_fallida", chip: "mal" });
    expect(estadoVisible({ estado: "pendiente" })).toEqual({ clave: "c.pub_estado_pendiente", chip: "aviso" });
  });
  it("el texto existe en es y en", () => {
    expect(TEXTOS.es["c.pub_estado_retirada"]).toBe("Borrada en Instagram");
    expect(TEXTOS.en["c.pub_estado_retirada"]).toBe("Deleted on Instagram");
  });
});
