// Cliente de Pexels: vídeos de stock con licencia libre para el B-roll (diseño 2026-12-14 broll). La API es gratuita con
// una clave (Ajustes → Conexiones) y no gasta créditos. Fuente: pexels.com/api/documentation (14 dic 2026); ver
// grabadas/*.json → _origen. Los archivos se bajan del enlace directo del vídeo (CDN de Pexels), sin la clave.
// Licencia de Pexels: uso libre, también comercial, sin atribución obligatoria; nunca se revende el vídeo tal cual.
import { crearTransporte, errorComun, simulandoPorEntorno, type Fetch, type Grabada } from '../comun/http';
import buscar from './grabadas/buscar.json';

export const BASE_PEXELS = 'https://api.pexels.com';

const GRABADAS: Record<string, Grabada> = { 'GET /videos/search': buscar };

export interface OpcionesPexels {
  fetch?: Fetch;
  simular?: boolean;
  clave?: () => string | undefined;
}

export interface VideoPexels {
  id: number;
  duracion: number;
  /** Enlace directo al archivo elegido (vertical, el más cercano a 1080 de ancho). */
  enlace: string;
  ancho: number;
  alto: number;
  autor: string;
  pagina: string;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const texto = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Un B-roll dura 0,8–4 s: los vídeos de menos de 3 s no dejan margen para elegir el tramo. */
const DURACION_MINIMA = 3;

function elegirArchivo(archivos: unknown): { enlace: string; ancho: number; alto: number } | null {
  if (!Array.isArray(archivos)) return null;
  const verticales = archivos
    .map((a) => a as Record<string, unknown>)
    .filter((a) => texto(a.file_type) === 'video/mp4' && texto(a.link).startsWith('https://') && (num(a.height) ?? 0) > (num(a.width) ?? 0) && (num(a.width) ?? 0) >= 540)
    .sort((a, b) => Math.abs((num(a.width) ?? 0) - 1080) - Math.abs((num(b.width) ?? 0) - 1080));
  const a = verticales[0];
  return a ? { enlace: texto(a.link), ancho: num(a.width) ?? 0, alto: num(a.height) ?? 0 } : null;
}

export function crearClientePexels(o: OpcionesPexels = {}) {
  const peticion = crearTransporte({
    servicio: 'pexels',
    nombre: 'Pexels',
    base: BASE_PEXELS,
    autenticar: (clave) => ({ Authorization: clave }),
    clave: o.clave ?? (() => process.env.PEXELS_API_KEY),
    grabadas: GRABADAS,
    fetch: o.fetch,
    simular: o.simular ?? simulandoPorEntorno(),
    traducirError: (status) => errorComun('Pexels', status),
  });

  /** Vídeos verticales para una búsqueda en inglés; solo los que tienen un archivo vertical útil y duran ≥ 3 s. */
  async function buscarVideos(consulta: string, porPagina = 10): Promise<VideoPexels[]> {
    const r = await peticion({ metodo: 'GET', ruta: '/videos/search', query: { query: consulta.slice(0, 100), orientation: 'portrait', size: 'medium', per_page: porPagina } });
    const videos = ((r.cuerpo ?? {}) as { videos?: unknown }).videos;
    if (!Array.isArray(videos)) return [];
    const out: VideoPexels[] = [];
    for (const v of videos as Record<string, unknown>[]) {
      const id = num(v.id);
      const duracion = num(v.duration);
      const archivo = elegirArchivo(v.video_files);
      if (id === null || duracion === null || duracion < DURACION_MINIMA || !archivo) continue;
      out.push({ id, duracion, ...archivo, autor: texto((v.user as Record<string, unknown> | undefined)?.name), pagina: texto(v.url) });
    }
    return out;
  }

  /** Comprueba la clave sin gastar nada (Pexels no cobra): una búsqueda de un resultado. */
  async function comprobar(): Promise<void> {
    await peticion({ metodo: 'GET', ruta: '/videos/search', query: { query: 'city', per_page: 1 } });
  }

  return { buscarVideos, comprobar };
}
