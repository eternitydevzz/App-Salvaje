import { describe, expect, it } from 'vitest';
import { crearClientePexels } from './cliente';
import { ErrorIntegracion, type Grabada } from '../comun/http';
import { fetchFalso } from '../comun/fetch-falso';
import buscar from './grabadas/buscar.json';
import error401 from './grabadas/error-401.json';

const CLAVE = 'clave-de-prueba-no-real-3333';

function cliente(responder: (metodo: string, url: URL) => Grabada) {
  const f = fetchFalso(responder);
  return { c: crearClientePexels({ fetch: f.fetch, simular: false, clave: () => CLAVE }), llamadas: f.llamadas };
}

describe('Pexels · buscar vídeos de stock (gratis, licencia libre)', () => {
  it('busca en vertical con la clave en Authorization y elige el archivo vertical de 1080 de ancho o el más cercano', async () => {
    const { c, llamadas } = cliente(() => buscar);
    const r = await c.buscarVideos('city night');
    expect(llamadas[0].url.origin + llamadas[0].url.pathname).toBe('https://api.pexels.com/videos/search');
    expect(llamadas[0].url.searchParams.get('query')).toBe('city night');
    expect(llamadas[0].url.searchParams.get('orientation')).toBe('portrait');
    expect(llamadas[0].cabeceras.authorization).toBe(CLAVE);
    // el horizontal (1000002) y el de 2 s (1000003, menos de 3 s) no sirven
    expect(r).toEqual([{ id: 1000001, duracion: 12, enlace: 'https://videos.pexels.com/video-files/1000001/hd.mp4', ancho: 1080, alto: 1920, autor: 'Autor de prueba', pagina: 'https://www.pexels.com/video/ciudad-de-noche-1000001/' }]);
  });

  it('comprobar no gasta (una búsqueda de un resultado) y un 401 es clave_invalida sin la clave en el detalle', async () => {
    const { c } = cliente(() => error401);
    const e = (await c.comprobar().catch((x: unknown) => x)) as ErrorIntegracion;
    expect(e).toBeInstanceOf(ErrorIntegracion);
    expect(e.codigo).toBe('clave_invalida');
    expect(String(e.detalle)).not.toContain(CLAVE);
  });

  it('en modo simulado responde la grabada sin red', async () => {
    const c = crearClientePexels({ simular: true, clave: () => undefined });
    expect((await c.buscarVideos('x')).map((v) => v.id)).toEqual([1000001]);
  });
});
