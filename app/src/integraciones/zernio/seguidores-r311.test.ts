// Mejora 1 del informe de R3-11 (docs/INFORME-R3-11.md §4): antes de un Trial Reel, mirar los seguidores. Forma sacada de
// https://zernio.com/openapi.json (14-dic): GET /v1/accounts → { accounts: ListedAccount[], hasAnalyticsAccess };
// ListedAccount.followersCount y followersLastUpdated solo con acceso a analíticas. Forma VERIFICADO con la cuenta real el 14-dic-2026 a las 21:48 (Mazatlán): HTTP 200, accounts[] con _id, platform, followersCount (25) y followersLastUpdated, más hasAnalyticsAccess.
import { describe, expect, it } from 'vitest';
import { crearClienteZernio } from './cliente';
import { fetchFalso } from '../comun/fetch-falso';
import type { Grabada } from '../comun/http';

const CLAVE = 'clave-de-prueba-no-real-0000';
const cliente = (responder: (metodo: string, url: URL) => Grabada) => {
  const f = fetchFalso(responder);
  return { c: crearClienteZernio({ fetch: f.fetch, simular: false, clave: () => CLAVE }), llamadas: f.llamadas };
};
const g = (cuerpo: unknown, status = 200): Grabada => ({ _origen: 'prueba', status, cuerpo });
const CUENTAS = {
  hasAnalyticsAccess: true,
  accounts: [
    { _id: 'otra', platform: 'instagram', username: 'otra', followersCount: 5000 },
    { _id: 'mia', platform: 'instagram', username: 'estudiodemo', followersCount: 87, followersLastUpdated: '2026-12-14T06:00:00Z' },
  ],
};

describe('Zernio · seguidores de una cuenta', () => {
  it('seguidoresDeCuenta hace GET /v1/accounts?platform=instagram y devuelve los de esa cuenta', async () => {
    const { c, llamadas } = cliente(() => g(CUENTAS));
    expect(await c.seguidoresDeCuenta('mia')).toEqual({ seguidores: 87, actualizado_en: '2026-12-14T06:00:00Z' });
    expect(llamadas[0].metodo).toBe('GET');
    expect(llamadas[0].url.pathname).toBe('/api/v1/accounts');
    expect(llamadas[0].url.searchParams.get('platform')).toBe('instagram');
  });

  it('sin la cuenta, sin followersCount (sin acceso a analíticas) o con un número raro → null', async () => {
    expect(await cliente(() => g(CUENTAS)).c.seguidoresDeCuenta('no-esta')).toBeNull();
    expect(await cliente(() => g({ hasAnalyticsAccess: false, accounts: [{ _id: 'mia', platform: 'instagram' }] })).c.seguidoresDeCuenta('mia')).toBeNull();
    expect(await cliente(() => g({ accounts: [{ _id: 'mia', followersCount: -3 }] })).c.seguidoresDeCuenta('mia')).toBeNull();
    expect(await cliente(() => g({})).c.seguidoresDeCuenta('mia')).toBeNull();
  });

  it('en simulación responde con la grabada (sin red)', async () => {
    const c = crearClienteZernio({ simular: true });
    expect(await c.seguidoresDeCuenta('66b2e19d8c3f5a7e9d0b1c2d')).toEqual({ seguidores: 1250, actualizado_en: '2026-12-08T06:00:00Z' });
  });
});
