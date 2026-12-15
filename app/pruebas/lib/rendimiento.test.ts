// Inicio · Rendimiento (diseño 2026-12-14-inicio-rendimiento): periodo, anterior, cambio y lo mejor del periodo.
import { describe, expect, it } from "vitest";
import { cambio, resumenPeriodo, type PubPeriodo } from "@/lib/rendimiento";
import { serieCuenta } from "@/lib/crecimiento";
import type { LecturaGrafico } from "@/lib/metricas-graficos";

const dia = (iso: string) => iso.slice(0, 10);
const l = (id: string, pub: string, leida_en: string, v: Partial<LecturaGrafico> = {}): LecturaGrafico => ({
  id, publicacion_id: pub, leida_en, vistas: null, likes: null, comentarios: null, compartidos: null, guardados: null, ...v,
});
const pub = (id: string, publicada_en: string | null, o: Partial<PubPeriodo> = {}): PubPeriodo => ({ id, estado: "publicada", version_id: `V${id}`, publicada_en, ...o });

describe("serieCuenta con otra métrica", () => {
  it("los likes ganados por día, igual que las vistas", () => {
    const lecturas = [l("1", "A", "2026-12-12T10:00:00Z", { likes: 10 }), l("2", "A", "2026-12-13T10:00:00Z", { likes: 25 })];
    expect(serieCuenta(lecturas, "2026-12-13", 2, dia, "likes")).toEqual([{ dia: "2026-12-12", vistas: 10 }, { dia: "2026-12-13", vistas: 15 }]);
  });
});

describe("cambio", () => {
  it("(actual − anterior) / anterior; null sin anterior o con anterior 0", () => {
    expect(cambio(150, 100)).toBeCloseTo(0.5);
    expect(cambio(50, 100)).toBeCloseTo(-0.5);
    expect(cambio(50, null)).toBeNull();
    expect(cambio(50, 0)).toBeNull();
    expect(cambio(null, 100)).toBeNull();
  });
});

describe("resumenPeriodo", () => {
  // Periodo de 2 días acabando el 14: actual = 13 y 14; anterior = 11 y 12.
  const lecturas = [
    l("1", "A", "2026-12-11T10:00:00Z", { vistas: 100, likes: 10 }),
    l("2", "A", "2026-12-12T10:00:00Z", { vistas: 200, likes: 20 }),
    l("3", "A", "2026-12-13T10:00:00Z", { vistas: 500, likes: 50, comentarios: 5 }),
    l("4", "B", "2026-12-14T09:00:00Z", { vistas: 300, likes: 30, guardados: 10 }),
    l("5", "A", "2026-12-14T10:00:00Z", { vistas: 600, likes: 60, comentarios: 5 }),
  ];
  const pubs = [pub("A", "2026-12-11T08:00:00Z"), pub("B", "2026-12-14T08:00:00Z"), pub("C", "2026-12-13T08:00:00Z", { version_id: null }), pub("D", "2026-12-13T08:00:00Z", { estado: "fallida" }), pub("E", "2026-12-12T08:00:00Z")];
  const r = resumenPeriodo({ lecturas, publicaciones: pubs, hoy: "2026-12-14", dias: 2, diaDe: dia });

  it("vistas, interacciones, engagement y publicadas del periodo y del anterior", () => {
    // actual: A gana 300 + 100, B gana 300 → 700 vistas; interacciones: A likes 30 + 10; los 5 comentarios de A aparecen
    // por primera vez el 13, dos días después de publicarse: son la base, no se cuentan (auditoría 14-dic); B (30+10) → 80
    expect(r.actual).toEqual({ vistas: 700, interacciones: 80, engagement: 80 / 700, publicadas: 1 });
    // anterior: A gana 100 (día 11, el primero entero) + 100 → 200; likes 10 + 10 → 20; publicadas: A y E
    expect(r.anterior).toEqual({ vistas: 200, interacciones: 20, engagement: 0.1, publicadas: 2 });
  });

  it("cambio de cada KPI frente al anterior", () => {
    expect(r.cambio.vistas).toBeCloseTo(2.5);
    expect(r.cambio.publicadas).toBeCloseTo(-0.5);
    expect(r.cambio.engagement).toBeCloseTo(80 / 700 / 0.1 - 1);
  });

  it("serie de vistas nuevas por día solo del periodo actual", () => {
    expect(r.serie).toEqual([{ dia: "2026-12-13", vistas: 300 }, { dia: "2026-12-14", vistas: 400 }]);
  });

  it("capa visual: tendencias por día del periodo para las mini gráficas de los KPI (engagement = inter / vistas del día)", () => {
    expect(r.tendencias).toEqual({ vistas: [300, 400], interacciones: [30, 50], engagement: [0.1, 0.125] });
  });

  it("capa visual: un día sin lecturas es null en las tendencias (nunca 0)", () => {
    const t = resumenPeriodo({ lecturas, publicaciones: pubs, hoy: "2026-12-15", dias: 2, diaDe: dia }).tendencias;
    expect(t).toEqual({ vistas: [400, null], interacciones: [50, null], engagement: [0.125, null] });
  });

  it("lo mejor del periodo: los vídeos con más vistas ganadas en esos días, como mucho 3, sin los que no ganaron", () => {
    expect(r.mejores).toEqual([{ publicacion_id: "A", vistas: 400 }, { publicacion_id: "B", vistas: 300 }]);
  });

  it("sin lecturas en el periodo: null (no 0) en vistas, interacciones y engagement", () => {
    const vacio = resumenPeriodo({ lecturas: [], publicaciones: [], hoy: "2026-12-14", dias: 7, diaDe: dia });
    expect(vacio.actual).toEqual({ vistas: null, interacciones: null, engagement: null, publicadas: 0 });
    expect(vacio.cambio.vistas).toBeNull();
    expect(vacio.mejores).toEqual([]);
  });
});

describe("resumenPeriodo · auditoría", () => {
  const dia = (iso: string) => iso.slice(0, 10);
  const lec = (id: string, pub: string, leida_en: string, vistas: number) => ({ id, publicacion_id: pub, leida_en, vistas, likes: null, comentarios: null, compartidos: null, guardados: null });
  // Un reel antiguo (publicado en septiembre) que se lee por primera vez el 10 con 500.000 y gana 100 el 11.
  const lecturas = [lec("1", "V", "2026-12-10T10:00:00Z", 500_000), lec("2", "V", "2026-12-11T10:00:00Z", 500_100)];
  const publicaciones = [{ id: "V", estado: "publicada", version_id: "VV", publicada_en: "2026-09-01T10:00:00Z" }];

  it("un reel antiguo leído por primera vez no cuenta sus vistas de siempre como ganadas", () => {
    const r = resumenPeriodo({ lecturas, publicaciones, hoy: "2026-12-14", dias: 7, diaDe: dia });
    expect(r.actual.vistas).toBe(100);
    expect(r.mejores).toEqual([{ publicacion_id: "V", vistas: 100 }]);
  });

  it("sin publicaciones leídas (null), «publicadas» es null y no 0", () => {
    const r = resumenPeriodo({ lecturas, publicaciones: null, hoy: "2026-12-14", dias: 7, diaDe: dia });
    expect(r.actual.publicadas).toBeNull();
    expect(r.anterior.publicadas).toBeNull();
  });
});
