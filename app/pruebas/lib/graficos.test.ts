// Diseño 2026-12-14 graficos-animados: Claude elige los gráficos de cada clip; la app los limpia con los límites del
// motor (motores/reelkit/kit/engine/graficos.py) antes de pasarlos.
import { describe, it, expect } from "vitest";
import { finDelGanchoEnClip, limpiarGraficosClip, promptGraficos, validarGraficosEstilo } from "@/lib/graficos";

describe("validarGraficosEstilo", () => {
  it("cada_s de 4 a 15 y tipos de la lista", () => {
    const e: string[] = [];
    validarGraficosEstilo({ cada_s: 6, tipos: ["icono", "nota"] }, e);
    expect(e).toEqual([]);
    validarGraficosEstilo({ cada_s: 1, tipos: ["cohete"], otra: 1 }, e);
    expect(e.join(" ")).toMatch(/graficos\.cada_s/);
    expect(e.join(" ")).toMatch(/graficos\.tipos/);
    expect(e.join(" ")).toMatch(/graficos\.otra/);
  });
});

describe("limpiarGraficosClip", () => {
  const tipos = ["icono", "nota", "versus"];
  it("se queda con los buenos, quita los que no valen y dice por qué", () => {
    const r = limpiarGraficosClip(
      [
        { tipo: "icono", t: 2, dur: 2, emoji: "🔥", texto: "Clave" },
        { tipo: "nota", t: 6, dur: 3, titulo: "Ojo", texto: "Aprende técnicas", resalta: "técnicas" },
        { tipo: "golpe", t: 9, dur: 1.5, palabra: "YA" }, // tipo que el estilo no usa
        { tipo: "versus", t: 12, dur: 2, malo: "", bueno: "Técnica" }, // falta malo
        { tipo: "icono", t: 99, dur: 2, emoji: "🔥" }, // fuera del clip
      ],
      tipos,
      30,
    );
    expect(r.lista.map((g) => g.tipo)).toEqual(["icono", "nota"]);
    expect(r.errores).toHaveLength(3);
  });

  it("no es una lista: error y lista vacía", () => {
    expect(limpiarGraficosClip({ x: 1 }, tipos, 30)).toEqual({ lista: [], errores: [expect.stringMatching(/lista/)] });
  });
});

describe("promptGraficos", () => {
  it("lleva la transcripción con tiempos, los tipos del estilo y el ritmo", () => {
    const p = promptGraficos({ cada_s: 6, tipos: ["icono", "nota"] }, [{ texto: "Hola", inicio: 0.5, fin: 0.9 }, { texto: "mundo", inicio: 1, fin: 1.4 }], 20);
    expect(p).toContain("[0.50] Hola");
    expect(p).toContain("icono");
    expect(p).toContain("nota");
    expect(p).not.toContain("golpe:");
    expect(p).toMatch(/como mucho uno cada 6 s/i);
  });
});

describe("finDelGanchoEnClip", () => {
  it("cuenta solo la voz (el motor quita los silencios y acelera x1,08): el gancho acaba más tarde en el clip", () => {
    // 4 palabras de 0,5 s, con un silencio de 2 s en medio: 2 s de gancho en el reel ≈ 2,16 s de voz.
    const p = [{ texto: "a", inicio: 0, fin: 0.5 }, { texto: "b", inicio: 0.5, fin: 1 }, { texto: "c", inicio: 3, fin: 3.5 }, { texto: "d", inicio: 3.5, fin: 4 }, { texto: "e", inicio: 4, fin: 4.5 }];
    const fin = finDelGanchoEnClip(p, 2);
    expect(fin).toBeGreaterThan(3.5);
    expect(fin).toBeLessThanOrEqual(4.5);
  });
  it("sin gancho, 0", () => expect(finDelGanchoEnClip([], 2)).toBe(0));
});

it("el prompt dice desde qué segundo puede haber gráficos", () => {
  const p = promptGraficos({ cada_s: 6, tipos: ["icono"] }, [{ texto: "Hola", inicio: 0.5, fin: 0.9 }], 20, 5.4);
  expect(p).toContain("ninguno antes del segundo 5.4");
});

describe("objeto3d (Blender)", () => {
  it("solo con un objeto de la lista", () => {
    const r = limpiarGraficosClip([{ tipo: "objeto3d", t: 3, dur: 2, objeto: "trofeo", texto: "Ganas" }, { tipo: "objeto3d", t: 8, dur: 2, objeto: "nave" }], ["objeto3d"], 20);
    expect(r.lista).toEqual([{ tipo: "objeto3d", t: 3, dur: 2, objeto: "trofeo", texto: "Ganas" }]);
    expect(r.errores.join(" ")).toMatch(/objeto/);
  });
  it("el prompt lista los objetos", () => {
    expect(promptGraficos({ cada_s: 6, tipos: ["objeto3d"] }, [{ texto: "Hola", inicio: 0.5, fin: 0.9 }], 20, 2)).toMatch(/carpeta.*monedas.*trofeo/);
  });
});

it("el prompt pide cuántos gráficos poner según la duración y usar todos los tipos", () => {
  const p = promptGraficos({ cada_s: 4, tipos: ["icono", "nota"] }, [{ texto: "Hola", inicio: 0.5, fin: 0.9 }], 30, 3);
  expect(p).toContain("Pon unos 5 gráficos");
  expect(p).toMatch(/cada tipo de la lista al menos una vez/);
});

it("objeto3d: los 10 objetos nuevos de Blender (14-dic) valen y el prompt dice con qué ideas encajan", () => {
  const nuevos = ["corazon", "rayo", "reloj", "maletin", "estrella", "flecha", "candado", "megafono", "diana", "casa"];
  const r = limpiarGraficosClip(nuevos.map((objeto, i) => ({ tipo: "objeto3d", t: 2 + i * 2, dur: 1.5, objeto })), ["objeto3d"], 30);
  expect(r.lista.map((g) => g.objeto)).toEqual(nuevos);
  expect(promptGraficos({ cada_s: 4, tipos: ["objeto3d"] }, [{ texto: "Hola", inicio: 0.5, fin: 0.9 }], 30, 2)).toMatch(/tiempo → reloj/);
});

describe("destacar un tipo (14-dic: el dueño pidió más objetos 3D)", () => {
  it("el estilo puede destacar uno de sus tipos; si no es de la lista, no vale", () => {
    const e: string[] = [];
    validarGraficosEstilo({ cada_s: 4, tipos: ["objeto3d", "nota"], destacar: "objeto3d" }, e);
    expect(e).toEqual([]);
    validarGraficosEstilo({ cada_s: 4, tipos: ["nota"], destacar: "objeto3d" }, e);
    expect(e.join(" ")).toMatch(/graficos\.destacar/);
  });
  it("el prompt pide que al menos la mitad sean de ese tipo", () => {
    const p = promptGraficos({ cada_s: 4, tipos: ["objeto3d", "nota"], destacar: "objeto3d" }, [{ texto: "Hola", inicio: 0.5, fin: 0.9 }], 30, 2);
    expect(p).toMatch(/al menos la mitad.*objeto3d/);
  });
});
