import { describe, it, expect, beforeEach } from "vitest";
import { dentroDelLimite, reiniciarLimites } from "@/lib/limite";

beforeEach(() => reiniciarLimites());

describe("límite con ventana deslizante", () => {
  it("deja pasar hasta el máximo y luego dice cuánto esperar", () => {
    for (let i = 0; i < 3; i++) expect(dentroDelLimite("k", 3, 60_000, 1000 + i).ok).toBe(true);
    const r = dentroDelLimite("k", 3, 60_000, 2000);
    expect(r.ok).toBe(false);
    expect(r.esperarS).toBe(59);
  });

  it("al pasar la ventana vuelve a dejar pasar", () => {
    for (let i = 0; i < 3; i++) dentroDelLimite("k", 3, 60_000, 0);
    expect(dentroDelLimite("k", 3, 60_000, 60_001).ok).toBe(true);
  });
});
