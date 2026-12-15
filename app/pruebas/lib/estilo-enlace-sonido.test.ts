// Diseño 2026-12-14 estilo-replica: Claude solo ve fotogramas. La app le dice en qué cambios de plano hay un golpe de
// agudos en el audio (un whoosh, casi siempre), para que decida audio.sfx y transitions.
import { describe, it, expect } from "vitest";
import { golpesEnCortes, promptEnlace } from "@/lib/estilo-enlace";

const rejilla = (fin: number, picos: Record<string, number> = {}) => {
  const r: [number, number][] = [];
  for (let i = 0; i * 0.05 < fin; i++) {
    const t = Math.round(i * 5) / 100;
    r.push([t, picos[t.toFixed(2)] ?? -40]);
  }
  return r;
};

describe("golpesEnCortes", () => {
  it("marca los cortes con un pico de agudos de 10 dB o más sobre lo normal", () => {
    const rms = rejilla(10, { "1.95": -24, "8.00": -20 });
    expect(golpesEnCortes(rms, [2.1, 5, 9.5])).toEqual([2.1]);
  });

  it("sin audio o con silencio total no marca nada", () => {
    expect(golpesEnCortes([], [1, 2])).toEqual([]);
    expect(golpesEnCortes(rejilla(4).map(([t]) => [t, -Infinity] as [number, number]), [1])).toEqual([]);
  });
});

describe("promptEnlace", () => {
  const datos = { url: "https://www.instagram.com/reel/X/", duracion: 10, cambios: [2.1, 5], silencios: [], palabras: [], fotogramas: [], carpetaFotogramas: "/tmp/f" };

  it("pide replicar con el vocabulario nuevo y cuenta los golpes de sonido", () => {
    const p = promptEnlace({ ...datos, golpes: [2.1] });
    expect(p).toContain("Golpes de sonido agudo en los cambios de plano (posibles whooshes): 2.10");
    for (const x of ["look", "transitions", "hook", "presenter.auto", 'sfx: "propios"']) expect(p).toContain(x);
    expect(p).not.toContain("Sin cuts (sin cuts hay zooms automáticos)."); // ya no manda la letra ni las transiciones a no_copiado
  });

  it("sin golpes lo dice", () => {
    expect(promptEnlace({ ...datos, golpes: [] })).toContain("posibles whooshes): ninguno");
  });
});
