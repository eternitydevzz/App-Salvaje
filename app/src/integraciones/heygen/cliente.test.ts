import { describe, expect, it } from 'vitest';
import { crearClienteHeyGen, type GastoHeyGen } from './cliente';
import { ErrorIntegracion, type Grabada } from '../comun/http';
import { fetchFalso } from '../comun/fetch-falso';
import crear from './grabadas/crear-video.json';
import estado from './grabadas/estado-video.json';
import fallido from './grabadas/estado-fallido.json';

const CLAVE = 'clave-de-prueba-no-real-3333';

function cliente(responder: (metodo: string, url: URL) => Grabada, antesDeGastar?: (g: GastoHeyGen) => void) {
  const f = fetchFalso(responder);
  return { c: crearClienteHeyGen({ fetch: f.fetch, simular: false, clave: () => CLAVE, antesDeGastar }), llamadas: f.llamadas };
}

describe('HeyGen · vídeo con avatar', () => {
  it('crea el vídeo con POST /v3/videos (type avatar) y X-Api-Key, y apunta el gasto ANTES', async () => {
    const orden: string[] = [];
    const { c, llamadas } = cliente(
      () => {
        orden.push('peticion');
        return crear;
      },
      (g) => {
        orden.push('gasto');
        expect(g.servicio).toBe('heygen');
      },
    );
    const r = await c.crearVideo({ avatarId: 'look_1', vozId: 'voz_1', guion: 'Hola' });
    expect(orden).toEqual(['gasto', 'peticion']);
    expect(llamadas[0].metodo).toBe('POST');
    expect(llamadas[0].url.href).toBe('https://api.heygen.com/v3/videos');
    expect(llamadas[0].cabeceras['x-api-key']).toBe(CLAVE);
    expect(llamadas[0].cuerpo).toEqual({ type: 'avatar', avatar_id: 'look_1', voice_id: 'voz_1', script: 'Hola' });
    expect(r.video_id).toBe('video_simulado_123');
  });

  it('si el aviso de gasto lanza (tope del mes), no se llama a HeyGen', async () => {
    const { c, llamadas } = cliente(
      () => crear,
      () => {
        throw new Error('tope');
      },
    );
    await expect(c.crearVideo({ avatarId: 'a', guion: 'b' })).rejects.toThrow('tope');
    expect(llamadas).toHaveLength(0);
  });

  it('se niega a crear un vídeo sin guion o sin avatar (sin gastar)', async () => {
    const { c, llamadas } = cliente(() => crear);
    await expect(c.crearVideo({ avatarId: 'a', guion: '  ' })).rejects.toBeInstanceOf(ErrorIntegracion);
    await expect(c.crearVideo({ avatarId: '', guion: 'b' })).rejects.toBeInstanceOf(ErrorIntegracion);
    expect(llamadas).toHaveLength(0);
  });

  it('estado del vídeo: terminado con su URL', async () => {
    const { c, llamadas } = cliente(() => estado);
    const r = await c.estadoVideo('video_simulado_123');
    expect(llamadas[0].url.href).toBe('https://api.heygen.com/v3/videos/video_simulado_123');
    expect(r).toEqual({ video_id: 'video_simulado_123', estado: 'terminado', url: estado.cuerpo.data.video_url, duracion_s: 12.6, fallo: null });
  });

  it('estado del vídeo: fallido con el motivo', async () => {
    const { c } = cliente(() => fallido);
    const r = await c.estadoVideo('video_simulado_123');
    expect(r.estado).toBe('fallido');
    expect(r.fallo).toMatch(/moderation_rejected/);
  });

  it('el id del vídeo se escapa en la ruta', async () => {
    const { c, llamadas } = cliente(() => estado);
    await c.estadoVideo('a/../b');
    expect(llamadas[0].url.pathname).toBe('/v3/videos/a%2F..%2Fb');
  });

  it('en modo simulado responde las grabadas', async () => {
    const c = crearClienteHeyGen({ simular: true, clave: () => undefined });
    expect((await c.crearVideo({ avatarId: 'a', guion: 'b' })).video_id).toBe('video_simulado_123');
    expect((await c.estadoVideo('video_simulado_123')).estado).toBe('terminado');
  });
});
