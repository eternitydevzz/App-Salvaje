// Gráficos de Métricas (diseño 2026-12-14-graficos-metricas): series y comparativa salen de las lecturas guardadas.
// Un null de Zernio nunca se dibuja como 0.
import { describe, expect, it } from "vitest";
import { comparativa, engagement, serieVideo, ultimaPorVideo, videoPorDefecto, type LecturaGrafico } from "@/lib/metricas-graficos";

const l = (id: string, pub: string, leida_en: string, v: Partial<LecturaGrafico> = {}): LecturaGrafico => ({
  id,
  publicacion_id: pub,
  leida_en,
  vistas: null,
  likes: null,
  comentarios: null,
  compartidos: null,
  guardados: null,
  ...v,
});

describe("serieVideo", () => {
  it("las lecturas de ese vídeo, de la más antigua a la más reciente, sin las de otros", () => {
    const lecturas = [
      l("3", "A", "2026-12-14T12:00:00Z", { vistas: 300 }),
      l("1", "A", "2026-12-14T10:00:00Z", { vistas: 100 }),
      l("9", "B", "2026-12-14T11:00:00Z", { vistas: 999 }),
      l("2", "A", "2026-12-14T11:00:00Z", { vistas: 200 }),
    ];
    expect(serieVideo(lecturas, "A", "vistas")).toEqual([
      { t: Date.parse("2026-12-14T10:00:00Z"), valor: 100 },
      { t: Date.parse("2026-12-14T11:00:00Z"), valor: 200 },
      { t: Date.parse("2026-12-14T12:00:00Z"), valor: 300 },
    ]);
  });

  it("omite los puntos sin dato (null) y los de fecha ilegible; nunca los convierte en 0", () => {
    const lecturas = [
      l("1", "A", "2026-12-14T10:00:00Z", { likes: null }),
      l("2", "A", "no-es-fecha", { likes: 5 }),
      l("3", "A", "2026-12-14T12:00:00Z", { likes: 7 }),
    ];
    expect(serieVideo(lecturas, "A", "likes")).toEqual([{ t: Date.parse("2026-12-14T12:00:00Z"), valor: 7 }]);
  });
});

describe("ultimaPorVideo", () => {
  it("una lectura por vídeo: la más reciente", () => {
    const r = ultimaPorVideo([
      l("1", "A", "2026-12-14T10:00:00Z", { vistas: 1 }),
      l("2", "A", "2026-12-14T12:00:00Z", { vistas: 2 }),
      l("3", "B", "2026-12-14T09:00:00Z", { vistas: 3 }),
    ]);
    expect(r.map((x) => x.id).sort()).toEqual(["2", "3"]);
  });
});

describe("engagement", () => {
  it("(likes + comentarios + compartidos + guardados) / vistas, sumando solo lo que tiene dato", () => {
    expect(engagement(l("1", "A", "x", { vistas: 1000, likes: 50, comentarios: 10, compartidos: null, guardados: 40 }))).toBeCloseTo(0.1);
  });

  it("null sin vistas, con 0 vistas o sin ninguna interacción con dato", () => {
    expect(engagement(l("1", "A", "x", { vistas: null, likes: 5 }))).toBeNull();
    expect(engagement(l("1", "A", "x", { vistas: 0, likes: 5 }))).toBeNull();
    expect(engagement(l("1", "A", "x", { vistas: 100 }))).toBeNull();
  });
});

describe("comparativa", () => {
  const lecturas = [
    l("1", "A", "2026-12-14T10:00:00Z", { vistas: 100 }),
    l("2", "A", "2026-12-14T12:00:00Z", { vistas: 600, likes: 60 }),
    l("3", "B", "2026-12-14T12:00:00Z", { vistas: 300 }),
    l("4", "C", "2026-12-14T12:00:00Z", { vistas: 0 }),
    l("5", "D", "2026-12-14T12:00:00Z", { vistas: null, likes: 9 }),
  ];

  it("última lectura de cada vídeo con vistas, de más a menos, con «×N vs tu media» y engagement", () => {
    // media de A(600), B(300), C(0) = 300; D no tiene vistas y queda fuera.
    expect(comparativa(lecturas)).toEqual([
      { publicacion_id: "A", vistas: 600, vsMedia: 2, engagement: 0.1 },
      { publicacion_id: "B", vistas: 300, vsMedia: 1, engagement: null },
      { publicacion_id: "C", vistas: 0, vsMedia: 0, engagement: null },
    ]);
  });

  it("corta en el máximo pedido, pero la media es la de todos", () => {
    const r = comparativa(lecturas, 1);
    expect(r).toHaveLength(1);
    expect(r[0].vsMedia).toBe(2);
  });

  it("con un solo vídeo, o con media 0, no hay «vs media»", () => {
    expect(comparativa([l("1", "A", "2026-12-14T10:00:00Z", { vistas: 50 })])[0].vsMedia).toBeNull();
    expect(comparativa([l("1", "A", "x", { vistas: 0 }), l("2", "B", "x", { vistas: 0 })]).map((x) => x.vsMedia)).toEqual([null, null]);
  });
});

describe("videoPorDefecto", () => {
  it("el de más vistas; si ninguno tiene vistas, el de la lectura más reciente; sin lecturas, null", () => {
    expect(videoPorDefecto([l("1", "A", "2026-12-14T10:00:00Z", { vistas: 5 }), l("2", "B", "2026-12-14T09:00:00Z", { vistas: 50 })])).toBe("B");
    expect(videoPorDefecto([l("1", "A", "2026-12-14T10:00:00Z"), l("2", "B", "2026-12-14T12:00:00Z")])).toBe("B");
    expect(videoPorDefecto([])).toBeNull();
  });
});
