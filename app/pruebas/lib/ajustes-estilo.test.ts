// Panel de ajustes de un estilo copiado (14-dic): lo que el dueño pedía cambiar a mano (tamaño de subtítulos, cuántos
// gráficos, más 3D, cuánto B-roll) con los límites del motor. Se leen del spec y se aplican sin tocar lo demás.
import { describe, it, expect } from "vitest";
import { aplicarAjustes, leerAjustes } from "@/lib/ajustes-estilo";

const SPEC = {
  look: { caption: { size: 84, lines: 2 } },
  graficos: { cada_s: 8, tipos: ["objeto3d", "nota"] },
  broll: { cada_s: 10, fuentes: ["stock", "bruto"] },
  cta: { keyword: "PALABRA" },
};

describe("leerAjustes", () => {
  it("saca lo que se puede ajustar", () => {
    expect(leerAjustes(SPEC)).toEqual({ tam_subtitulos: 84, graficos: true, graficos_cada_s: 8, tipos: ["objeto3d", "nota"], destacar: null, broll: true, broll_cada_s: 10 });
  });
  it("un estilo sin gráficos ni B-roll: apagados con valores por defecto", () => {
    expect(leerAjustes({ look: { caption: {} } })).toMatchObject({ tam_subtitulos: 86, graficos: false, broll: false, graficos_cada_s: 6, broll_cada_s: 5 });
  });
});

describe("aplicarAjustes", () => {
  it("cambia solo lo pedido y no toca el resto del spec", () => {
    const r = aplicarAjustes(SPEC, { tam_subtitulos: 120, graficos_cada_s: 4, destacar: "objeto3d", broll_cada_s: 3.5 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.spec.look).toEqual({ caption: { size: 120, lines: 2 } });
    expect(r.spec.graficos).toEqual({ cada_s: 4, tipos: ["objeto3d", "nota"], destacar: "objeto3d" });
    expect(r.spec.broll).toEqual({ cada_s: 3.5, fuentes: ["stock", "bruto"] });
    expect(r.spec.cta).toEqual({ keyword: "PALABRA" });
    expect(SPEC.look.caption.size).toBe(84); // no cambia el original
  });

  it("apagar y encender gráficos y B-roll; destacar null lo quita", () => {
    const r = aplicarAjustes({ ...SPEC, graficos: { ...SPEC.graficos, destacar: "nota" } }, { graficos: false, broll: false });
    expect(r.ok && r.spec.graficos).toBeUndefined();
    expect(r.ok && r.spec.broll).toBeUndefined();
    const s = aplicarAjustes({ look: {} }, { graficos: true, broll: true });
    expect(s.ok && s.spec.graficos).toEqual({ cada_s: 6, tipos: ["objeto3d", "nota", "versus", "golpe", "icono"] });
    expect(s.ok && s.spec.broll).toEqual({ cada_s: 5, fuentes: ["stock", "bruto", "captura"] });
    const q = aplicarAjustes({ ...SPEC, graficos: { ...SPEC.graficos, destacar: "nota" } }, { destacar: null });
    expect(q.ok && (q.spec.graficos as Record<string, unknown>).destacar).toBeUndefined();
  });

  it("fuera de límites o campos de más: errores con su campo", () => {
    const r = aplicarAjustes(SPEC, { tam_subtitulos: 300, graficos_cada_s: 1, broll_cada_s: 50, destacar: "dato", otro: 1 });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errores.map((e) => e.campo).sort()).toEqual(["broll_cada_s", "destacar", "graficos_cada_s", "otro", "tam_subtitulos"]);
  });
});
