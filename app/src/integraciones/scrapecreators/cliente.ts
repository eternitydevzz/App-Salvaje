// Cliente de ScrapeCreators: reels de un usuario de Instagram, post con video_url y transcripción v2.
// Fuente: OpenAPI por endpoint de docs.scrapecreators.com (8 dic 2026); ver grabadas/*.json → _origen.
// Solo Instagram en la v1: YouTube y otros sitios se bajan con yt-dlp (research.md §2).
import { crearTransporte, ErrorIntegracion, errorComun, simulandoPorEntorno, type Fetch, type Grabada } from '../comun/http';
import reels from './grabadas/reels.json';
import post from './grabadas/post.json';
import transcripcion from './grabadas/transcripcion.json';

export const BASE_SCRAPECREATORS = 'https://api.scrapecreators.com';

/** La transcripción por defecto solo cubre vídeos de hasta 120 s (1 crédito). */
export const MAX_SEGUNDOS_TRANSCRIPCION = 120;

const GRABADAS: Record<string, Grabada> = {
  'GET /v1/instagram/user/reels': reels,
  'GET /v1/instagram/post': post,
  'GET /v2/instagram/media/transcript': transcripcion,
};

export interface Gasto {
  servicio: 'scrapecreators';
  /** Créditos que se espera gastar (según la documentación: 1 por petición en estos endpoints). */
  creditos: number;
  referencia: string;
  simulado: boolean;
}

export interface OpcionesScrapeCreators {
  fetch?: Fetch;
  simular?: boolean;
  clave?: () => string | undefined;
  /**
   * Se llama ANTES de cada petición que gasta (contracts/integraciones.md: credito_gasto se apunta antes).
   * Si lanza (p. ej. tope del mes alcanzado), no se hace la petición.
   */
  antesDeGastar?: (g: Gasto) => void | Promise<void>;
}

export interface ReelCompetencia {
  id: string;
  codigo: string | null;
  url: string | null;
  vistas: number | null;
  likes: number | null;
  comentarios: number | null;
  texto: string | null;
  publicado_en: string | null;
  duracion_s: number | null;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const txt = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

const CAMPOS_CLAVE = ['code', 'url', 'play_count', 'ig_play_count', 'video_duration', 'taken_at'];

/** El reel de un elemento de items[]: dentro de `media` si viene así (respuesta real), o el propio elemento. */
function reelDe(item: Record<string, unknown>): Record<string, unknown> {
  const m = item.media;
  return m && typeof m === 'object' && !Array.isArray(m) ? (m as Record<string, unknown>) : item;
}

/** Forma de la respuesta de reels, solo con nombres de campos (para diagnosticar sin guardar datos). */
function estructura(cuerpo: unknown): string {
  const claves = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).join(', ') : typeof v);
  const c = (cuerpo ?? {}) as Record<string, unknown>;
  const partes = [`campos: ${claves(c)}`];
  const items = c.items;
  partes.push(`items: ${Array.isArray(items) ? items.length : typeof items}`);
  const primero = Array.isArray(items) ? items[0] : undefined;
  if (primero && typeof primero === 'object') {
    // Primero, si están los campos que se leen (la lista completa puede cortarse).
    const reel = reelDe(primero as Record<string, unknown>);
    partes.unshift(`clave: ${CAMPOS_CLAVE.map((k) => `${k}=${k in reel ? 'sí' : 'no'}`).join(', ')}`);
    partes.push(`items[0]: ${claves(primero)}`);
    for (const [k, v] of Object.entries(primero as Record<string, unknown>)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) partes.push(`items[0].${k}: ${claves(v)}`);
    }
  }
  return partes.join(' · ').slice(0, 1800);
}

function traducirError(status: number) {
  // NO VERIFICADO: que ScrapeCreators use 402 al quedarse sin créditos.
  if (status === 402) return { codigo: 'sin_creditos', mensaje: 'ScrapeCreators no tiene créditos. Recarga la cuenta o espera al mes siguiente.' };
  return errorComun('ScrapeCreators', status);
}

function esInstagram(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h === 'instagram.com' || h.endsWith('.instagram.com');
  } catch {
    return false;
  }
}

