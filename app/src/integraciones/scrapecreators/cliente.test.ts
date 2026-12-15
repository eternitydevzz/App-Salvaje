import { describe, expect, it } from 'vitest';
import { crearClienteScrapeCreators, type Gasto } from './cliente';
import { ErrorIntegracion, type Grabada } from '../comun/http';
import { fetchFalso } from '../comun/fetch-falso';
import reels from './grabadas/reels.json';
import post from './grabadas/post.json';
import transcripcion from './grabadas/transcripcion.json';
import error401 from './grabadas/error-401.json';
import error402 from './grabadas/error-402.json';

const CLAVE = 'clave-de-prueba-no-real-1111';

function cliente(responder: (metodo: string, url: URL) => Grabada, antesDeGastar?: (g: Gasto) => void) {
  const f = fetchFalso(responder);
  const c = crearClienteScrapeCreators({ fetch: f.fetch, simular: false, clave: () => CLAVE, antesDeGastar });
  return { c, llamadas: f.llamadas };
}

describe('ScrapeCreators · reels de un usuario de Instagram', () => {
  it('llama a GET /v1/instagram/user/reels con handle (sin @) y x-api-key', async () => {
    const { c, llamadas } = cliente(() => reels);
    const r = await c.reelsDeUsuario({ usuario: '@jane' });
    expect(llamadas[0].url.origin + llamadas[0].url.pathname).toBe('https://api.scrapecreators.com/v1/instagram/user/reels');
    expect(llamadas[0].url.searchParams.get('handle')).toBe('jane');
    expect(llamadas[0].cabeceras['x-api-key']).toBe(CLAVE);
    expect(llamadas[0].cabeceras.authorization).toBeUndefined();
    expect(r.siguiente).toBe(reels.cuerpo.max_id);
    expect(r.creditos).toBe(1);
    expect(r.reels[0]).toEqual({
      id: '3641924023820356866_21393171',
      codigo: 'DKKtpqaxg0C',
      url: 'https://www.instagram.com/reel/DKKtpqaxg0C/',
      vistas: 1685367,
      likes: 71768,
      comentarios: 1096,
      texto: 'Texto del reel de ejemplo',
      publicado_en: '2025-05-27T18:41:50.000Z',
      duracion_s: null,
    });
    expect(r.reels[1].texto).toBeNull();
  });

  it('pasa max_id para la página siguiente', async () => {
    const { c, llamadas } = cliente(() => reels);
    await c.reelsDeUsuario({ usuario: 'jane', siguiente: 'abc' });
    expect(llamadas[0].url.searchParams.get('max_id')).toBe('abc');
  });
});

describe('ScrapeCreators · reels que no se pueden leer (R3-11: 2 búsquedas reales, 0 reels y sin aviso)', () => {
  const conCuerpo = (cuerpo: unknown): Grabada => ({ status: 200, cuerpo } as Grabada);

  it('si llegan reels con otra forma, falla con respuesta_inesperada y el detalle solo lleva nombres de campos', async () => {
    const otraForma = { success: true, items: [{ node: { code: 'SECRETO123', play_count: 999 } }], paging_info: { max_id: 'x' } };
    const { c } = cliente(() => conCuerpo(otraForma));
    const e = await c.reelsDeUsuario({ usuario: 'jane' }).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorIntegracion);
    expect(e.codigo).toBe('respuesta_inesperada');
    expect(e.detalle).toContain('items: 1');
    expect(e.detalle).toContain('items[0]: node');
    expect(e.detalle).toContain('items[0].node: code, play_count');
    expect(e.detalle).toContain('paging_info');
    expect(e.detalle).not.toContain('SECRETO123');
    expect(e.detalle).not.toContain('999');
  });

  it('lee la forma real de R3-11: cada reel dentro de items[].media, fecha en taken_at y página en paging_info', async () => {
    const real = {
      success: true,
      credits_charged: 1,
      items: [{ media: { pk: '111', id: '111_9', code: 'ABC123', taken_at: 1765497600, play_count: 5000, ig_play_count: 4000, like_count: 70, comment_count: 8, caption: { text: 'hola' }, video_duration: 41.5 } }],
      paging_info: { max_id: 'pagina2', more_available: true },
    };
    const { c } = cliente(() => conCuerpo(real));
    const r = await c.reelsDeUsuario({ usuario: 'jane' });
    expect(r.reels).toEqual([{
      id: '111_9', codigo: 'ABC123', url: 'https://www.instagram.com/reel/ABC123/', vistas: 5000, likes: 70, comentarios: 8,
      texto: 'hola', publicado_en: '2025-12-12T00:00:00.000Z', duracion_s: 41.5,
    }]);
    expect(r.siguiente).toBe('pagina2');
  });

  it('el detalle dice qué campos clave hay en el reel, aunque la lista de campos sea larga', async () => {
    const muchos = Object.fromEntries(Array.from({ length: 300 }, (_, n) => [`campo_largo_numero_${n}`, n]));
    const { c } = cliente(() => conCuerpo({ items: [{ media: { ...muchos, play_count: 1 } }] }));
    const e = await c.reelsDeUsuario({ usuario: 'jane' }).catch((x) => x);
    expect(e.codigo).toBe('respuesta_inesperada');
    expect(e.detalle).toMatch(/^clave: code=no, url=no, play_count=sí/);
  });

  it('si no llega ningún reel, también lo dice (no se queda en «ok» sin nada)', async () => {
    const { c } = cliente(() => conCuerpo({ success: true, items: [] }));
    const e = await c.reelsDeUsuario({ usuario: 'jane' }).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorIntegracion);
    expect(e.codigo).toBe('respuesta_inesperada');
    expect(e.detalle).toContain('items: 0');
  });
});

