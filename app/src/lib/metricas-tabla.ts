// Tabla de lecturas de Métricas (diseño 2026-12-14-tabla-lecturas): el lector horario guarda ~24 lecturas por reel y
// día, así que la tabla enseña una fila por publicación (su última lectura) y el resto como historial, a trozos.

/** Publicaciones que se ven de entrada (y cuántas más enseña cada «Ver más»). */
export const TOPE_PUBLICACIONES = 10;
/** Lecturas anteriores que enseña el historial de cada vez. */
export const PASO_HISTORIAL = 12;

interface Lectura { id: string; publicacion_id: string; leida_en: string }

export interface GrupoLecturas<L extends Lectura> {
  publicacion_id: string;
  /** La lectura más reciente: la que va en la fila. */
  ultima: L;
  /** Las demás, de la más reciente a la más antigua. */
  anteriores: L[];
}

/** Más reciente primero; a igual hora, por id descendente (el mismo orden que GET /api/metricas). */
function masReciente(a: Lectura, b: Lectura): number {
  if (a.leida_en !== b.leida_en) return a.leida_en < b.leida_en ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

/**
 * Agrupa las lecturas por publicación. Orden de las publicaciones: por su fecha de publicación (`fechas`, la más
 * reciente primero); la que no la tiene (o es null), por la fecha de su última lectura.
 */
export function agruparLecturas<L extends Lectura>(lecturas: readonly L[], fechas?: ReadonlyMap<string, string | null>): GrupoLecturas<L>[] {
  const porPub = new Map<string, L[]>();
  for (const l of lecturas) {
    const lista = porPub.get(l.publicacion_id);
    if (lista) lista.push(l);
    else porPub.set(l.publicacion_id, [l]);
  }
  const grupos: GrupoLecturas<L>[] = [];
  for (const [publicacion_id, lista] of porPub) {
    const [ultima, ...anteriores] = [...lista].sort(masReciente);
    grupos.push({ publicacion_id, ultima, anteriores });
  }
  const clave = (g: GrupoLecturas<L>) => fechas?.get(g.publicacion_id) ?? g.ultima.leida_en;
  return grupos.sort((a, b) => {
    const ca = clave(a);
    const cb = clave(b);
    return ca === cb ? masReciente(a.ultima, b.ultima) : ca < cb ? 1 : -1;
  });
}

/** Los primeros `n` y cuántos quedan sin enseñar (para «Ver más (quedan n)»). */
export function trozo<T>(lista: readonly T[], n: number): { visibles: T[]; quedan: number } {
  const visibles = lista.slice(0, Math.max(0, n));
  return { visibles, quedan: lista.length - visibles.length };
}
