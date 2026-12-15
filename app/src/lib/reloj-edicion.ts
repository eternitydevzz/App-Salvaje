// Plan Versiones v2 F5 (carril D), diseño 2026-12-13 versiones-chat §3 y §6: los dos relojes de una edición.
//
// - Reloj del CLIP: segundos del vídeo del clip recortado (el que recibe reelkit).
// - Reloj del REEL: segundos del vídeo editado que ve la persona.
//
// reelkit (`preparar_video` en motores/reelkit/ejecutar.py) escribe segments.json = { speed, segments: [[a, b], …] }
// con los tramos de voz en el reloj del clip; el reel es la concatenación de esos tramos acelerada por `speed`
// (setpts=PTS/speed, atempo=speed). `Ctx.m` de motores/reelkit/kit/engine/core.py hace la misma cuenta.
// Funciones puras: sin disco ni base de datos.

export interface Segmentos {
  speed: number;
  segments: [number, number][];
}

/** Lado de una unión entre dos tramos: el mismo segundo del reel es el final de un tramo y el inicio del siguiente. */
export type Lado = "inicio" | "fin";

/** Palabra de la transcripción en el reloj del clip. Acepta los formatos de la app ({texto, inicio, fin}), del prompt
 *  ({w, t, fin}) y de transcript.json de reelkit ({text, start, end}). */
export interface PalabraClip {
  texto?: string;
  w?: string;
  text?: string;
  inicio?: number;
  t?: number;
  start?: number;
  fin?: number;
  end?: number;
}

/** Palabra en el reloj del reel (§3, bloque `palabras`). `i` es su posición en la lista ORIGINAL del clip: no cambia
 *  aunque haya cortes, así que sirve para referirse a ella entre ediciones. */
export interface PalabraReel {
  i: number;
  t: number;
  fin: number;
  w: string;
}

const EPS = 1e-9;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Duración del reel en segundos (sin redondear). */
export function duracionReel(seg: Segmentos): number {
  return seg.segments.reduce((s, [a, b]) => s + (b - a), 0) / seg.speed;
}

/**
 * Segundo del clip → segundo del reel, o `null` si ese segundo no sale en el reel (un hueco quitado, antes del primer
 * tramo o después del último). Decisión: null y no «el borde siguiente», para que quien llama no confunda un segundo
 * quitado con uno que se ve. Para la cuenta de reelkit (que pega al borde) está `relojClipAReelPegado`.
 */
export function relojClipAReel(seg: Segmentos, t: number): number | null {
  const p = relojClipAReelPegado(seg, t);
  return p.enHueco ? null : p.t;
}

/** Igual que `Ctx.m` de reelkit: un segundo de un hueco se pega al inicio del tramo siguiente (o al final del reel);
 *  `enHueco` dice si ha pasado. */
export function relojClipAReelPegado(seg: Segmentos, t: number): { t: number; enHueco: boolean } {
  let o = 0;
  for (const [a, b] of seg.segments) {
    if (t < a - EPS) return { t: r3(o), enHueco: true };
    if (t <= b + EPS) return { t: r3(o + (Math.min(Math.max(t, a), b) - a) / seg.speed), enHueco: false };
    o += (b - a) / seg.speed;
  }
  return { t: r3(o), enHueco: true };
}

/**
 * Segundo del reel → segundo del clip, o `null` si cae fuera del reel. En la unión de dos tramos el mismo segundo del
 * reel es el final de uno y el inicio del siguiente: `lado` elige (por defecto «inicio», el tramo siguiente).
 */
export function relojReelAClip(seg: Segmentos, t: number, lado: Lado = "inicio"): number | null {
  const d = duracionReel(seg);
  if (!seg.segments.length || t < -EPS || t > d + EPS) return null;
  let o = 0;
  const n = seg.segments.length;
  for (let k = 0; k < n; k++) {
    const [a, b] = seg.segments[k];
    const fin = o + (b - a) / seg.speed;
    const ultimo = k === n - 1;
    const dentro = lado === "fin" ? t <= fin + EPS : t < fin - EPS || (ultimo && t <= fin + EPS);
    if (dentro) return r3(Math.min(b, a + Math.max(0, t - o) * seg.speed));
    o = fin;
  }
  return r3(seg.segments[n - 1][1]);
}

/**
 * Trozo [desde, hasta] del reel → los trozos [a, b] del clip que lo forman, en orden (uno por tramo que toca; cruzar
 * una unión da dos). Se recorta a los límites del reel; si queda vacío o va al revés → [].
 */
export function tramoReelAClip(seg: Segmentos, desde: number, hasta: number): [number, number][] {
  const r: [number, number][] = [];
  let o = 0;
  for (const [a, b] of seg.segments) {
    const fin = o + (b - a) / seg.speed;
    const x = Math.max(desde, o);
    const y = Math.min(hasta, fin);
    if (y - x > EPS) r.push([r3(a + (x - o) * seg.speed), r3(Math.min(b, a + (y - o) * seg.speed))]);
    o = fin;
  }
  return r;
}

const numero = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Transcripción del clip → palabras en el reloj del reel. Una palabra sale si toca algún tramo (la de duración cero, si
 * cae dentro de uno); las que caen enteras en un hueco se omiten. Los segundos se calculan como reelkit (pegados al
 * borde si la palabra toca el hueco a medias; duración mínima 0,08 s), así coinciden con los subtítulos del vídeo.
 */
export function palabrasEnReloj(seg: Segmentos, palabras: readonly PalabraClip[]): PalabraReel[] {
  const r: PalabraReel[] = [];
  palabras.forEach((p, i) => {
    const w = String(p.texto ?? p.w ?? p.text ?? "").trim();
    const t = p.inicio ?? p.t ?? p.start;
    const fin = p.fin ?? p.end;
    if (!w || !numero(t) || !numero(fin)) return;
    const toca = seg.segments.some(([a, b]) => (fin > t ? Math.min(fin, b) - Math.max(t, a) > EPS : t >= a - EPS && t <= b + EPS));
    if (!toca) return;
    const ta = relojClipAReelPegado(seg, t).t;
    const tb = relojClipAReelPegado(seg, fin).t;
    r.push({ i, t: ta, fin: tb > ta ? tb : r3(ta + 0.08), w });
  });
  return r;
}
