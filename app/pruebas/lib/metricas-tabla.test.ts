// Tabla de lecturas de Métricas (diseño 2026-12-14-tabla-lecturas): una fila por publicación con su última lectura,
// el resto como historial, y cortes para «Ver más».
import { describe, expect, it } from "vitest";
import { agruparLecturas, trozo, TOPE_PUBLICACIONES, PASO_HISTORIAL } from "@/lib/metricas-tabla";

const l = (id: string, publicacion_id: string, leida_en: string) => ({ id, publicacion_id, leida_en, vistas: null });

describe("agruparLecturas", () => {
  it("una entrada por publicación: la última lectura y las anteriores de más reciente a más antigua", () => {
    const g = agruparLecturas([
      l("a1", "A", "2026-12-14T08:00:00Z"),
      l("b1", "B", "2026-12-14T09:00:00Z"),
      l("a3", "A", "2026-12-14T10:00:00Z"),
      l("a2", "A", "2026-12-14T09:00:00Z"),
    ]);
    expect(g.map((x) => x.publicacion_id)).toEqual(["A", "B"]); // sin fechas de publicación: por su última lectura
    expect(g[0].ultima.id).toBe("a3");
    expect(g[0].anteriores.map((x) => x.id)).toEqual(["a2", "a1"]);
    expect(g[1].ultima.id).toBe("b1");
    expect(g[1].anteriores).toEqual([]);
  });

  it("con la misma hora desempata por id (como la API: leida_en DESC, id DESC)", () => {
    const g = agruparLecturas([l("x1", "A", "2026-12-14T08:00:00Z"), l("x2", "A", "2026-12-14T08:00:00Z")]);
    expect(g[0].ultima.id).toBe("x2");
  });

  it("con fechas de publicación, las publicadas más recientes primero; la que no tiene fecha va por su lectura", () => {
    const fechas = new Map([
      ["A", "2026-12-01T10:00:00Z"],
      ["B", "2026-12-10T10:00:00Z"],
    ]);
    const g = agruparLecturas(
      [l("a", "A", "2026-12-14T10:00:00Z"), l("b", "B", "2026-12-14T09:00:00Z"), l("c", "C", "2026-12-05T09:00:00Z")],
      fechas,
    );
    expect(g.map((x) => x.publicacion_id)).toEqual(["B", "C", "A"]);
  });

  it("una fecha de publicación null (como las que da fechasDe) cuenta como si no la tuviera", () => {
    const fechas = new Map<string, string | null>([
      ["A", "2026-12-01T10:00:00Z"],
      ["C", null],
    ]);
    const g = agruparLecturas([l("a", "A", "2026-12-14T10:00:00Z"), l("c", "C", "2026-12-05T09:00:00Z")], fechas);
    expect(g.map((x) => x.publicacion_id)).toEqual(["C", "A"]);
  });

  it("sin lecturas, nada", () => {
    expect(agruparLecturas([])).toEqual([]);
  });
});

describe("trozo", () => {
  it("corta los primeros n y dice cuántos quedan", () => {
    expect(trozo([1, 2, 3, 4, 5], 2)).toEqual({ visibles: [1, 2], quedan: 3 });
    expect(trozo([1, 2], 10)).toEqual({ visibles: [1, 2], quedan: 0 });
    expect(trozo([1, 2], 0)).toEqual({ visibles: [], quedan: 2 });
  });

  it("los topes del diseño: 10 publicaciones y 12 lecturas de historial de cada vez", () => {
    expect(TOPE_PUBLICACIONES).toBe(10);
    expect(PASO_HISTORIAL).toBe(12);
  });
});
