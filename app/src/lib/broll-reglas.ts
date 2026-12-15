// Diseño 2026-12-14 broll: reglas puras del B-roll (sin Node), para la app y el validador del estilo copiado.
// Límites como el motor (motores/reelkit/kit/engine/broll.py): planos de 0,8 a 4 s.

export const FUENTES_BROLL = ["bruto", "stock", "captura"] as const;
export type FuenteBroll = (typeof FUENTES_BROLL)[number];

type Obj = Record<string, unknown>;
const objeto = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const numero = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Gramática de B-roll de un estilo: { cada_s 3–20, fuentes 1–3 de FUENTES_BROLL }. Añade los errores a `e`. */
export function validarBrollEstilo(v: unknown, e: string[]): void {
  if (!objeto(v)) {
    e.push("«broll» tiene que ser { cada_s, fuentes }.");
    return;
  }
  for (const k of Object.keys(v)) if (k !== "cada_s" && k !== "fuentes") e.push(`«broll.${k}» no existe (se admiten: cada_s, fuentes).`);
  if (!numero(v.cada_s) || v.cada_s < 3 || v.cada_s > 20) e.push("«broll.cada_s» tiene que ser un número de 3 a 20 (segundos entre planos de recurso).");
  const f = v.fuentes;
  if (!(Array.isArray(f) && f.length >= 1 && f.length <= FUENTES_BROLL.length && f.every((x) => (FUENTES_BROLL as readonly unknown[]).includes(x)))) {
    e.push(`«broll.fuentes» tiene que ser una lista de: ${FUENTES_BROLL.join(", ")}.`);
  }
}

export interface PlanoBroll extends Obj {
  t: number;
  dur: number;
  fuente: FuenteBroll;
}

/** Se queda con los planos que valen (fuente del estilo, bruto candidato, dentro del clip) y explica los demás. */
/** `capturas` = ids (p1…) de las páginas oficiales del clip que tienen captura (FR-043). */
export function limpiarBrollClip(
  v: unknown,
  c: { fuentes: readonly string[]; brutos: Record<string, number>; capturas?: readonly string[]; duracion: number },
): { lista: PlanoBroll[]; errores: string[] } {
  if (!Array.isArray(v)) return { lista: [], errores: ["«broll» tiene que ser una lista de planos."] };
  const lista: PlanoBroll[] = [];
  const errores: string[] = [];
  v.slice(0, 20).forEach((p, i) => {
    const mal = (m: string) => errores.push(`Plano ${i + 1}: ${m}`);
    if (!objeto(p) || !(FUENTES_BROLL as readonly unknown[]).includes(p.fuente)) return mal(`la fuente tiene que ser una de: ${c.fuentes.join(", ")}.`);
    const fuente = p.fuente as FuenteBroll;
    if (!c.fuentes.includes(fuente)) return mal(`este estilo no usa «${fuente}»; usa: ${c.fuentes.join(", ")}.`);
    if (!numero(p.t) || p.t < 0 || p.t > c.duracion) return mal(`«t» tiene que ser un segundo del clip (0–${c.duracion.toFixed(1)}).`);
    const limpio: PlanoBroll = { t: +p.t.toFixed(2), dur: numero(p.dur) ? Math.min(4, Math.max(0.8, +p.dur.toFixed(2))) : 1.5, fuente };
    if (fuente === "stock") {
      if (typeof p.buscar !== "string" || !p.buscar.trim()) return mal("a un plano de stock le falta «buscar» (palabras en inglés).");
      limpio.buscar = p.buscar.trim().slice(0, 80);
    } else if (fuente === "bruto") {
      const dur = typeof p.bruto_id === "string" ? c.brutos[p.bruto_id] : undefined;
      if (dur === undefined) return mal("«bruto_id» tiene que ser uno de los brutos de la lista.");
      if (!numero(p.desde) || p.desde < 0 || p.desde > Math.max(0, dur - 0.8)) return mal(`«desde» tiene que ser un segundo del bruto (0–${Math.max(0, dur - 0.8).toFixed(1)}).`);
      Object.assign(limpio, { bruto_id: p.bruto_id, desde: +p.desde.toFixed(2) });
    } else {
      const capturas = c.capturas ?? [];
      if (typeof p.captura !== "string" || !capturas.includes(p.captura)) return mal(capturas.length ? `«captura» tiene que ser una de: ${capturas.join(", ")}.` : "este clip no tiene capturas de páginas oficiales.");
      limpio.captura = p.captura;
    }
    lista.push(limpio);
  });
  return { lista, errores };
}
