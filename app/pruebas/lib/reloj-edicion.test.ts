// Plan Versiones v2 F5 (carril D), diseño 2026-12-13 versiones-chat §3 y §6: los dos relojes de una edición.
// segments.json de reelkit = { speed, segments: [[a, b], …] } en el reloj del clip; el reel es la concatenación de
// esos tramos acelerada por speed (motores/reelkit/ejecutar.py preparar_video; Ctx.m de kit/engine/core.py).
import { describe, it, expect } from "vitest";
import {
  duracionReel,
  palabrasEnReloj,
  relojClipAReel,
  relojClipAReelPegado,
  relojReelAClip,
  tramoReelAClip,
  type Segmentos,
} from "@/lib/reloj-edicion";

// Velocidad 1: tramos [1,3] y [5,8] → reel de 2 + 3 = 5 s. El tramo [3,5] del clip es un hueco (silencio quitado).
const S1: Segmentos = { speed: 1, segments: [[1, 3], [5, 8]] };
// Velocidad 1,08: dos tramos de 2,16 s del clip → 2 s del reel cada uno.
const S108: Segmentos = { speed: 1.08, segments: [[0.5, 2.66], [3, 5.16]] };

describe("duracionReel", () => {
  it("suma los tramos y divide por la velocidad", () => {
    expect(duracionReel(S1)).toBe(5);
    expect(duracionReel(S108)).toBeCloseTo(4, 6);
    expect(duracionReel({ speed: 1, segments: [] })).toBe(0);
  });
});

describe("relojClipAReel", () => {
  it("dentro de un tramo", () => {
    expect(relojClipAReel(S1, 2)).toBe(1);
    expect(relojClipAReel(S1, 6.5)).toBe(3.5);
  });
  it("en un hueco, antes del primer tramo o después del último → null", () => {
    expect(relojClipAReel(S1, 4)).toBeNull();
    expect(relojClipAReel(S1, 0.5)).toBeNull();
    expect(relojClipAReel(S1, 9)).toBeNull();
  });
  it("bordes exactos de los tramos", () => {
    expect(relojClipAReel(S1, 1)).toBe(0);
    expect(relojClipAReel(S1, 3)).toBe(2);
    expect(relojClipAReel(S1, 5)).toBe(2);
    expect(relojClipAReel(S1, 8)).toBe(5);
  });
  it("con velocidad 1,08", () => {
    expect(relojClipAReel(S108, 1.58)).toBeCloseTo(1, 3);
    expect(relojClipAReel(S108, 4.08)).toBeCloseTo(3, 3);
    expect(relojClipAReel(S108, 2.8)).toBeNull();
  });
});

describe("relojClipAReelPegado (como Ctx.m de reelkit)", () => {
  it("en un hueco se pega al inicio del tramo siguiente y lo dice", () => {
    expect(relojClipAReelPegado(S1, 4)).toEqual({ t: 2, enHueco: true });
    expect(relojClipAReelPegado(S1, 0.2)).toEqual({ t: 0, enHueco: true });
    expect(relojClipAReelPegado(S1, 9)).toEqual({ t: 5, enHueco: true });
    expect(relojClipAReelPegado(S1, 2)).toEqual({ t: 1, enHueco: false });
  });
});

describe("relojReelAClip", () => {
  it("dentro de un tramo", () => {
    expect(relojReelAClip(S1, 1)).toBe(2);
    expect(relojReelAClip(S1, 3.5)).toBe(6.5);
  });
  it("principio y final del reel", () => {
    expect(relojReelAClip(S1, 0)).toBe(1);
    expect(relojReelAClip(S1, 5)).toBe(8);
  });
  it("fuera del reel → null", () => {
    expect(relojReelAClip(S1, -0.1)).toBeNull();
    expect(relojReelAClip(S1, 5.1)).toBeNull();
  });
  it("en la unión de dos tramos: «inicio» da el tramo siguiente y «fin» el anterior", () => {
    expect(relojReelAClip(S1, 2)).toBe(5);
    expect(relojReelAClip(S1, 2, "inicio")).toBe(5);
    expect(relojReelAClip(S1, 2, "fin")).toBe(3);
  });
  it("con velocidad 1,08", () => {
    expect(relojReelAClip(S108, 1)).toBeCloseTo(1.58, 3);
    expect(relojReelAClip(S108, 3)).toBeCloseTo(4.08, 3);
    expect(relojReelAClip(S108, 4)).toBeCloseTo(5.16, 3);
  });
  it("ida y vuelta: clip → reel → clip y reel → clip → reel", () => {
    for (const s of [S1, S108]) {
      for (const [a, b] of s.segments) {
        for (let k = 0; k <= 10; k++) {
          const t = a + ((b - a) * k) / 10;
          const r = relojClipAReel(s, t)!;
          expect(r).not.toBeNull();
          const lado = k === 10 ? "fin" : "inicio";
          expect(relojReelAClip(s, r, lado)).toBeCloseTo(t, 2);
        }
      }
      const d = duracionReel(s);
      for (let k = 0; k <= 20; k++) {
        const r = (d * k) / 20;
        expect(relojClipAReel(s, relojReelAClip(s, r)!)).toBeCloseTo(r, 2);
      }
    }
  });
});

