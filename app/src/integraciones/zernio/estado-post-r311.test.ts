// R3-11 (12-dic): lo que Zernio dice de una publicación ya enviada. Forma sacada de https://zernio.com/openapi.json
// (PostGetResponse = { post }; PlatformTarget.publishedAt y PlatformTarget.removedFromPlatformAt).
import { describe, expect, it } from 'vitest';
import { crearClienteZernio, horaPublicacion, retiradaEn, type PostZernio } from './cliente';
import { fetchFalso } from '../comun/fetch-falso';
import type { Grabada } from '../comun/http';
import presign from './grabadas/presign.json';
import subida from './grabadas/subida.json';

const CLAVE = 'clave-de-prueba-no-real-0000';
const cliente = (responder: (metodo: string, url: URL) => Grabada) => {
  const f = fetchFalso(responder);
  return { c: crearClienteZernio({ fetch: f.fetch, simular: false, clave: () => CLAVE }), llamadas: f.llamadas };
};
const g = (cuerpo: unknown, status = 200): Grabada => ({ _origen: 'prueba', status, cuerpo });

describe('Zernio · hora real y Reel borrado', () => {
  it('horaPublicacion: la publishedAt de la entrada de Instagram; si no, la del post; si no es fecha, null', () => {
    const p: PostZernio = { _id: 'a', publishedAt: '2026-12-12T20:35:50Z', platforms: [{ platform: 'instagram', status: 'published', publishedAt: '2026-12-12T20:35:44Z' }] };
    expect(horaPublicacion(p)).toBe('2026-12-12T20:35:44Z');
    expect(horaPublicacion({ _id: 'b', publishedAt: '2026-12-12T20:35:50Z', platforms: [{ platform: 'instagram' }] })).toBe('2026-12-12T20:35:50Z');
    expect(horaPublicacion({ _id: 'c', publishedAt: 'ayer', platforms: [] })).toBeNull();
    expect(horaPublicacion({ _id: 'd' })).toBeNull();
  });

  it('horaPublicacion devuelve la hora sin milisegundos, como el resto de la base', () => {
    expect(horaPublicacion({ _id: 'a', platforms: [{ platform: 'instagram', publishedAt: '2026-12-12T20:35:44.123Z' }] })).toBe('2026-12-12T20:35:44Z');
  });

  it('retiradaEn: removedFromPlatformAt de la entrada; ausente o null → null', () => {
    expect(retiradaEn({ _id: 'a', status: 'published', platforms: [{ platform: 'instagram', status: 'published', removedFromPlatformAt: '2026-12-12T22:10:00Z' }] })).toBe('2026-12-12T22:10:00Z');
    expect(retiradaEn({ _id: 'b', status: 'published', platforms: [{ platform: 'instagram', status: 'published', removedFromPlatformAt: null }] })).toBeNull();
    expect(retiradaEn({ _id: 'c', status: 'published', platforms: [{ platform: 'instagram', status: 'published' }] })).toBeNull();
  });

  it('obtenerPublicacion hace GET /v1/posts/{id} con la clave y devuelve el post de { post }', async () => {
    const { c, llamadas } = cliente(() => g({ post: { _id: 'P/1', status: 'publishing', platforms: [{ platform: 'instagram', status: 'processing' }] } }));
    const p = await c.obtenerPublicacion('P/1');
    expect(p).toMatchObject({ _id: 'P/1', status: 'publishing' });
    expect(llamadas[0].metodo).toBe('GET');
    expect(llamadas[0].url.href).toBe('https://zernio.com/api/v1/posts/P%2F1');
    expect(llamadas[0].cabeceras.authorization).toBe(`Bearer ${CLAVE}`);
  });

  it('obtenerPublicacion: si Zernio no la conoce (404) devuelve null', async () => {
    const { c } = cliente(() => g({ error: 'Post not found' }, 404));
    expect(await c.obtenerPublicacion('NO')).toBeNull();
  });

  it('crearPublicacion devuelve la hora real de Instagram (publicadaEn)', async () => {
    const post = { _id: 'P2', status: 'published', platforms: [{ platform: 'instagram', status: 'published', publishedAt: '2026-12-12T20:35:44Z', platformPostUrl: 'https://www.instagram.com/reel/X/' }] };
    const { c } = cliente((m, u) => (m === 'PUT' ? subida : u.pathname.endsWith('/presign') ? presign : g({ post }, 201)));
    const r = await c.crearPublicacion({ cuentaId: 'Z1', texto: 't', videoUrl: 'https://x/v.mp4', trial: null, claveIdempotencia: 'k1' });
    expect(r).toMatchObject({ estado: 'publicada', publicadaEn: '2026-12-12T20:35:44Z' });
    const pendiente = cliente(() => g({ post: { _id: 'P3', status: 'publishing', platforms: [{ platform: 'instagram', status: 'processing' }] } }, 201));
    const r2 = await pendiente.c.crearPublicacion({ cuentaId: 'Z1', texto: 't', videoUrl: 'https://x/v.mp4', trial: null, claveIdempotencia: 'k2' });
    expect(r2).toMatchObject({ estado: 'pendiente', postId: 'P3', publicadaEn: null });
  });

  it('en modo simulado obtenerPublicacion responde con su grabada (publicada, sin retirar)', async () => {
    const c = crearClienteZernio({ simular: true });
    const p = await c.obtenerPublicacion('65f1c0a9e2b5af0012ab34cd');
    expect(p?.status).toBe('published');
    expect(retiradaEn(p!)).toBeNull();
    expect(horaPublicacion(p!)).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  });
});

describe('Zernio · retención (hallazgo 5 del ensayo real)', () => {
  // openapi.json: en /v1/analytics, completionRate es «TikTok business lane … 0 elsewhere»: en Instagram ese 0 no es un dato.
  it('en Instagram completionRate no cuenta (null = no disponible); en TikTok sí', async () => {
    const respuesta = (platform: string, completionRate: number) =>
      cliente(() => g({ posts: [{ _id: 'A', platform, analytics: { views: 0, likes: 0, completionRate } }] })).c;
    expect((await respuesta('instagram', 0).leerAnaliticas({ plataforma: 'instagram', desde: '2026-12-12', hasta: '2026-12-12' }))[0].retencion).toBeNull();
    expect((await respuesta('tiktok', 0.18).leerAnaliticas({ plataforma: 'tiktok', desde: '2026-12-12', hasta: '2026-12-12' }))[0].retencion).toBe(0.18);
  });
});