export function crearClienteScrapeCreators(o: OpcionesScrapeCreators = {}) {
  const simular = o.simular ?? simulandoPorEntorno();
  const peticion = crearTransporte({
    servicio: 'scrapecreators',
    nombre: 'ScrapeCreators',
    base: BASE_SCRAPECREATORS,
    autenticar: (clave) => ({ 'x-api-key': clave }),
    clave: o.clave ?? (() => process.env.SCRAPECREATORS_API_KEY),
    grabadas: GRABADAS,
    fetch: o.fetch,
    simular,
    traducirError,
  });

  async function gastar(ruta: string, query: Record<string, string | undefined>, referencia: string) {
    await o.antesDeGastar?.({ servicio: 'scrapecreators', creditos: 1, referencia, simulado: simular });
    return peticion({ metodo: 'GET', ruta, query });
  }

  function exigirInstagram(url: string) {
    if (!esInstagram(url)) {
      throw new ErrorIntegracion('scrapecreators', 'url_no_instagram', 'ScrapeCreators solo se usa con enlaces de Instagram. Para YouTube y otros sitios se usa la descarga local.');
    }
  }

  async function reelsDeUsuario(a: { usuario?: string; idUsuario?: string; siguiente?: string }) {
    const usuario = a.usuario?.trim().replace(/^@/, '');
    if (!usuario && !a.idUsuario) throw new ErrorIntegracion('scrapecreators', 'falta_usuario', 'Falta el usuario de Instagram.');
    const r = await gastar(
      '/v1/instagram/user/reels',
      { handle: a.idUsuario ? undefined : usuario, user_id: a.idUsuario, max_id: a.siguiente },
      `instagram/user/reels ${a.idUsuario ?? usuario}`,
    );
    const c = (r.cuerpo ?? {}) as { items?: Record<string, unknown>[]; max_id?: string; paging_info?: { max_id?: unknown }; credits_charged?: number };
    const lista: ReelCompetencia[] = (c.items ?? []).map((item) => {
      // La respuesta real (R3-11) trae cada reel dentro de items[].media; el ejemplo de la documentación, directo.
      const i = reelDe(item);
      const ts = num(i.taken_at);
      return {
        id: String(i.id ?? ''),
        codigo: txt(i.code),
        url: txt(i.url) ?? (txt(i.code) ? `https://www.instagram.com/reel/${i.code}/` : null),
        vistas: num(i.play_count) ?? num(i.ig_play_count),
        likes: num(i.like_count),
        comentarios: num(i.comment_count),
        texto: txt((i.caption as { text?: unknown } | null)?.text),
        publicado_en: txt(i.created_at) ?? (ts !== null ? new Date(ts * 1000).toISOString() : null),
        duracion_s: num(i.video_duration),
      };
    });
    // Sin ningún reel legible (forma distinta o lista vacía) se avisa en vez de seguir en silencio: el detalle
    // (para Logs) lleva solo los NOMBRES de los campos de la respuesta, nunca sus valores.
    if (!lista.some((x) => x.url)) {
      throw new ErrorIntegracion(
        'scrapecreators',
        'respuesta_inesperada',
        `ScrapeCreators no devolvió ningún reel que se pueda leer de @${usuario ?? a.idUsuario}. Revisa que la cuenta exista y sea pública; el detalle queda en Logs.`,
        null,
        estructura(r.cuerpo),
      );
    }
    return { reels: lista, siguiente: txt(c.paging_info?.max_id) ?? txt(c.max_id), creditos: num(c.credits_charged) };
  }

  async function post(a: { url: string }) {
    exigirInstagram(a.url);
    // Nunca download_media=true: cuesta 10 créditos. El vídeo se baja de video_url.
    const r = await gastar('/v1/instagram/post', { url: a.url }, `instagram/post ${a.url}`);
    const m = ((r.cuerpo as { data?: { xdt_shortcode_media?: Record<string, unknown> } })?.data?.xdt_shortcode_media ?? {}) as Record<string, any>;
    const ts = num(m.taken_at_timestamp);
    return {
      id: String(m.id ?? ''),
      codigo: txt(m.shortcode),
      videoUrl: txt(m.video_url),
      vistas: num(m.video_play_count),
      likes: num(m.edge_media_preview_like?.count),
      comentarios: num(m.edge_media_to_parent_comment?.count),
      duracion_s: num(m.video_duration),
      texto: txt(m.edge_media_to_caption?.edges?.[0]?.node?.text),
      publicado_en: txt(m.created_at) ?? (ts !== null ? new Date(ts * 1000).toISOString() : null),
    };
  }

  async function transcribir(a: { url: string; duracion_s?: number | null }) {
    exigirInstagram(a.url);
    if (a.duracion_s != null && a.duracion_s > MAX_SEGUNDOS_TRANSCRIPCION) {
      throw new ErrorIntegracion('scrapecreators', 'video_largo', 'El vídeo dura más de 2 minutos: ScrapeCreators no lo transcribe en el modo normal. Se transcribe en local con Whisper.');
    }
    // Nunca allow_long_transcription=true (10 créditos por minuto).
    const r = await gastar('/v2/instagram/media/transcript', { url: a.url }, `instagram/transcript ${a.url}`);
    const t = ((r.cuerpo as { transcripts?: Record<string, any>[] })?.transcripts ?? [])[0] ?? {};
    const tramos = Array.isArray(t.transcript_with_timestamp)
      ? t.transcript_with_timestamp.map((x: Record<string, unknown>) => ({ inicio: num(x.start), fin: num(x.end), texto: txt(x.text) ?? '' }))
      : null;
    return { texto: txt(t.text), tramos };
  }

  return { reelsDeUsuario, post, transcribir };
}
