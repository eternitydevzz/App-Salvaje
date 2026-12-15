// H23 (auditoría, Historia 8 · spec.md): en la v1 se actualiza con doble clic en «Actualizar Maestria Clips.command», no
// ejecutando mac/actualizar.sh en Terminal. Lo que enseña Sistema al pulsar «Actualizar» (501) lo dice así, en es y en.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { traducir } from "@/i18n/textos";

describe("instrucción de Actualizar en Sistema (H23)", () => {
  it("es y en mandan al doble clic en «Actualizar Maestria Clips.command», no a mac/actualizar.sh", () => {
    for (const idioma of ["es", "en"] as const) {
      const texto = traducir(idioma, "g.sis_actualizar_instruccion");
      expect(texto, idioma).toContain("Actualizar Maestria Clips.command");
      expect(texto, idioma).not.toMatch(/actualizar\.sh/);
    }
  });

  it("la pantalla no enseña la orden de Terminal", () => {
    const sistema = fs.readFileSync(path.resolve(__dirname, "../../src/componentes/GSistema.tsx"), "utf8");
    expect(sistema).not.toMatch(/zsh mac\/actualizar\.sh/);
    expect(sistema).toContain("Actualizar Maestria Clips.command");
  });
});
