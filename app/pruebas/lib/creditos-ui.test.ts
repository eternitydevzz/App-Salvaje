// P8 (regla 30): Ajustes enseña los créditos del mes con GET /api/creditos.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Ajustes · créditos de este mes", () => {
  it("lee /api/creditos y avisa a partir del 80 %", () => {
    const s = fs.readFileSync(path.resolve(__dirname, "../../src/componentes/GAjustes.tsx"), "utf8");
    expect(s).toMatch(/"\/api\/creditos"/);
    expect(s).toMatch(/>= 80/);
    expect(s).toMatch(/est8\.creditos_aviso/);
  });
});
