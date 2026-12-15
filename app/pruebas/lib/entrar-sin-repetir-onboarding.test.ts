// Hallazgo 2 del recorrido del 12-dic (informe 32 §9): al volver a entrar con una cuenta que ya tenía Claude probado, el
// onboarding empezaba otra vez en Conexiones. Ahora va directo a Inicio; sin Claude probado, a Conexiones como antes.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { yaConfigurada } from "@/lib/conexiones-ui";

describe("yaConfigurada", () => {
  it("con Claude probado, sí", () => {
    expect(yaConfigurada([{ servicio: "zernio", estado: "sin_configurar" }, { servicio: "claude", estado: "probada" }])).toBe(true);
  });
  it("con Claude sin probar, con error o sin fila, no", () => {
    expect(yaConfigurada([{ servicio: "claude", estado: "error" }])).toBe(false);
    expect(yaConfigurada([{ servicio: "claude", estado: "configurada" }])).toBe(false);
    expect(yaConfigurada([{ servicio: "zernio", estado: "probada" }])).toBe(false);
    expect(yaConfigurada([])).toBe(false);
  });
});

describe("Onboarding: entrar con una cuenta ya configurada", () => {
  const f = fs.readFileSync(path.resolve(__dirname, "../../src/componentes/Onboarding.tsx"), "utf8");
  it("mira las conexiones y, si ya está configurada, va a Inicio", () => {
    expect(f).toMatch(/yaConfigurada\([\s\S]{0,200}window\.location\.assign\("\/"\)/);
  });
});
