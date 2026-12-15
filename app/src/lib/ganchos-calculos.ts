// Etiquetas de gancho (diseño 2026-12-14-etiquetas-gancho). Puro: lo usan el servidor (lista cerrada) y la tarjeta de
// Competencia (resumen por tipo). null = sin dato (nunca se pinta como 0).

/** Lista cerrada de tipos de gancho. Se guardan estas claves; el nombre sale de i18n («gch.tipo.<clave>»). */
export const TIPOS_GANCHO = ["pregunta", "dato", "polemica", "historia", "promesa", "error", "lista", "otro"] as const;
export type TipoGancho = (typeof TIPOS_GANCHO)[number];

export function esTipoGancho(v: unknown): v is TipoGancho {
  return typeof v === "string" && (TIPOS_GANCHO as readonly string[]).includes(v);
}

export interface LadoGancho {
  n: number;
  /** Parte (0–1) de los vídeos etiquetados de ese lado que usan este gancho. */
  cuota: number;
  /** Vistas medias de los que tienen vistas > 0 (como Tú vs Ellos); null sin ninguno. */
  media: number | null;
}

export interface FilaGancho {
  tipo: TipoGancho;
  tu: LadoGancho;
  ellos: LadoGancho;
}

type Etiquetado = { gancho_tipo: string | null; vistas: number | null };

function ladoDe(items: Etiquetado[], tipo: TipoGancho, total: number): LadoGancho {
  const delTipo = items.filter((x) => x.gancho_tipo === tipo);
  const vistas = delTipo.map((x) => x.vistas ?? 0).filter((x) => x > 0);
  return {
    n: delTipo.length,
    cuota: total ? delTipo.length / total : 0,
    media: vistas.length ? Math.round(vistas.reduce((a, b) => a + b, 0) / vistas.length) : null,
  };
}

/** Qué ganchos usan ellos y cuáles tú: una fila por tipo usado, primero los que más usan ellos. */
export function resumenGanchos(ellos: Etiquetado[], tuyos: Etiquetado[]): { filas: FilaGancho[]; totalEllos: number; totalTu: number } {
  const e = ellos.filter((x) => esTipoGancho(x.gancho_tipo));
  const t = tuyos.filter((x) => esTipoGancho(x.gancho_tipo));
  const filas = TIPOS_GANCHO.map((tipo) => ({ tipo, ellos: ladoDe(e, tipo, e.length), tu: ladoDe(t, tipo, t.length) }))
    .filter((f) => f.ellos.n + f.tu.n > 0)
    // sort es estable: a igualdad, se queda el orden de la lista.
    .sort((a, b) => b.ellos.n - a.ellos.n || b.tu.n - a.tu.n);
  return { filas, totalEllos: e.length, totalTu: t.length };
}

/** Simulación (MCLIPS_SIMULAR=1): el tipo sale de palabras del texto del prompt de
 *  ganchos.ts (tras «Texto:»); no se llama a Claude. */
export function tipoSimulado(prompt: string): { tipo: TipoGancho } {
  const desde = prompt.indexOf('Texto:\n"""\n');
  const t = (desde < 0 ? prompt : prompt.slice(desde + 11)).toLowerCase();
  if (/\b(\d+|tres|cuatro|cinco|three|four|five) (formas|pasos|trucos|claves|ways|steps|tips)\b/.test(t)) return { tipo: "lista" };
  if (/[¿?]/.test(t)) return { tipo: "pregunta" };
  if (/\berror|\bmistake/.test(t)) return { tipo: "error" };
  if (/\d/.test(t)) return { tipo: "dato" };
  if (/me pasó|mi historia|cuando yo|\bstory\b/.test(t)) return { tipo: "historia" };
  return { tipo: "otro" };
}
