// Cambiar de marca fácil (14-dic, pedido del dueño): de un logo se proponen los colores del branding. Sin dependencias
// nuevas: ffmpeg reduce el logo a 48×48 píxeles RGBA y aquí se cuentan los colores.
// accent = el color vivo (con saturación) más presente, aclarado si es tan oscuro que no se leería sobre el vídeo;
// ink = el color más oscuro con presencia; good y bad, los de siempre. Sin color o ilegible → los de Maestria.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Branding } from "./branding";

const ejecutar = promisify(execFile);

/** Maestria: el azul de su estilo de serie (el del logo, #004CCF, se ve muy oscuro sobre vídeo) y el marino del logo. */
export const BRANDING_MAESTRIA: Branding = { accent: "#1F7AF5", good: "#16A34A", bad: "#E5322D", ink: "#001F56", letra: null };

const hex = (r: number, g: number, b: number) => "#" + [r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("").toUpperCase();

/** Luminancia relativa (WCAG) de #rrggbb, de 0 (negro) a 1 (blanco). */
export function luminancia(c: string): number {
  const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}

function hsl(r: number, g: number, b: number): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h / 6, s, l];
}

function desdeHsl(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return hex(f(0) * 255, f(8) * 255, f(4) * 255);
}

export async function coloresDeLogo(ruta: string): Promise<Branding> {
  let datos: Buffer;
  try {
    const r = await ejecutar("ffmpeg", ["-v", "error", "-i", ruta, "-vf", "scale=48:48:flags=area", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { encoding: "buffer", timeout: 30_000, maxBuffer: 1 << 20 });
    datos = r.stdout as Buffer;
  } catch {
    return BRANDING_MAESTRIA;
  }
  // Se agrupan los colores en cajas de 16 niveles por canal; cada caja guarda la media real de sus píxeles.
  const cajas = new Map<string, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < datos.length; i += 4) {
    if (datos[i + 3] < 200) continue;
    const [r, g, b] = [datos[i], datos[i + 1], datos[i + 2]];
    const k = `${r >> 4},${g >> 4},${b >> 4}`;
    const c = cajas.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    c.n++; c.r += r; c.g += g; c.b += b;
    cajas.set(k, c);
  }
  const lista = [...cajas.values()].map((c) => ({ n: c.n, r: c.r / c.n, g: c.g / c.n, b: c.b / c.n })).sort((a, b) => b.n - a.n);
  const total = lista.reduce((s, c) => s + c.n, 0);
  if (!total) return BRANDING_MAESTRIA;
  const vivos = lista.filter((c) => {
    const [, s, l] = hsl(c.r, c.g, c.b);
    return s >= 0.35 && l >= 0.12 && l <= 0.9 && c.n / total >= 0.02;
  });
  if (!vivos.length) return BRANDING_MAESTRIA;
  const v = vivos[0];
  let accent = hex(v.r, v.g, v.b);
  if (luminancia(accent) < 0.12) {
    const [h, s] = hsl(v.r, v.g, v.b);
    for (let l = hsl(v.r, v.g, v.b)[2]; l <= 0.7 && luminancia(accent) < 0.12; l += 0.02) accent = desdeHsl(h, Math.max(s, 0.6), l);
  }
  const oscuros = lista.filter((c) => c.n / total >= 0.02 && hsl(c.r, c.g, c.b)[2] < 0.25).sort((a, b) => hsl(a.r, a.g, a.b)[2] - hsl(b.r, b.g, b.b)[2]);
  const ink = oscuros[0] ? hex(oscuros[0].r, oscuros[0].g, oscuros[0].b) : "#111111";
  return { accent, good: BRANDING_MAESTRIA.good, bad: BRANDING_MAESTRIA.bad, ink, letra: null };
}