describe('ScrapeCreators · post con video_url', () => {
  it('llama a GET /v1/instagram/post?url= y devuelve el vídeo y sus cifras', async () => {
    const { c, llamadas } = cliente(() => post);
    const url = 'https://www.instagram.com/reel/DLDXI0fylTC/';
    const r = await c.post({ url });
    expect(llamadas[0].url.pathname).toBe('/v1/instagram/post');
    expect(llamadas[0].url.searchParams.get('url')).toBe(url);
    expect(llamadas[0].url.searchParams.get('download_media')).toBeNull(); // cuesta 10 créditos: nunca
    expect(r).toEqual({
      id: '3657869083548472514',
      codigo: 'DLDXI0fylTC',
      videoUrl: 'https://scontent.cdninstagram.com/o1/v/ejemplo/DLDXI0fylTC.mp4',
      vistas: 425901,
      likes: 22926,
      comentarios: 300,
      duracion_s: 84.666,
      texto: 'Texto del post de ejemplo',
      publicado_en: '2025-06-18T18:42:31.000Z',
    });
  });

  it('solo acepta URLs de Instagram (el resto se baja con yt-dlp)', async () => {
    const { c, llamadas } = cliente(() => post);
    await expect(c.post({ url: 'https://www.youtube.com/watch?v=x' })).rejects.toMatchObject({ codigo: 'url_no_instagram' });
    expect(llamadas).toHaveLength(0);
  });
});

describe('ScrapeCreators · transcripción v2', () => {
  it('llama a GET /v2/instagram/media/transcript sin el modo de pago largo', async () => {
    const { c, llamadas } = cliente(() => transcripcion);
    const r = await c.transcribir({ url: 'https://www.instagram.com/reel/DHsD6HGqJhp/', duracion_s: 60 });
    expect(llamadas[0].url.pathname).toBe('/v2/instagram/media/transcript');
    expect(llamadas[0].url.searchParams.get('allow_long_transcription')).toBeNull();
    expect(r.texto).toBe('Texto transcrito de ejemplo.');
    expect(r.tramos).toEqual([{ inicio: 0, fin: 2.5, texto: 'Texto transcrito de ejemplo.' }]);
  });

  it('un vídeo de más de 2 min no se manda (fallaría o costaría 10 créditos por minuto)', async () => {
    const { c, llamadas } = cliente(() => transcripcion);
    await expect(c.transcribir({ url: 'https://www.instagram.com/reel/X/', duracion_s: 121 })).rejects.toMatchObject({ codigo: 'video_largo' });
    expect(llamadas).toHaveLength(0);
  });
});

describe('ScrapeCreators · créditos y errores', () => {
  it('avisa del gasto ANTES de llamar, y si el tope lo impide no llama', async () => {
    const orden: string[] = [];
    const f = fetchFalso(() => {
      orden.push('llamada');
      return reels;
    });
    const c = crearClienteScrapeCreators({
      fetch: f.fetch,
      simular: false,
      clave: () => CLAVE,
      antesDeGastar: (g) => {
        orden.push(`gasto ${g.servicio} ${g.creditos} ${g.referencia}`);
      },
    });
    await c.reelsDeUsuario({ usuario: 'jane' });
    expect(orden).toEqual(['gasto scrapecreators 1 instagram/user/reels jane', 'llamada']);

    const bloqueado = cliente(() => reels, () => {
      throw new ErrorIntegracion('scrapecreators', 'tope_creditos', 'Has llegado al tope de créditos del mes.');
    });
    await expect(bloqueado.c.reelsDeUsuario({ usuario: 'jane' })).rejects.toMatchObject({ codigo: 'tope_creditos' });
    expect(bloqueado.llamadas).toHaveLength(0);
  });

  it('sin créditos (402) se detiene con «sin_creditos» y una sola llamada', async () => {
    const { c, llamadas } = cliente(() => error402);
    const e = await c.reelsDeUsuario({ usuario: 'jane' }).catch((x) => x);
    expect(e.codigo).toBe('sin_creditos');
    expect(e.message).toMatch(/créditos/);
    expect(llamadas).toHaveLength(1);
  });

  it('clave mala (401): error en español y sin la clave dentro', async () => {
    const { c } = cliente(() => error401);
    const e = await c.post({ url: 'https://www.instagram.com/reel/X/' }).catch((x) => x);
    expect(e.codigo).toBe('clave_invalida');
    expect(JSON.stringify({ m: e.message, d: e.detalle })).not.toContain(CLAVE);
  });

  it('modo simulado: responde con las grabadas sin red', async () => {
    const c = crearClienteScrapeCreators();
    expect((await c.reelsDeUsuario({ usuario: 'jane' })).reels).toHaveLength(2);
    expect((await c.post({ url: 'https://www.instagram.com/reel/DLDXI0fylTC/' })).videoUrl).toContain('.mp4');
    expect((await c.transcribir({ url: 'https://www.instagram.com/reel/DHsD6HGqJhp/' })).texto).toBeTruthy();
  });
});
