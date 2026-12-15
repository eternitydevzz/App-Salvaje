// Gráficos de la pantalla Métricas (diseño 2026-12-14-graficos-metricas). Cada lectura de Zernio es una fila nueva con
// los acumulados de ese momento, así que la serie de un vídeo son sus lecturas en orden. Un null (Zernio no lo dio)
// nunca se dibuja como 0: ese punto se omite.

export const CLAVES_GRAFICO = ["vistas", "likes", "comentarios", "compartidos", "guardados"] as const;
export type ClaveGrafico = (typeof CLAVES_GRAFICO)[number];

export interface LecturaGrafico {
  id: string;
  publicacion_id: string;
  leida_en: string;
  vistas: number | null;
  likes: number | null;
  comentarios: number | null;
  compartidos: number | null;
  guardados: number | null;
}

export interface PuntoSerie {
  /** Milisegundos desde 1970 (eje X de tiempo). */
  t: number;
  valor: number;
}

export interface FilaComparativa {
  publicacion_id: string;
  vistas: number;
  /** vistas / media de vistas de los vídeos con dato; null con un solo vídeo o media 0. */
  vsMedia: number | null;
  /** Fracción 0–1; null si no se puede calcular. */
  engagement: number | null;
}

/** Más reciente primero (las fechas son ISO, así que se comparan como texto); a igual fecha, el id mayor. */
const masReciente = (a: LecturaGrafico, b: LecturaGrafico) => (a.leida_en === b.leida_en ? b.id.localeCompare(a.id) : b.leida_en.localeCompare(a.leida_en));

export function serieVideo(lecturas: LecturaGrafico[], publicacion_id: string, clave: ClaveGrafico): PuntoSerie[] {
  const puntos: PuntoSerie[] = [];
  for (const x of lecturas) {
    if (x.publicacion_id !== publicacion_id) continue;
    const valor = x[clave];
    const t = Date.parse(x.leida_en);
    if (valor === null || !Number.isFinite(t)) continue;
    puntos.push({ t, valor });
  }
  return puntos.sort((a, b) => a.t - b.t);
}

export function ultimaPorVideo(lecturas: LecturaGrafico[]): LecturaGrafico[] {
  const porVideo = new Map<string, LecturaGrafico>();
  for (const x of [...lecturas].sort(masReciente)) if (!porVideo.has(x.publicacion_id)) porVideo.set(x.publicacion_id, x);
  return [...porVideo.values()];
}

export function engagement(x: LecturaGrafico): number | null {
  if (x.vistas === null || x.vistas <= 0) return null;
  const partes = [x.likes, x.comentarios, x.compartidos, x.guardados].filter((n): n is number => n !== null);
  if (!partes.length) return null;
  return partes.reduce((s, n) => s + n, 0) / x.vistas;
}

export function comparativa(lecturas: LecturaGrafico[], maximo = 10): FilaComparativa[] {
  const conVistas = ultimaPorVideo(lecturas).filter((x): x is LecturaGrafico & { vistas: number } => x.vistas !== null);
  const media = conVistas.length ? conVistas.reduce((s, x) => s + x.vistas, 0) / conVistas.length : 0;
  const hayMedia = conVistas.length >= 2 && media > 0;
  return conVistas
    .sort((a, b) => b.vistas - a.vistas || masReciente(a, b))
    .slice(0, maximo)
    .map((x) => ({ publicacion_id: x.publicacion_id, vistas: x.vistas, vsMedia: hayMedia ? x.vistas / media : null, engagement: engagement(x) }));
}

export function videoPorDefecto(lecturas: LecturaGrafico[]): string | null {
  const primero = comparativa(lecturas, 1)[0];
  if (primero) return primero.publicacion_id;
  return [...lecturas].sort(masReciente)[0]?.publicacion_id ?? null;
}
