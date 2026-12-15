// Metas del mes (diseño 2026-12-14-metas): cuánto lleva, qué parte del mes ha pasado, proyección y estado. Puro.
import { describe, it, expect } from "vitest";
import { camposDeMetas, cuerpoMetas, diasDelMes, progresoMetas, METRICAS_META } from "@/lib/metas-calculos";

const SIN = { vistas: null, interacciones: null, engagement: null, publicadas: null };

describe("diasDelMes", () => {
  it("cuenta los días del mes de un día dado, con febrero bisiesto", () => {
    expect(diasDelMes("2026-12-14")).toBe(31);
    expect(diasDelMes("2026-11-03")).toBe(30);
    expect(diasDelMes("2028-02-10")).toBe(29);
    expect(diasDelMes("2027-02-10")).toBe(28);
  });
});

describe("progresoMetas", () => {
  const hoy = "2026-12-10"; // 10 de 31 días
  const actual = { vistas: 40_000, interacciones: 3000, engagement: 0.075, publicadas: 3 };

  it("solo devuelve las métricas con meta, en el orden fijo", () => {
    expect(METRICAS_META).toEqual(["vistas", "interacciones", "engagement", "publicadas"]);
    expect(progresoMetas({ ...SIN, publicadas: 10, vistas: 100_000 }, actual, hoy).map((p) => p.metrica)).toEqual(["vistas", "publicadas"]);
    expect(progresoMetas(SIN, actual, hoy)).toEqual([]);
  });

  it("vistas: fracción, parte del mes, proyección y en ritmo si la proyección llega", () => {
    const [p] = progresoMetas({ ...SIN, vistas: 100_000 }, actual, hoy);
    expect(p.actual).toBe(40_000);
    expect(p.fraccion).toBeCloseTo(0.4);
    expect(p.mes).toBeCloseTo(10 / 31);
    expect(p.proyeccion).toBe(124_000);
    expect(p.estado).toBe("en_ritmo");
  });

  it("por debajo si a este ritmo no llega; cumplida si ya llegó", () => {
    expect(progresoMetas({ ...SIN, vistas: 200_000 }, actual, hoy)[0].estado).toBe("por_debajo");
    expect(progresoMetas({ ...SIN, vistas: 40_000 }, actual, hoy)[0].estado).toBe("cumplida");
  });

  it("engagement es una tasa: sin proyección; cumplida si llega y por debajo si no", () => {
    const [a] = progresoMetas({ ...SIN, engagement: 0.05 }, actual, hoy);
    expect(a).toMatchObject({ metrica: "engagement", proyeccion: null, estado: "cumplida" });
    expect(a.fraccion).toBeCloseTo(1.5);
    expect(progresoMetas({ ...SIN, engagement: 0.1 }, actual, hoy)[0].estado).toBe("por_debajo");
  });

  it("sin dato (null) no es 0: fracción y proyección null y estado sin_dato", () => {
    const [p] = progresoMetas({ ...SIN, vistas: 1000 }, { ...actual, vistas: null }, hoy);
    expect(p).toMatchObject({ actual: null, fraccion: null, proyeccion: null, estado: "sin_dato" });
  });

  it("publicadas con 0 cuenta como dato: el primer día, 0 de 10 va por debajo", () => {
    const [p] = progresoMetas({ ...SIN, publicadas: 10 }, { ...actual, publicadas: 0 }, "2026-12-01");
    expect(p).toMatchObject({ actual: 0, fraccion: 0, proyeccion: 0, estado: "por_debajo" });
    expect(p.mes).toBeCloseTo(1 / 31);
  });

  it("el último día la proyección es lo que lleva", () => {
    expect(progresoMetas({ ...SIN, publicadas: 10 }, actual, "2026-12-31")[0].proyeccion).toBe(3);
  });
});

describe("formulario de metas", () => {
  it("de metas a campos: vacío sin meta y engagement en %", () => {
    expect(camposDeMetas({ vistas: 100000, interacciones: null, engagement: 0.065, publicadas: 12 })).toEqual({ vistas: "100000", interacciones: "", engagement: "6.5", publicadas: "12" });
  });

  it("de campos a cuerpo: vacío = null, separadores de miles fuera y engagement de % a fracción", () => {
    expect(cuerpoMetas({ vistas: "100.000", interacciones: " 2 500 ", engagement: "6,5", publicadas: "" })).toEqual({
      ok: true,
      cuerpo: { vistas: 100000, interacciones: 2500, engagement: 0.065, publicadas: null },
    });
  });

  it("auditoría: un engagement pequeño (0,04 %) no se redondea a 0 y vuelve igual al formulario", () => {
    const c = cuerpoMetas({ vistas: "", interacciones: "", engagement: "0,04", publicadas: "" });
    expect(c).toEqual({ ok: true, cuerpo: { vistas: null, interacciones: null, engagement: 0.0004, publicadas: null } });
    expect(camposDeMetas({ vistas: null, interacciones: null, engagement: 0.0004, publicadas: null }).engagement).toBe("0.04");
    expect(cuerpoMetas({ vistas: "", interacciones: "", engagement: "6,55", publicadas: "" })).toMatchObject({ cuerpo: { engagement: 0.0655 } });
  });

  it("auditoría: lo que tras redondear a 2 decimales queda en 0 es un campo malo", () => {
    expect(cuerpoMetas({ vistas: "", interacciones: "", engagement: "0,001", publicadas: "" })).toEqual({ ok: false, campo: "engagement" });
  });

  it.each([
    [{ vistas: "abc" }, "vistas"],
    [{ vistas: "0" }, "vistas"],
    [{ publicadas: "1,5" }, "publicadas"],
    [{ engagement: "0" }, "engagement"],
    [{ engagement: "120" }, "engagement"],
    [{ engagement: "seis" }, "engagement"],
  ])("un campo malo %j se señala (%s)", (c, campo) => {
    expect(cuerpoMetas({ vistas: "", interacciones: "", engagement: "", publicadas: "", ...c })).toEqual({ ok: false, campo });
  });
});
