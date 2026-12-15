import { describe, expect, it } from 'vitest';
import { crearClientePixabay } from './cliente';
import { ErrorIntegracion, type Grabada } from '../comun/http';
import { fetchFalso } from '../comun/fetch-falso';
import buscar from './grabadas/buscar.json';
import error400 from './grabadas/error-400.json';

const CLAVE = 'clave-de-prueba-no-real-4444';

function cliente(responder: (metodo: string, url: URL) => Grabada) {
  const f = fetchFalso(responder);
  return { c: crearClientePixabay({ fetch: f.fetch, simular: false, clave: () => CLAVE }), llamadas: f.llamadas };
}

describe('Pixabay · vídeos de stock (gratis, sin citar al autor)', () => {
  it('busca con la clave en la URL y prefiere los verticales; los de menos de 3 s no sirven', async () => {
    const { c, llamadas } = cliente(() => buscar);
    const r = await c.buscarVideos('city night');
    const u = llamadas[0].url;
    expect(u.origin + u.pathname).toBe('https://pixabay.com/api/videos/');
    expect(u.searchParams.get('q')).toBe('city night');
    expect(u.searchParams.get('key')).toBe(CLAVE);
    expect(u.searchParams.get('safesearch')).toBe('true');
    expect(u.searchParams.get('video_type')).toBe('film');
    expect(r.map((v) => [v.id, v.enlace, v.ancho, v.alto])).toEqual([
      [2000002, 'https://cdn.pixabay.com/video/2026/12/14/2000002-medium.mp4', 1080, 1920],
      [2000001, 'https://cdn.pixabay.com/video/2026/12/14/2000001-large.mp4', 1920, 1080],
    ]);
  });

  it('una clave mala es clave_invalida y el detalle no lleva la clave', async () => {
    const { c } = cliente(() => error400);
    const e = (await c.comprobar().catch((x: unknown) => x)) as ErrorIntegracion;
    expect(e).toBeInstanceOf(ErrorIntegracion);
    expect(e.codigo).toBe('clave_invalida');
    expect(String(e.detalle)).not.toContain(CLAVE);
  });

  it('en modo simulado responde la grabada sin red', async () => {
    const c = crearClientePixabay({ simular: true, clave: () => undefined });
    expect((await c.buscarVideos('x')).map((v) => v.id)).toEqual([2000002, 2000001]);
  });
});
