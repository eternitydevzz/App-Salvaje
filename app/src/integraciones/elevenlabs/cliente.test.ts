import { describe, expect, it } from 'vitest';
import { crearClienteElevenLabs } from './cliente';
import { ErrorIntegracion, type Grabada } from '../comun/http';
import { fetchFalso } from '../comun/fetch-falso';
import suscripcion from './grabadas/suscripcion.json';
import error401 from './grabadas/error-401.json';

const CLAVE = 'clave-de-prueba-no-real-2222';

function cliente(responder: (metodo: string, url: URL) => Grabada) {
  const f = fetchFalso(responder);
  return { c: crearClienteElevenLabs({ fetch: f.fetch, simular: false, clave: () => CLAVE }), llamadas: f.llamadas };
}

describe('ElevenLabs · comprobar la conexión sin gastar', () => {
  it('llama a GET /v1/user/subscription con xi-api-key y devuelve los caracteres que quedan', async () => {
    const { c, llamadas } = cliente(() => suscripcion);
    const r = await c.comprobar();
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].metodo).toBe('GET');
    expect(llamadas[0].url.href).toBe('https://api.elevenlabs.io/v1/user/subscription');
    expect(llamadas[0].cabeceras['xi-api-key']).toBe(CLAVE);
    expect(llamadas[0].cabeceras.authorization).toBeUndefined();
    expect(r).toEqual({ plan: 'starter', usados: 1000, limite: 10000, quedan: 9000, renueva_en: new Date(1738356858 * 1000).toISOString() });
  });

  it('un 401 es clave_invalida en español y el detalle no lleva la clave', async () => {
    const { c } = cliente(() => error401);
    const e = (await c.comprobar().catch((x: unknown) => x)) as ErrorIntegracion;
    expect(e).toBeInstanceOf(ErrorIntegracion);
    expect(e.codigo).toBe('clave_invalida');
    expect(e.message).toMatch(/ElevenLabs/);
    expect(String(e.detalle)).not.toContain(CLAVE);
  });

  it('en modo simulado responde la grabada y no usa la red', async () => {
    const c = crearClienteElevenLabs({ simular: true, clave: () => undefined });
    expect((await c.comprobar()).quedan).toBe(9000);
  });

  it('cabeEnElMes: avisa antes de generar si el texto no cabe en lo que queda', async () => {
    const { c } = cliente(() => suscripcion);
    expect(await c.cabeEnElMes('a'.repeat(9000))).toBe(true);
    expect(await c.cabeEnElMes('a'.repeat(9001))).toBe(false);
  });
});
