// Hallazgo 2 del recorrido del 12-dic (informe 32 §9): la clave de recuperación solo se enseña una vez y se perdía al
// recargar o cerrar la página. Mientras está en pantalla y no se ha marcado «la he guardado», el navegador avisa antes de salir.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { avisarAntesDeSalir } from "@/lib/conexiones-ui";

describe("avisarAntesDeSalir", () => {
  it("avisa con la clave en pantalla y sin marcar como guardada", () => {
    expect(avisarAntesDeSalir("clave", true, false)).toBe(true);
  });
  it("no avisa si ya está marcada, si no hay clave o en otro paso", () => {
    expect(avisarAntesDeSalir("clave", true, true)).toBe(false);
    expect(avisarAntesDeSalir("clave", false, false)).toBe(false);
    expect(avisarAntesDeSalir("conexiones", true, false)).toBe(false);
  });
});

describe("Onboarding usa beforeunload con esa regla", () => {
  const f = fs.readFileSync(path.resolve(__dirname, "../../src/componentes/Onboarding.tsx"), "utf8");
  it("añade y quita el aviso según avisarAntesDeSalir", () => {
    expect(f).toMatch(/avisarAntesDeSalir\(paso, !!clave, guardada\)[\s\S]{0,400}addEventListener\("beforeunload"/);
    expect(f).toContain('removeEventListener("beforeunload"');
  });
});