describe("tramoReelAClip", () => {
  it("dentro de un solo tramo", () => {
    expect(tramoReelAClip(S1, 0.5, 1.5)).toEqual([[1.5, 2.5]]);
  });
  it("cruzando la unión de dos tramos da dos trozos del clip", () => {
    expect(tramoReelAClip(S1, 1.5, 3)).toEqual([[2.5, 3], [5, 6]]);
  });
  it("todo el reel da todos los tramos", () => {
    expect(tramoReelAClip(S1, 0, 5)).toEqual([[1, 3], [5, 8]]);
  });
  it("empezando justo en la unión no coge un trozo vacío del tramo anterior", () => {
    expect(tramoReelAClip(S1, 2, 2.5)).toEqual([[5, 5.5]]);
    expect(tramoReelAClip(S1, 1, 2)).toEqual([[2, 3]]);
  });
  it("se recorta a los límites del reel; vacío o al revés → []", () => {
    expect(tramoReelAClip(S1, 4, 9)).toEqual([[7, 8]]);
    expect(tramoReelAClip(S1, 3, 3)).toEqual([]);
    expect(tramoReelAClip(S1, 3, 1)).toEqual([]);
    expect(tramoReelAClip(S1, 6, 7)).toEqual([]);
  });
  it("con velocidad 1,08", () => {
    const r = tramoReelAClip(S108, 1, 3);
    expect(r).toHaveLength(2);
    expect(r[0][0]).toBeCloseTo(1.58, 3);
    expect(r[0][1]).toBeCloseTo(2.66, 3);
    expect(r[1][0]).toBeCloseTo(3, 3);
    expect(r[1][1]).toBeCloseTo(4.08, 3);
  });
});

describe("palabrasEnReloj", () => {
  it("pasa al reloj del reel las palabras de la transcripción de la app (texto, inicio, fin) y omite las del hueco", () => {
    const palabras = [
      { texto: "hola", inicio: 1.1, fin: 1.4 },
      { texto: "eh", inicio: 3.5, fin: 4.5 },
      { texto: "mundo,", inicio: 5, fin: 5.5 },
    ];
    expect(palabrasEnReloj(S1, palabras)).toEqual([
      { i: 0, t: 0.1, fin: 0.4, w: "hola" },
      { i: 2, t: 2, fin: 2.5, w: "mundo," },
    ]);
  });
  it("acepta también { w, t, fin } y { text, start, end } (transcript.json de reelkit)", () => {
    expect(palabrasEnReloj(S1, [{ w: "uno", t: 2, fin: 2.2 }])).toEqual([{ i: 0, t: 1, fin: 1.2, w: "uno" }]);
    expect(palabrasEnReloj(S1, [{ text: "dos", start: 6, end: 6.3 }])).toEqual([{ i: 0, t: 3, fin: 3.3, w: "dos" }]);
  });
  it("una palabra que toca un tramo a medias se pega al borde (como reelkit); la que solo toca el borde se omite", () => {
    expect(palabrasEnReloj(S1, [{ texto: "medio", inicio: 2.9, fin: 3.2 }])).toEqual([{ i: 0, t: 1.9, fin: 2, w: "medio" }]);
    expect(palabrasEnReloj(S1, [{ texto: "borde", inicio: 4.5, fin: 5 }])).toEqual([]);
  });
  it("una palabra de duración cero dentro de un tramo dura 0,08 s (como reelkit)", () => {
    expect(palabrasEnReloj(S1, [{ texto: "ya", inicio: 2, fin: 2 }])).toEqual([{ i: 0, t: 1, fin: 1.08, w: "ya" }]);
  });
  it("las palabras vacías o sin tiempos no salen", () => {
    expect(palabrasEnReloj(S1, [{ texto: "  ", inicio: 2, fin: 2.1 }, { texto: "x" } as never])).toEqual([]);
  });
  it("con velocidad 1,08", () => {
    const [p] = palabrasEnReloj(S108, [{ texto: "rápido", inicio: 3.54, fin: 4.08 }]);
    expect(p.t).toBeCloseTo(2.5, 3);
    expect(p.fin).toBeCloseTo(3, 3);
  });
});
