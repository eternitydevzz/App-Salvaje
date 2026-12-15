// Cliente de ElevenLabs. Ahora solo comprueba la conexión y lo que queda del mes (GET /v1/user/subscription, no gasta).
// Fuente: elevenlabs.io/docs/api-reference (8 dic 2026); ver grabadas/*.json → _origen.
// PENDIENTE: generar voz (POST /v1/text-to-speech/{voice_id}) devuelve audio binario y el transporte común solo lee
// texto/JSON; se añadirá cuando el plan lo pida, con su aviso de gasto antes de llamar.
import { crearTransporte, errorComun, simulandoPorEntorno, type Fetch, type Grabada } from '../comun/http';
import suscripcion from './grabadas/suscripcion.json';

export const BASE_ELEVENLABS = 'https://api.elevenlabs.io';

const GRABADAS: Record<string, Grabada> = { 'GET /v1/user/subscription': suscripcion };

export interface OpcionesElevenLabs {
  fetch?: Fetch;
  simular?: boolean;
  clave?: () => string | undefined;
}

export interface EstadoElevenLabs {
  plan: string | null;
  usados: number | null;
  limite: number | null;
  quedan: number | null;
  renueva_en: string | null;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function crearClienteElevenLabs(o: OpcionesElevenLabs = {}) {
  const peticion = crearTransporte({
    servicio: 'elevenlabs',
    nombre: 'ElevenLabs',
    base: BASE_ELEVENLABS,
    autenticar: (clave) => ({ 'xi-api-key': clave }),
    clave: o.clave ?? (() => process.env.ELEVENLABS_API_KEY),
    grabadas: GRABADAS,
    fetch: o.fetch,
    simular: o.simular ?? simulandoPorEntorno(),
    traducirError: (status) => errorComun('ElevenLabs', status),
  });

  async function comprobar(): Promise<EstadoElevenLabs> {
    const r = await peticion({ metodo: 'GET', ruta: '/v1/user/subscription' });
    const c = (r.cuerpo ?? {}) as Record<string, unknown>;
    const usados = num(c.character_count);
    const limite = num(c.character_limit);
    const reinicio = num(c.next_character_count_reset_unix);
    return {
      plan: typeof c.tier === 'string' ? c.tier : null,
      usados,
      limite,
      quedan: usados !== null && limite !== null ? Math.max(0, limite - usados) : null,
      renueva_en: reinicio !== null ? new Date(reinicio * 1000).toISOString() : null,
    };
  }

  /** ¿Cabe este texto en los caracteres que quedan este mes? (1 carácter = 1 crédito; NO VERIFICADO para todos los modelos.) */
  async function cabeEnElMes(texto: string): Promise<boolean> {
    const { quedan } = await comprobar();
    return quedan === null ? false : texto.length <= quedan;
  }

  return { comprobar, cabeEnElMes };
}
