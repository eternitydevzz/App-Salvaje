// F5b (A7): ayudas puras de metas, pagos y Ajustes globales (las usan la interfaz y las rutas).
import { describe, expect, it } from "vitest";
import { avisoMeta, dinero, mesValido, mesesRecientes, validarAjustesGlobales, mesAcabado } from "@/lib/pagos-ui";

describe("avisoMeta", () => {
  it("bajo la meta: dice cuánto falta de cada cosa (texto de avisoMeta() de la maqueta: 3 / 5 y 4 / 10)", () => {
    expect(avisoMeta({ clips: 3, trials: 4, meta_clips: 5, meta_trials: 10 })).toEqual({ faltan_clips: 2, faltan_trials: 6, pct_clips: 60, pct_trials: 40 });
  });

  it("sale si falta solo una de las dos", () => {
    expect(avisoMeta({ clips: 5, trials: 9, meta_clips: 5, meta_trials: 10 })).toMatchObject({ faltan_clips: 0, faltan_trials: 1 });
  });

  it("con las dos metas cumplidas (o a 0) no sale", () => {
    expect(avisoMeta({ clips: 6, trials: 10, meta_clips: 5, meta_trials: 10 })).toBeNull();
    expect(avisoMeta({ clips: 0, trials: 0, meta_clips: 0, meta_trials: 0 })).toBeNull();
  });
});

describe("meses", () => {
  it("mesValido acepta AAAA-MM y AAAA-MM-DD y da el primer día", () => {
    expect(mesValido("2026-12")).toBe("2026-12-01");
    expect(mesValido("2026-11-17")).toBe("2026-11-01");
    expect(mesValido("2026-13")).toBeNull();
    expect(mesValido("diciembre")).toBeNull();
    expect(mesValido(null)).toBeNull();
  });

  it("mesesRecientes: el actual primero, hacia atrás, cruzando el año", () => {
    expect(mesesRecientes(new Date("2027-02-10T12:00:00Z"), 4)).toEqual(["2027-02-01", "2027-01-01", "2026-12-01", "2026-11-01"]);
  });

  it("mesAcabado: solo los meses anteriores al actual", () => {
    const hoy = new Date("2026-12-15T12:00:00Z");
    expect(mesAcabado("2026-11-01", hoy)).toBe(true);
    expect(mesAcabado("2026-12-01", hoy)).toBe(false);
  });
});

describe("dinero", () => {
  it("como la maqueta: $ y dos decimales", () => {
    expect(dinero(3.5, "es")).toBe("$3,50");
    expect(dinero(1234.5, "en")).toBe("$1,234.50");
  });
});

describe("validarAjustesGlobales", () => {
  const bueno = { tarifa_por_mil: 1, umbral_pegando: 10000, meta_clips_dia: 5, meta_trials_dia: 10, ubicacion_modo: "por_cuenta", trials_cuentan_pago: true };

  it("acepta los 6 ajustes y admite la tarifa con coma decimal", () => {
    expect(validarAjustesGlobales({ ...bueno, tarifa_por_mil: "1,25" })).toEqual({ ok: true, valores: { ...bueno, tarifa_por_mil: 1.25 } });
  });

  it("rechaza números negativos o no enteros donde toca, y una ubicación desconocida", () => {
    expect(validarAjustesGlobales({ ...bueno, tarifa_por_mil: -1 })).toEqual({ ok: false, campo: "tarifa_por_mil" });
    expect(validarAjustesGlobales({ ...bueno, meta_clips_dia: 2.5 })).toEqual({ ok: false, campo: "meta_clips_dia" });
    expect(validarAjustesGlobales({ ...bueno, umbral_pegando: "mucho" })).toEqual({ ok: false, campo: "umbral_pegando" });
    expect(validarAjustesGlobales({ ...bueno, ubicacion_modo: "otra" })).toEqual({ ok: false, campo: "ubicacion_modo" });
    expect(validarAjustesGlobales({ ...bueno, trials_cuentan_pago: "si" })).toEqual({ ok: false, campo: "trials_cuentan_pago" });
  });
});
