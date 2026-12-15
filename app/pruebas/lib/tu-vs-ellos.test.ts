// Tú vs Ellos y progreso de Mi marca (diseño 2026-12-14-tu-vs-ellos-y-progreso-marca). Cálculos puros.
import { describe, it, expect } from "vitest";
import { ladoTuyo, ladoSuyo, compararLados, progresoMarca } from "@/lib/tu-vs-ellos";

const AHORA = new Date("2026-12-14T12:00:00Z");
const reel = (vistas: number | null, publicada_en: string, duracion_s: number | null = 30) => ({ vistas, publicada_en, duracion_s });
const video = (cuenta: string, vistas: number | null, duracion_s: number | null = 40) => ({ cuenta_competencia_id: cuenta, vistas, duracion_s });

describe("ladoTuyo", () => {
  it("media de vistas, mejor, duración media y cuántos: solo reels de 90 días con vistas > 0", () => {
    const l = ladoTuyo(
      [reel(1000, "2026-12-01T10:00:00Z", 20), reel(3000, "2026-11-20T10:00:00Z", 40), reel(0, "2026-12-13T10:00:00Z"), reel(null, "2026-12-13T10:00:00Z"), reel(99999, "2026-08-01T10:00:00Z")],
      AHORA,
    );
    expect(l).toEqual({ media: 2000, mejor: 3000, duracion: 30, n: 2 });
  });

  it("sin reels con vistas: todo null y n 0", () => {
    expect(ladoTuyo([reel(0, "2026-12-01T10:00:00Z")], AHORA)).toEqual({ media: null, mejor: null, duracion: null, n: 0 });
  });

  it("duración null si ningún reel la tiene", () => {
    expect(ladoTuyo([reel(500, "2026-12-01T10:00:00Z", null)], AHORA).duracion).toBeNull();
  });
});

describe("ladoSuyo", () => {
  const videos = [video("A", 10_000, 30), video("A", 20_000, 50), video("B", 5000, null), video("B", 0), video("B", null)];
  it("todas las cuentas o una sola; solo vídeos con vistas > 0", () => {
    expect(ladoSuyo(videos)).toEqual({ media: Math.round(35_000 / 3), mejor: 20_000, duracion: 40, n: 3 });
    expect(ladoSuyo(videos, "B")).toEqual({ media: 5000, mejor: 5000, duracion: null, n: 1 });
    expect(ladoSuyo(videos, "Z")).toEqual({ media: null, mejor: null, duracion: null, n: 0 });
  });
});

describe("compararLados", () => {
  it("filas con barras escaladas al mayor y diferencia solo en vistas y mejor", () => {
    const filas = compararLados({ media: 2000, mejor: 3000, duracion: 30, n: 2 }, { media: 4000, mejor: 3000, duracion: 60, n: 8 });
    expect(filas.map((f) => f.clave)).toEqual(["media", "mejor", "duracion", "n"]);
    expect(filas[0]).toMatchObject({ tu: 2000, ellos: 4000, anchoTu: 0.5, anchoEllos: 1, diferencia: -0.5 });
    expect(filas[1]).toMatchObject({ diferencia: 0 });
    expect(filas[2]).toMatchObject({ anchoTu: 0.5, anchoEllos: 1, diferencia: null });
    expect(filas[3]).toMatchObject({ diferencia: null });
  });

  it("null es «sin dato»: sin barra y sin diferencia", () => {
    const [f] = compararLados({ media: null, mejor: null, duracion: null, n: 0 }, { media: 4000, mejor: 5000, duracion: 60, n: 8 });
    expect(f).toMatchObject({ tu: null, anchoTu: null, anchoEllos: 1, diferencia: null });
  });
});

describe("progresoMarca", () => {
  const base = { marca: { tono: null, cliente_ideal: null, oferta: null, competencia: null, logo_ruta: null }, archivos: [], branding: false, pistas: 0 };

  it("todo vacío: 7 partes en falta y 0 %", () => {
    const p = progresoMarca(base);
    expect(p.partes.map((x) => x.clave)).toEqual(["tono", "cliente_ideal", "oferta", "competencia", "logo", "colores", "musica"]);
    expect(p.partes.every((x) => x.estado === "falta")).toBe(true);
    expect(p.fraccion).toBe(0);
  });

  it("texto largo o documento con texto = hecho; texto corto o documento sin texto = a medias", () => {
    const p = progresoMarca({
      ...base,
      marca: { ...base.marca, tono: "x".repeat(80), cliente_ideal: "Emprendedores", oferta: null, competencia: "   " },
      archivos: [{ tipo: "oferta", con_texto: true }, { tipo: "competencia", con_texto: false }],
    });
    const estado = Object.fromEntries(p.partes.map((x) => [x.clave, x.estado]));
    expect(estado).toMatchObject({ tono: "hecho", cliente_ideal: "a_medias", oferta: "hecho", competencia: "a_medias" });
  });

  it("logo, colores y música; la fracción cuenta ½ las partes a medias", () => {
    const p = progresoMarca({ ...base, marca: { ...base.marca, logo_ruta: "marca/logo.png", tono: "corto" }, branding: true, pistas: 2 });
    const estado = Object.fromEntries(p.partes.map((x) => [x.clave, x.estado]));
    expect(estado).toMatchObject({ logo: "hecho", colores: "hecho", musica: "hecho", tono: "a_medias" });
    expect(p.fraccion).toBeCloseTo(3.5 / 7);
  });
});
