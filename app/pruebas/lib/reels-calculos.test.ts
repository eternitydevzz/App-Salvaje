// Pantalla Reels (diseño 2026-12-14-pantalla-reels): cálculos puros. Un null de Zernio nunca cuenta como 0.
import { describe, expect, it } from "vitest";
import { conVsMedia, cuantosTriplican, filtrarOrdenar, franjaDe, mapaCalor, mediaReferencia, resumenReels, topReels, type ReelLista } from "@/lib/reels-calculos";

const AHORA = new Date("2026-12-14T12:00:00Z");
const r = (id: string, o: Partial<ReelLista> = {}): ReelLista => ({
  id,
  version_id: `V${id}`,
  tipo: "trial",
  publicada_en: "2026-12-10T12:00:00Z",
  retirada_en: null,
  gancho: null,
  formato: "vertical_completo",
  estilo: null,
  duracion_s: 30,
  cuenta: "maestria",
  leida_en: "2026-12-14T11:00:00Z",
  vistas: null,
  likes: null,
  comentarios: null,
  compartidos: null,
  guardados: null,
  vistas_hace_24h: null,
  ...o,
});

describe("mediaReferencia", () => {
  it("media de vistas de los publicados en los últimos 90 días con vistas", () => {
    const reels = [r("1", { vistas: 100 }), r("2", { vistas: 300 }), r("3", { vistas: null }), r("4", { vistas: 9999, publicada_en: "2026-08-01T00:00:00Z" })];
    expect(mediaReferencia(reels, AHORA)).toBe(200);
  });

  it("null con menos de 2 reels con vistas en la ventana", () => {
    expect(mediaReferencia([r("1", { vistas: 100 })], AHORA)).toBeNull();
    expect(mediaReferencia([], AHORA)).toBeNull();
  });
});

describe("mediaReferencia (auditoría)", () => {
  it("un reel con 0 vistas no cuenta (como en Tú vs Ellos: uno recién publicado hundiría la media)", () => {
    expect(mediaReferencia([r("1", { vistas: 100 }), r("2", { vistas: 300 }), r("3", { vistas: 0 })], AHORA)).toBe(200);
    expect(mediaReferencia([r("1", { vistas: 100 }), r("2", { vistas: 0 })], AHORA)).toBeNull();
  });
});

describe("conVsMedia", () => {
  it("añade ×N y engagement; sin vistas o sin media, null", () => {
    const reels = [r("1", { vistas: 100, likes: 10 }), r("2", { vistas: 300 }), r("3")];
    const c = conVsMedia(reels, AHORA);
    expect(c.map((x) => x.vsMedia)).toEqual([0.5, 1.5, null]);
    expect(c[0].engagement).toBeCloseTo(0.1);
    expect(c[1].engagement).toBeNull();
    expect(conVsMedia([r("1", { vistas: 100 })], AHORA)[0].vsMedia).toBeNull();
  });
});

describe("resumenReels", () => {
  it("cuenta todos; suma y media de vistas y engagement medio solo con los que tienen dato", () => {
    const c = conVsMedia([r("1", { vistas: 100, likes: 10 }), r("2", { vistas: 300, likes: 60 }), r("3")], AHORA);
    expect(resumenReels(c)).toEqual({ reels: 3, vistas_total: 400, vistas_media: 200, engagement_medio: (0.1 + 0.2) / 2, mejor: "2" });
  });

  it("sin vistas, todo null salvo el número de reels", () => {
    expect(resumenReels(conVsMedia([r("1")], AHORA))).toEqual({ reels: 1, vistas_total: null, vistas_media: null, engagement_medio: null, mejor: null });
  });
});

