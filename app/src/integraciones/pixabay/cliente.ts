// Cliente de Pixabay: vídeos de stock para el B-roll (14-dic: Pexels no le dio clave al dueño). Gratis con una clave
// (Ajustes → Conexiones), sin créditos. Licencia de Pixabay: uso libre, también comercial, sin citar al autor; nunca se
// revende el vídeo tal cual. Fuente: pixabay.com/api/docs (14 dic 2026); ver grabadas/*.json → _origen.
// Solo vídeo real (video_type=film): la primera prueba real trajo una ilustración animada (14-dic).
// La clave va en la URL (`key`), como pide Pixabay; el transporte la tapa en los mensajes de error.
import { crearTransporte, errorComun, simulandoPorEntorno, type Fetch, type Grabada } from '../comun/http';
import buscar from './grabadas/buscar.json';
import type { VideoPexels } from '../pexels/cliente';

export const BASE_PIXABAY = 'https://pixabay.com';

const GRABADAS: Record<string, Grabada> = { 'GET /api/videos/': buscar };

export interface OpcionesPixabay {
  fetch?: Fetch;
  simular?: boolean;
  clave?: () => string | undefined;
}

/** Mismo formato que Pexels: el B-roll los trata igual. */
export type VideoStock = VideoPexels;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const texto = (v: unknown): string => (typeof v === 'string' ? v : '');
const DURACION_MINIMA = 3;

/** El archivo más útil: vertical si lo hay (el más cercano a 1080 de ancho); si no, el horizontal más grande. */
function elegirArchivo(videos: unknown): { enlace: string; ancho: number; alto: number } | null {
  if (!videos || typeof videos !== 'object') return null;
  const archivos = Object.values(videos as Record<string, unknown>)
    .map((a) => a as Record<string, unknown>)
    .filter((a) => texto(a.url).startsWith('https://') && (num(a.width) ?? 0) >= 540)
    .map((a) => ({ enlace: texto(a.url), ancho: num(a.width) ?? 0, alto: num(a.height) ?? 0 }));
  const verticales = archivos.filter((a) => a.alto > a.ancho).sort((a, b) => Math.abs(a.ancho - 1080) - Math.abs(b.ancho - 1080));
  if (verticales[0]) return verticales[0];
  return archivos.sort((a, b) => b.alto - a.alto)[0] ?? null;
}

export function crearClientePixabay(o: OpcionesPixabay = {}) {
  const clave = o.clave ?? (() => process.env.PIXABAY_API_KEY);
  const peticion = crearTransporte({
    servicio: 'pixabay',
    nombre: 'Pixabay',
    base: BASE_PIXABAY,
    autenticar: () => ({}),
    clave,
    grabadas: GRABADAS,
    fetch: o.fetch,
    simular: o.simular ?? simulandoPorEntorno(),
    // Con una clave mala Pixabay responde 400 («"key" is invalid»), no 401.
    traducirError: (status) => (status === 400 ? errorComun('Pixabay', 401) : errorComun('Pixabay', status)),
  });

  /** Vídeos para una búsqueda en inglés (primero los verticales); solo los que duran ≥ 3 s y tienen un archivo útil. */
  async function buscarVideos(consulta: string, porPagina = 20): Promise<VideoStock[]> {
    const r = await peticion({ metodo: 'GET', ruta: '/api/videos/', query: { key: clave()?.trim() ?? '', q: consulta.slice(0, 100), video_type: 'film', safesearch: 'true', per_page: porPagina } });
    const hits = ((r.cuerpo ?? {}) as { hits?: unknown }).hits;
    if (!Array.isArray(hits)) return [];
    const out: VideoStock[] = [];
    for (const v of hits as Record<string, unknown>[]) {
      const id = num(v.id);
      const duracion = num(v.duration);
      const archivo = elegirArchivo(v.videos);
      if (id === null || duracion === null || duracion < DURACION_MINIMA || !archivo) continue;
      out.push({ id, duracion, ...archivo, autor: texto(v.user), pagina: texto(v.pageURL) });
    }
    return out.sort((a, b) => Number(b.alto > b.ancho) - Number(a.alto > a.ancho));
  }

  /** Comprueba la clave sin gastar nada (Pixabay no cobra): una búsqueda pequeña. */
  async function comprobar(): Promise<void> {
    await peticion({ metodo: 'GET', ruta: '/api/videos/', query: { key: clave()?.trim() ?? '', q: 'city', per_page: 3 } });
  }

  return { buscarVideos, comprobar };
}
