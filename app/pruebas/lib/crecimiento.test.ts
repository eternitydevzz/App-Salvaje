// Crecimiento diario (diseño 2026-12-14-crecimiento-diario): vistas nuevas por día y tirón de 24 h, desde las lecturas.
import { describe, expect, it } from "vitest";
import { fotoDiaria, serieCuenta, tiron24h, vistasNuevasPorDia } from "@/lib/crecimiento";
import type { LecturaGrafico } from "@/lib/metricas-graficos";

// Día local inyectado: los 10 primeros caracteres de la fecha ISO (así la prueba no depende de la zona horaria).
const dia = (iso: string) => iso.slice(0, 10);
const l = (id: string, pub: string, leida_en: string, vistas: number | null): LecturaGrafico => ({ id, publicacion_id: pub, leida_en, vistas, likes: null, comentarios: null, compartidos: null, guardados: null });

describe("fotoDiaria", () => {
  it("la última lectura con vistas de cada día, en orden; los null no cuentan", () => {
    const r = fotoDiaria(
      [l("1", "A", "2026-12-10T08:00:00Z", 10), l("2", "A", "2026-12-10T20:00:00Z", 50), l("3", "A", "2026-12-11T09:00:00Z", null), l("4", "A", "2026-12-12T09:00:00Z", 90), l("5", "B", "2026-12-12T09:00:00Z", 999)],
      "A",
      dia,
    );
    expect(r).toEqual([{ dia: "2026-12-10", vistas: 50 }, { dia: "2026-12-12", vistas: 90 }]);
  });
});

describe("vistasNuevasPorDia", () => {
  it("diferencia con el día anterior con dato; el primero cuenta entero; una bajada cuenta 0", () => {
    expect(vistasNuevasPorDia([{ dia: "2026-12-10", vistas: 50 }, { dia: "2026-12-12", vistas: 90 }, { dia: "2026-12-13", vistas: 80 }])).toEqual([
      { dia: "2026-12-10", vistas: 50 },
      { dia: "2026-12-12", vistas: 40 },
      { dia: "2026-12-13", vistas: 0 },
    ]);
  });
});

describe("vistasNuevasPorDia · auditoría", () => {
  const fotos = [{ dia: "2026-12-10", vistas: 500_000 }, { dia: "2026-12-11", vistas: 500_100 }];
  it("una bajada pasajera no cuenta doble la subida: 1000 → 10 → 1000 son 1000 vistas, no 1990", () => {
    const r = vistasNuevasPorDia([{ dia: "2026-12-10", vistas: 1000 }, { dia: "2026-12-11", vistas: 10 }, { dia: "2026-12-12", vistas: 1000 }, { dia: "2026-12-13", vistas: 1100 }]);
    expect(r.map((p) => p.vistas)).toEqual([1000, 0, 0, 100]);
  });
  it("un reel antiguo leído por primera vez: esa lectura es la base y no cuenta como ganada", () => {
    expect(vistasNuevasPorDia(fotos, "2026-09-01")).toEqual([{ dia: "2026-12-11", vistas: 100 }]);
  });
  it("si la primera lectura es del día de publicación o el siguiente, cuenta entera", () => {
    expect(vistasNuevasPorDia(fotos, "2026-12-10")[0]).toEqual({ dia: "2026-12-10", vistas: 500_000 });
    expect(vistasNuevasPorDia(fotos, "2026-12-09")[0]).toEqual({ dia: "2026-12-10", vistas: 500_000 });
  });
  it("con la fecha de publicación a null (sin publicar), la primera es solo base", () => {
    expect(vistasNuevasPorDia(fotos, null)).toEqual([{ dia: "2026-12-11", vistas: 100 }]);
  });
});

describe("serieCuenta", () => {
  it("con las fechas de publicación, un reel antiguo no infla el día de su primera lectura", () => {
    const lecturas = [l("1", "VIEJO", "2026-12-10T08:00:00Z", 500_000), l("2", "VIEJO", "2026-12-11T08:00:00Z", 500_100), l("3", "NUEVO", "2026-12-11T09:00:00Z", 30)];
    const fechas = new Map([["VIEJO", "2026-09-01T10:00:00Z"], ["NUEVO", "2026-12-11T07:00:00Z"]]);
    expect(serieCuenta(lecturas, "2026-12-11", 2, dia, "vistas", fechas)).toEqual([{ dia: "2026-12-10", vistas: null }, { dia: "2026-12-11", vistas: 130 }]);
  });

  it("suma de todos los vídeos por día en la ventana; día sin ninguna lectura = null", () => {
    const lecturas = [
      l("1", "A", "2026-12-10T08:00:00Z", 100),
      l("2", "A", "2026-12-11T08:00:00Z", 150),
      l("3", "B", "2026-12-11T09:00:00Z", 30),
      l("4", "A", "2026-12-13T08:00:00Z", 200),
      l("5", "B", "2026-12-13T09:00:00Z", 30),
    ];
    expect(serieCuenta(lecturas, "2026-12-13", 5, dia)).toEqual([
      { dia: "2026-12-09", vistas: null },
      { dia: "2026-12-10", vistas: 100 },
      { dia: "2026-12-11", vistas: 80 },
      { dia: "2026-12-12", vistas: null },
      { dia: "2026-12-13", vistas: 50 },
    ]);
  });

  it("lo anterior a la ventana sirve de base, pero no sale", () => {
    const lecturas = [l("1", "A", "2026-12-01T08:00:00Z", 1000), l("2", "A", "2026-12-13T08:00:00Z", 1200)];
    expect(serieCuenta(lecturas, "2026-12-13", 2, dia)).toEqual([{ dia: "2026-12-12", vistas: null }, { dia: "2026-12-13", vistas: 200 }]);
  });

  it("cruza bien el cambio de mes", () => {
    expect(serieCuenta([], "2026-12-01", 2, dia).map((x) => x.dia)).toEqual(["2026-11-30", "2026-12-01"]);
  });
});

describe("tiron24h", () => {
  const base = { vistas: 900, leida_en: "2026-12-14T12:00:00Z", publicada_en: "2026-12-10T12:00:00Z", vistas_hace_24h: 600 };
  it("vistas de ahora − las de hace al menos 24 h; nunca negativo", () => {
    expect(tiron24h(base)).toBe(300);
    expect(tiron24h({ ...base, vistas_hace_24h: 1000 })).toBe(0);
  });
  it("sin lectura de hace 24 h: todo si se publicó en las últimas 24 h; si no, null", () => {
    expect(tiron24h({ ...base, vistas_hace_24h: null, publicada_en: "2026-12-14T01:00:00Z" })).toBe(900);
    expect(tiron24h({ ...base, vistas_hace_24h: null })).toBeNull();
  });
  it("sin vistas o sin lectura, null", () => {
    expect(tiron24h({ ...base, vistas: null })).toBeNull();
    expect(tiron24h({ ...base, leida_en: null })).toBeNull();
  });
});
