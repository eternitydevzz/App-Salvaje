// Etiquetas de gancho (diseño 2026-12-14-etiquetas-gancho): el resumen por tipo que pinta la tarjeta de Competencia.
import { describe, it, expect } from "vitest";
import { TIPOS_GANCHO, esTipoGancho, resumenGanchos, tipoSimulado } from "@/lib/ganchos-calculos";

const v = (gancho_tipo: string | null, vistas: number | null) => ({ gancho_tipo, vistas });

describe("TIPOS_GANCHO", () => {
  it("es la lista cerrada de 8 del diseño, con «otro» al final", () => {
    expect(TIPOS_GANCHO).toEqual(["pregunta", "dato", "polemica", "historia", "promesa", "error", "lista", "otro"]);
    expect(esTipoGancho("dato")).toBe(true);
    expect(esTipoGancho("Dato")).toBe(false);
    expect(esTipoGancho(null)).toBe(false);
  });
});

describe("resumenGanchos", () => {
  it("sin nada etiquetado, sin filas y totales a 0", () => {
    const r = resumenGanchos([v(null, 100)], []);
    expect(r.filas).toEqual([]);
    expect(r.totalEllos).toBe(0);
    expect(r.totalTu).toBe(0);
  });

  it("cuenta por tipo, la cuota de cada lado y la media solo con vistas > 0", () => {
    const ellos = [v("dato", 1000), v("dato", 3000), v("dato", 0), v("pregunta", 500), v(null, 99999)];
    const tuyos = [v("pregunta", 200), v("pregunta", null), v("historia", 800)];
    const r = resumenGanchos(ellos, tuyos);
    expect(r.totalEllos).toBe(4);
    expect(r.totalTu).toBe(3);
    // Orden: más vídeos de ellos primero; empate por los tuyos y luego por el orden de la lista.
    expect(r.filas.map((f) => f.tipo)).toEqual(["dato", "pregunta", "historia"]);
    const dato = r.filas[0];
    expect(dato.ellos).toEqual({ n: 3, cuota: 0.75, media: 2000 });
    expect(dato.tu).toEqual({ n: 0, cuota: 0, media: null });
    const pregunta = r.filas[1];
    expect(pregunta.ellos).toEqual({ n: 1, cuota: 0.25, media: 500 });
    expect(pregunta.tu).toEqual({ n: 2, cuota: 2 / 3, media: 200 });
    expect(r.filas[2].tu).toEqual({ n: 1, cuota: 1 / 3, media: 800 });
  });

  it("un lado sin etiquetas tiene cuota 0 (no divide entre 0)", () => {
    const r = resumenGanchos([v("lista", 10)], []);
    expect(r.filas[0].tu).toEqual({ n: 0, cuota: 0, media: null });
  });

  it("simulación: el tipo sale del texto tras «Texto:» y siempre es de la lista", () => {
    const p = (texto: string) => `Clasifica… ¿pregunta?\nTexto:\n"""\n${texto}\n"""`;
    expect(tipoSimulado(p("3 formas de vender más"))).toEqual({ tipo: "lista" });
    expect(tipoSimulado(p("¿Sabes por qué no vendes?"))).toEqual({ tipo: "pregunta" });
    expect(tipoSimulado(p("El error que cometes al grabar"))).toEqual({ tipo: "error" });
    expect(tipoSimulado(p("El 90 % graba mal"))).toEqual({ tipo: "dato" });
    expect(tipoSimulado(p("Esto me pasó ayer"))).toEqual({ tipo: "historia" });
    expect(tipoSimulado(p("Hola a todos"))).toEqual({ tipo: "otro" });
  });

  it("una etiqueta fuera de la lista se ignora", () => {
    const r = resumenGanchos([v("raro", 10), v("otro", 5)], []);
    expect(r.filas.map((f) => f.tipo)).toEqual(["otro"]);
    expect(r.totalEllos).toBe(1);
  });
});
