// Cliente de HeyGen: crear un vídeo con avatar (POST /v3/videos) y consultar su estado (GET /v3/videos/{id}).
// Fuente: developers.heygen.com (8 dic 2026); ver grabadas/*.json → _origen. Crear un vídeo GASTA créditos:
// el aviso antesDeGastar se llama antes y, si lanza, no se hace la petición.
import { crearTransporte, ErrorIntegracion, errorComun, simulandoPorEntorno, type Fetch, type Grabada } from '../comun/http';
import crear from './grabadas/crear-video.json';
import estado from './grabadas/estado-video.json';

export const BASE_HEYGEN = 'https://api.heygen.com';

const GRABADAS: Record<string, Grabada> = {
  'POST /v3/videos': crear,
  'GET /v3/videos/{id}': estado,
};

export interface GastoHeyGen {
  servicio: 'heygen';
  referencia: string;
  simulado: boolean;
}

export interface OpcionesHeyGen {
  fetch?: Fetch;
  simular?: boolean;
  clave?: () => string | undefined;
  antesDeGastar?: (g: GastoHeyGen) => void | Promise<void>;
}

export interface EstadoVideoHeyGen {
  video_id: string;
  estado: 'pendiente' | 'procesando' | 'terminado' | 'fallido' | 'cancelado' | 'desconocido';
  url: string | null;
  duracion_s: number | null;
  fallo: string | null;
}

const ESTADOS: Record<string, EstadoVideoHeyGen['estado']> = {
  pending: 'pendiente',
  waiting: 'pendiente',
  processing: 'procesando',
  completed: 'terminado',
  failed: 'fallido',
  cancelled: 'cancelado',
};

const txt = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

export function crearClienteHeyGen(o: OpcionesHeyGen = {}) {
  const simular = o.simular ?? simulandoPorEntorno();
  const peticion = crearTransporte({
    servicio: 'heygen',
    nombre: 'HeyGen',
    base: BASE_HEYGEN,
    autenticar: (clave) => ({ 'X-Api-Key': clave }),
    clave: o.clave ?? (() => process.env.HEYGEN_API_KEY),
    grabadas: GRABADAS,
    fetch: o.fetch,
    simular,
    // NO VERIFICADO: el código con el que HeyGen responde al quedarse sin créditos.
    traducirError: (status) => errorComun('HeyGen', status),
  });

  async function crearVideo(a: { avatarId: string; guion: string; vozId?: string }): Promise<{ video_id: string }> {
    if (!a.avatarId?.trim()) throw new ErrorIntegracion('heygen', 'falta_avatar', 'Elige un avatar de HeyGen antes de crear el vídeo.');
    if (!a.guion?.trim()) throw new ErrorIntegracion('heygen', 'falta_guion', 'El guion está vacío: escribe qué dice el avatar.');
    await o.antesDeGastar?.({ servicio: 'heygen', referencia: `heygen/video ${a.avatarId}`, simulado: simular });
    const r = await peticion({
      metodo: 'POST',
      ruta: '/v3/videos',
      json: { type: 'avatar', avatar_id: a.avatarId, ...(a.vozId ? { voice_id: a.vozId } : {}), script: a.guion },
    });
    // NO VERIFICADO: si el id va en data.video_id, data.id o id. Se aceptan los tres.
    const c = (r.cuerpo ?? {}) as { id?: unknown; video_id?: unknown; data?: { id?: unknown; video_id?: unknown } };
    const id = txt(c.data?.video_id) ?? txt(c.data?.id) ?? txt(c.video_id) ?? txt(c.id);
    if (!id) throw new ErrorIntegracion('heygen', 'respuesta_rara', 'HeyGen no devolvió el identificador del vídeo.');
    return { video_id: id };
  }

  async function estadoVideo(videoId: string): Promise<EstadoVideoHeyGen> {
    const r = await peticion({ metodo: 'GET', ruta: `/v3/videos/${encodeURIComponent(videoId)}`, claveGrabada: 'GET /v3/videos/{id}' });
    const d = ((r.cuerpo as { data?: Record<string, unknown> })?.data ?? {}) as Record<string, unknown>;
    const codigo = txt(d.failure_code);
    const mensaje = txt(d.failure_message);
    return {
      video_id: txt(d.video_id) ?? videoId,
      estado: ESTADOS[String(d.status)] ?? 'desconocido',
      url: txt(d.video_url),
      duracion_s: typeof d.duration === 'number' ? d.duration : null,
      fallo: codigo || mensaje ? [codigo, mensaje].filter(Boolean).join(': ') : null,
    };
  }

  return { crearVideo, estadoVideo };
}