describe("franjaDe y mapaCalor", () => {
  it("franjas de 6 h: 0–6, 6–12, 12–18, 18–24", () => {
    expect([0, 5, 6, 11, 12, 17, 18, 23].map(franjaDe)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it("media de vistas y cuántos reels por día (lunes = 0) y franja; los sin vistas cuentan reel pero no media", () => {
    // Hora local inyectada para que la prueba no dependa de la zona horaria de la máquina.
    const local = (iso: string) => ({ "2026-12-14T09:00:00Z": { dia: 0, hora: 9 }, "2026-12-15T20:00:00Z": { dia: 1, hora: 20 } })[iso]!;
    const c = conVsMedia(
      [
        r("1", { publicada_en: "2026-12-14T09:00:00Z", vistas: 100 }),
        r("2", { publicada_en: "2026-12-14T09:00:00Z", vistas: 300 }),
        r("3", { publicada_en: "2026-12-15T20:00:00Z" }),
      ],
      AHORA,
    );
    const m = mapaCalor(c, local);
    expect(m).toHaveLength(7);
    expect(m[0]).toHaveLength(4);
    expect(m[0][1]).toEqual({ reels: 2, vistas_media: 200 });
    expect(m[1][3]).toEqual({ reels: 1, vistas_media: null });
    expect(m[2][2]).toEqual({ reels: 0, vistas_media: null });
  });

  it("la hora local por defecto: domingo es el día 6", () => {
    const d = new Date(2026, 11, 13, 15, 0, 0); // 13-dic-2026 es domingo, 15 h locales
    const m = mapaCalor(conVsMedia([r("1", { publicada_en: d.toISOString(), vistas: 10 })], AHORA));
    expect(m[6][2]).toEqual({ reels: 1, vistas_media: 10 });
  });
});

describe("filtrarOrdenar", () => {
  const c = conVsMedia(
    [
      r("1", { tipo: "trial", publicada_en: "2026-12-10T00:00:00Z", vistas: 100, likes: 30 }),
      r("2", { tipo: "normal", publicada_en: "2026-12-12T00:00:00Z", vistas: 300, likes: 3 }),
      r("3", { tipo: "trial", publicada_en: "2026-12-13T00:00:00Z" }),
    ],
    AHORA,
  );

  it("por tipo", () => {
    expect(filtrarOrdenar(c, "trial", "recientes").map((x) => x.id)).toEqual(["3", "1"]);
    expect(filtrarOrdenar(c, "normal", "recientes").map((x) => x.id)).toEqual(["2"]);
  });

  it("cada orden, con los null al final", () => {
    expect(filtrarOrdenar(c, "todos", "recientes").map((x) => x.id)).toEqual(["3", "2", "1"]);
    expect(filtrarOrdenar(c, "todos", "vistas").map((x) => x.id)).toEqual(["2", "1", "3"]);
    expect(filtrarOrdenar(c, "todos", "engagement").map((x) => x.id)).toEqual(["1", "2", "3"]);
    expect(filtrarOrdenar(c, "todos", "vs_media").map((x) => x.id)).toEqual(["2", "1", "3"]);
  });
});

describe("tirón de 24 h en Reels", () => {
  it("conVsMedia añade el tirón y se puede ordenar por él (null al final)", () => {
    const c = conVsMedia(
      [
        r("1", { vistas: 900, vistas_hace_24h: 600 }),
        r("2", { vistas: 5000, vistas_hace_24h: 4900 }),
        r("3", { vistas: 100, vistas_hace_24h: null }),
      ],
      AHORA,
    );
    expect(c.map((x) => x.tiron)).toEqual([300, 100, null]);
    expect(filtrarOrdenar(c, "todos", "tiron").map((x) => x.id)).toEqual(["1", "2", "3"]);
  });
});

describe("capa visual · Top 5 y ×3", () => {
  const reels = conVsMedia([r("1", { vistas: 100 }), r("2", { vistas: 900 }), r("3", { vistas: null }), r("4", { vistas: 100 }), r("5", { vistas: 50 }), r("6", { vistas: 300 }), r("7", { vistas: 0 })], AHORA);

  it("topReels: los de más vistas (sin los null ni los 0), con su fracción del primero para la barra", () => {
    const top = topReels(reels, 3);
    expect(top.map((x) => [x.id, x.fraccion])).toEqual([["2", 1], ["6", 1 / 3], ["1", 1 / 9]]);
    expect(topReels(reels, 10)).toHaveLength(5);
    expect(topReels(conVsMedia([r("1")], AHORA), 5)).toEqual([]);
  });

  it("topReels: a igualdad de vistas, el más reciente primero (orden estable)", () => {
    const empate = conVsMedia([r("a", { vistas: 100, publicada_en: "2026-12-01T00:00:00Z" }), r("b", { vistas: 100, publicada_en: "2026-12-05T00:00:00Z" })], AHORA);
    expect(topReels(empate, 2).map((x) => x.id)).toEqual(["b", "a"]);
  });

  it("cuantosTriplican: reels con ×3 o más de tu media; null si no hay media", () => {
    // media de los > 0: (100+900+100+50+300)/5 = 290 → 900 es ×3,1
    expect(cuantosTriplican(reels)).toBe(1);
    expect(cuantosTriplican(conVsMedia([r("1", { vistas: 100 })], AHORA))).toBeNull();
  });
});
