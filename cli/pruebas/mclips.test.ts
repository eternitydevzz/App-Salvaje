import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ejecutarCli } from '../src/cli.ts';
import { HERRAMIENTAS } from '../src/herramientas.ts';
import { apiFalsa, CLAVE_PRUEBA, ENTORNO } from './api-falsa.ts';

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../mclips.ts');

async function correr(argv: string[], responder?: Parameters<typeof apiFalsa>[0], env: Record<string, string> = ENTORNO) {
  const f = apiFalsa(responder);
  let salida = '';
  let errores = '';
  const codigo = await ejecutarCli(argv, { env, fetch: f.fetch, salida: (t) => (salida += t), error: (t) => (errores += t) });
  return { codigo, salida, errores, llamadas: f.llamadas };
}

describe('mclips · publicar', () => {
  it('«mclips publicar» sin --vista-previa ni --confirmar no hace nada', async () => {
    const r = await correr(['publicar']);
    expect(r.codigo).not.toBe(0);
    expect(r.errores).toMatch(/--vista-previa|--confirmar/);
    expect(r.llamadas).toHaveLength(0);
  });

  it('«--confirmar» sin token no publica', async () => {
    const r = await correr(['publicar', '--confirmar']);
    expect(r.codigo).not.toBe(0);
    expect(r.llamadas).toHaveLength(0);
  });

  it('«--confirmar <token>» publica una vez, como claude_cli', async () => {
    const r = await correr(['publicar', '--confirmar', 'tok-1']);
    expect(r.codigo).toBe(0);
    expect(r.llamadas).toHaveLength(1);
    expect(r.llamadas[0]).toMatchObject({
      metodo: 'POST',
      ruta: '/api/publicaciones',
      cuerpo: { confirmar: true, token_confirmacion: 'tok-1' },
      cabeceras: { 'x-mclips-quien': 'claude_cli' },
    });
  });

  it('«--vista-previa» enseña qué pasará y cómo confirmar', async () => {
    const vista = {
      que_pasara: 'Publicar 1 Trial Reel en @cuenta_prueba',
      coste_creditos: null,
      avisos: ['Es la segunda de hoy'],
      token_confirmacion: 'tok-xyz',
      caduca_en: '2026-12-08T22:00:00Z',
    };
    const r = await correr(['publicar', '--vista-previa', '--version', 'VE1', '--cuenta', 'CS1', '--tipo', 'trial'], () => ({ cuerpo: vista }));
    expect(r.codigo).toBe(0);
    expect(r.llamadas[0]).toMatchObject({ ruta: '/api/publicaciones/vista-previa', cuerpo: { version_id: 'VE1', cuenta_social_id: 'CS1', tipo: 'trial' } });
    expect(r.salida).toContain('Publicar 1 Trial Reel en @cuenta_prueba');
    expect(r.salida).toContain('Es la segunda de hoy');
    expect(r.salida).toContain('mclips publicar --confirmar tok-xyz');
  });

  it('no acepta --confirmar y --vista-previa a la vez', async () => {
    const r = await correr(['publicar', '--vista-previa', '--confirmar', 'tok']);
    expect(r.codigo).not.toBe(0);
    expect(r.llamadas).toHaveLength(0);
  });
});

describe('mclips · comandos', () => {
  it('«errores arreglar <id> --por claude» marca el error', async () => {
    const r = await correr(['errores', 'arreglar', 'ER1', '--por', 'claude']);
    expect(r.codigo).toBe(0);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/errores/ER1/arreglado', cuerpo: { por: 'claude' } });
  });

  it('«errores» a secas lista los errores', async () => {
    const r = await correr(['errores']);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/errores' });
  });

  it('«guion --estructura E1 --tema "…"»', async () => {
    const r = await correr(['guion', '--estructura', 'E1', '--tema', 'Cómo vender más']);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/guiones', cuerpo: { estructura_id: 'E1', tema: 'Cómo vender más' } });
  });

  it('«metricas P1» pide las métricas de esa publicación', async () => {
    const r = await correr(['metricas', 'P1']);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/metricas', query: { publicacion: 'P1' } });
  });

  it('--json devuelve JSON que se puede leer', async () => {
    const r = await correr(['marca', 'ver', '--json'], () => ({ cuerpo: { nombre: 'Mi marca' } }));
    expect(JSON.parse(r.salida)).toEqual({ nombre: 'Mi marca' });
  });

  it('por defecto la salida es texto legible, no JSON', async () => {
    const r = await correr(['marca', 'ver'], () => ({ cuerpo: { nombre: 'Mi marca', tono: 'cercano' } }));
    expect(r.salida).toContain('nombre: Mi marca');
    expect(() => JSON.parse(r.salida)).toThrow();
  });

  it('falta un argumento obligatorio: error en español y sin llamar', async () => {
    const r = await correr(['versiones']);
    expect(r.codigo).not.toBe(0);
    expect(r.errores).toMatch(/Falta/);
    expect(r.llamadas).toHaveLength(0);
  });

  it('comando desconocido: ayuda y código 2', async () => {
    const r = await correr(['volar']);
    expect(r.codigo).toBe(2);
    expect(r.errores).toContain('mclips marca ver');
  });

  it('la clave puede ir con --clave y nunca se imprime', async () => {
    const r = await correr(['marca', 'ver', '--clave', CLAVE_PRUEBA], () => ({ status: 401, cuerpo: { error: { codigo: 'clave_invalida', mensaje: 'Clave no válida.' } } }), {
      MCLIPS_URL: ENTORNO.MCLIPS_URL,
    });
    expect(r.llamadas[0].cabeceras.authorization).toBe(`Bearer ${CLAVE_PRUEBA}`);
    expect(r.salida + r.errores).not.toContain(CLAVE_PRUEBA);
    expect(r.errores).toContain('Clave no válida.');
  });

  it('sin clave avisa y no llama', async () => {
    const r = await correr(['marca', 'ver'], undefined, { MCLIPS_URL: ENTORNO.MCLIPS_URL });
    expect(r.codigo).not.toBe(0);
    expect(r.errores).toMatch(/MCLIPS_CLAVE/);
    expect(r.llamadas).toHaveLength(0);
  });

  it('la ayuda lista todos los comandos', async () => {
    const r = await correr(['ayuda']);
    expect(r.codigo).toBe(0);
    for (const h of HERRAMIENTAS) expect(r.salida).toContain(h.uso);
  });
});

describe('mclips · arranca con Node sin compilar', () => {
  it('«node cli/mclips.ts ayuda» funciona (Node 22 quita los tipos)', () => {
    const r = spawnSync(process.execPath, [CLI, 'ayuda'], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('mclips publicar --confirmar <token>');
  });
});

describe('mclips · brutos, clips, versiones y trabajos', () => {
  it('«brutos subir --archivo <ruta> --aceptar-grande si»', async () => {
    const r = await correr(['brutos', 'subir', '--archivo', '/v/a.mp4', '--aceptar-grande', 'si']);
    expect(r.codigo, r.errores).toBe(0);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/brutos', cuerpo: { archivo: '/v/a.mp4', aceptar_grande: true } });
  });

  it('«brutos subir --enlace <url>» manda { url } (--url es la del servidor)', async () => {
    const r = await correr(['brutos', 'subir', '--enlace', 'https://ejemplo.com/v.mp4']);
    expect(r.codigo, r.errores).toBe(0);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/brutos', cuerpo: { url: 'https://ejemplo.com/v.mp4' } });
  });

  it('«brutos subir --carpeta <ruta>»', async () => {
    const r = await correr(['brutos', 'subir', '--carpeta', '/v']);
    expect(r.llamadas[0]).toMatchObject({ ruta: '/api/brutos', cuerpo: { carpeta: '/v' } });
  });

  it('«brutos subir» sin nada: error en español y sin llamar', async () => {
    const r = await correr(['brutos', 'subir']);
    expect(r.codigo).not.toBe(0);
    expect(r.errores).toMatch(/archivo/);
    expect(r.llamadas).toHaveLength(0);
  });

  it('«brutos» lista; «clips B1» lista los clips; «trabajo T1» enseña el trabajo', async () => {
    expect((await correr(['brutos'])).llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/brutos' });
    expect((await correr(['clips', 'B1'])).llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/brutos/B1/clips' });
    expect((await correr(['trabajo', 'T1'])).llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/trabajos/T1' });
  });

  it('«versiones listar C1» lee; «versiones C1» sigue creando las 5', async () => {
    expect((await correr(['versiones', 'listar', 'C1'])).llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/clips/C1/versiones' });
    expect((await correr(['versiones', 'C1'])).llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/clips/C1/versiones' });
  });
});

describe('mclips · estilos', () => {
  it('«estilos» lista y «estilos validar S1» valida', async () => {
    expect((await correr(['estilos'])).llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/estilos' });
    expect((await correr(['estilos', 'validar', 'S1'])).llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/estilos/S1/validar' });
  });

  it('«estilos anadir <carpeta> --nombre "…"» manda el multipart', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'mclips-estilo-cli-'));
    try {
      writeFileSync(path.join(dir, 'spec.json'), '{}');
      writeFileSync(path.join(dir, 'muestra.mp4'), 'x');
      const r = await correr(['estilos', 'anadir', dir, '--nombre', 'Mi estilo']);
      expect(r.codigo, r.errores).toBe(0);
      expect(r.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/estilos' });
      expect((r.llamadas[0].cuerpo as FormData).get('nombre')).toBe('Mi estilo');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('«estilos anadir» sin --nombre: error y sin llamar', async () => {
    const r = await correr(['estilos', 'anadir', '/tmp/x']);
    expect(r.codigo).not.toBe(0);
    expect(r.errores).toMatch(/nombre/);
    expect(r.llamadas).toHaveLength(0);
  });
});

describe('mclips · descripciones, guiones, ganadores, métricas, cuentas y ubicaciones', () => {
  it('«descripciones C1 --tema "…" --idioma latino»', async () => {
    const r = await correr(['descripciones', 'C1', '--tema', 'Vender más', '--idioma', 'latino']);
    expect(r.codigo, r.errores).toBe(0);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/clips/C1/descripciones', cuerpo: { tema: 'Vender más', idioma: 'latino' } });
  });

  it('«guion rehacer G1 --accion reforzar_cta»; «guion --estructura …» sigue escribiendo', async () => {
    const r = await correr(['guion', 'rehacer', 'G1', '--accion', 'reforzar_cta']);
    expect(r.codigo, r.errores).toBe(0);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/guiones/G1/rehacer', cuerpo: { accion: 'reforzar_cta' } });
    expect((await correr(['guion', '--estructura', 'E1', '--tema', 'T'])).llamadas[0]).toMatchObject({ ruta: '/api/guiones' });
  });

  it('«ganadores marcar P1»; «ganadores» sigue listando', async () => {
    expect((await correr(['ganadores', 'marcar', 'P1'])).llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/ganadores', cuerpo: { publicacion_id: 'P1' } });
    expect((await correr(['ganadores'])).llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/ganadores' });
  });

  it('«metricas leer-ahora» lee ya; «metricas P1» sigue pidiendo las de una publicación', async () => {
    expect((await correr(['metricas', 'leer-ahora'])).llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/metricas/leer-ahora' });
    expect((await correr(['metricas', 'P1'])).llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/metricas', query: { publicacion: 'P1' } });
  });

  it('«cuentas anadir mi_cuenta --zernio Z9»', async () => {
    const r = await correr(['cuentas', 'anadir', 'mi_cuenta', '--zernio', 'Z9']);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/cuentas', cuerpo: { red: 'instagram', usuario: 'mi_cuenta', zernio_cuenta_id: 'Z9' } });
  });

  it('«ubicaciones» lista y «ubicaciones crear …» crea con números', async () => {
    expect((await correr(['ubicaciones'])).llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/ubicaciones' });
    const r = await correr(['ubicaciones', 'crear', '--ciudad', 'Ciudad de México', '--pais', 'México', '--latitud', '19.4326', '--longitud', '-99.1332', '--codigo', '06000']);
    expect(r.codigo, r.errores).toBe(0);
    expect(r.llamadas[0]).toMatchObject({
      metodo: 'POST',
      ruta: '/api/ubicaciones',
      cuerpo: { ciudad: 'Ciudad de México', pais: 'México', latitud: 19.4326, longitud: -99.1332, codigo: '06000' },
    });
  });

  it('«ubicaciones crear» con una latitud negativa no la confunde con una opción', async () => {
    const r = await correr(['ubicaciones', 'crear', '--ciudad', 'Lima', '--pais', 'Perú', '--latitud', '-12.0464', '--longitud', '-77.0428']);
    expect(r.codigo, r.errores).toBe(0);
    expect(r.llamadas[0].cuerpo).toMatchObject({ latitud: -12.0464, longitud: -77.0428 });
  });
});

describe('mclips · limpiar lo publicado (dos pasos, como publicar)', () => {
  it('«limpiar» sin --vista-previa ni --confirmar no hace nada', async () => {
    const r = await correr(['limpiar']);
    expect(r.codigo).not.toBe(0);
    expect(r.errores).toMatch(/--vista-previa|--confirmar/);
    expect(r.llamadas).toHaveLength(0);
  });

  it('«limpiar --confirmar» sin token y «--vista-previa» con «--confirmar» a la vez no hacen nada', async () => {
    for (const argv of [['limpiar', '--confirmar'], ['limpiar', '--vista-previa', '--confirmar', 'tok']]) {
      const r = await correr(argv);
      expect(r.codigo).not.toBe(0);
      expect(r.llamadas).toHaveLength(0);
    }
  });

  it('«limpiar --vista-previa» enseña qué pasará, los archivos y cómo confirmar', async () => {
    const vista = {
      que_pasara: 'Borrar 2 vídeos ya publicados (1,5 GB).',
      archivos: [
        { version_id: 'V1', ruta: '/datos/versiones/V1.mp4', bytes: 1_000_000_000 },
        { version_id: 'V2', ruta: '/datos/versiones/V2.mp4', bytes: 500_000_000 },
      ],
      total_bytes: 1_500_000_000,
      token_confirmacion: 'tok-limpiar',
      caduca_en: '2026-12-09T22:00:00Z',
    };
    const r = await correr(['limpiar', '--vista-previa'], () => ({ cuerpo: vista }));
    expect(r.codigo, r.errores).toBe(0);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/sistema/limpiar/vista-previa', cuerpo: {} });
    expect(r.salida).toContain('VISTA PREVIA');
    expect(r.salida).toContain('Borrar 2 vídeos ya publicados');
    expect(r.salida).toContain('/datos/versiones/V2.mp4');
    expect(r.salida).toContain('mclips limpiar --confirmar tok-limpiar');
    expect(r.salida).not.toContain('mclips publicar --confirmar');
  });

  it('«limpiar --confirmar <token>» limpia una vez, como claude_cli', async () => {
    const r = await correr(['limpiar', '--confirmar', 'tok-1']);
    expect(r.codigo, r.errores).toBe(0);
    expect(r.llamadas).toHaveLength(1);
    expect(r.llamadas[0]).toMatchObject({
      metodo: 'POST',
      ruta: '/api/sistema/limpiar',
      cuerpo: { confirmar: true, token_confirmacion: 'tok-1' },
      cabeceras: { 'x-mclips-quien': 'claude_cli' },
    });
  });
});

describe('mclips · estilos muestra', () => {
  it('«estilos muestra S1 --clip C1» y «--bruto B1»', async () => {
    const r = await correr(['estilos', 'muestra', 'S1', '--clip', 'C1']);
    expect(r.codigo, r.errores).toBe(0);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/estilos/S1/muestra', cuerpo: { clip_id: 'C1' } });
    const b = await correr(['estilos', 'muestra', 'S1', '--bruto', 'B1']);
    expect(b.llamadas[0]).toMatchObject({ cuerpo: { bruto_id: 'B1' } });
  });
});

describe('mclips · restos (H42, dos pasos como limpiar)', () => {
  it('«restos --vista-previa» enseña qué se borraría y cómo confirmar; «restos --confirmar <token>» borra una vez', async () => {
    const vista = {
      simulacion: true,
      por_tipo: { ediciones: { elementos: [{ ruta: 'ediciones/E1', bytes: 100, motivo: 'edicion_huerfana' }], bytes: 100 }, trabajos: { elementos: [], bytes: 0 }, versiones: { elementos: [], bytes: 0 } },
      total_elementos: 1,
      total_bytes: 100,
      token_confirmacion: 'tok-restos',
      caduca_en: '2026-12-15T10:00:00Z',
    };
    const v = await correr(['restos', '--vista-previa'], () => ({ cuerpo: vista }));
    expect(v.codigo, v.errores).toBe(0);
    expect(v.llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/sistema/limpieza' });
    expect(v.salida).toContain('VISTA PREVIA');
    expect(v.salida).toContain('ediciones/E1');
    expect(v.salida).toContain('mclips restos --confirmar tok-restos');
    const c = await correr(['restos', '--confirmar', 'tok-1']);
    expect(c.codigo, c.errores).toBe(0);
    expect(c.llamadas).toHaveLength(1);
    expect(c.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/sistema/limpieza', cuerpo: { confirmar: true, token_confirmacion: 'tok-1' } });
    expect((await correr(['restos'])).codigo).not.toBe(0);
  });
});

describe('mclips · noche del 2026-12-09/10 (N8, el Editor desde la terminal)', () => {
  it('«recortar B1» sin cuerpo; «recortar B1 --max-clips 3» manda { max_clips: 3 }', async () => {
    const sin = await correr(['recortar', 'B1']);
    expect(sin.codigo, sin.errores).toBe(0);
    expect(sin.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/brutos/B1/recortar', cuerpo: null });
    const con = await correr(['recortar', 'B1', '--max-clips', '3']);
    expect(con.codigo, con.errores).toBe(0);
    expect(con.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/brutos/B1/recortar', cuerpo: { max_clips: 3 } });
  });

  it('«recortar B1 --max-clips 50»: error en español y sin llamar', async () => {
    const r = await correr(['recortar', 'B1', '--max-clips', '50']);
    expect(r.codigo).not.toBe(0);
    expect(r.errores).toMatch(/1 a 20/);
    expect(r.llamadas).toHaveLength(0);
  });
});

describe('mclips · editar con --spec <archivo.json> (N8)', () => {
  it('«editar C1 --estilo S1 --spec <archivo>» lee el archivo y manda el objeto; sin --spec, solo el estilo', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'mclips-spec-cli-'));
    try {
      writeFileSync(path.join(dir, 'spec.json'), '{"capas":[]}');
      const con = await correr(['editar', 'C1', '--estilo', 'S1', '--spec', path.join(dir, 'spec.json')]);
      expect(con.codigo, con.errores).toBe(0);
      expect(con.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/clips/C1/editar', cuerpo: { estilo_id: 'S1', spec: { capas: [] } } });
      const sin = await correr(['editar', 'C1', '--estilo', 'S1']);
      expect(sin.llamadas[0].cuerpo).toEqual({ estilo_id: 'S1' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('«editar … --spec» con un archivo que no existe: error en español y sin llamar', async () => {
    const r = await correr(['editar', 'C1', '--estilo', 'S1', '--spec', path.join(tmpdir(), 'mclips-no-existe-spec.json')]);
    expect(r.codigo).not.toBe(0);
    expect(r.errores).toMatch(/No encuentro/);
    expect(r.llamadas).toHaveLength(0);
  });
});

describe('mclips · estilos borrar y transcribir (N8, regla 29)', () => {
  it('«estilos borrar S1» y «estilos transcribir S1»; «estilos» sigue listando', async () => {
    expect((await correr(['estilos', 'borrar', 'S1'])).llamadas[0]).toMatchObject({ metodo: 'DELETE', ruta: '/api/estilos/S1' });
    expect((await correr(['estilos', 'transcribir', 'S1'])).llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/estilos/S1/transcribir' });
    expect((await correr(['estilos'])).llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/estilos' });
  });

  it('«estilos borrar» sin id: error y sin llamar', async () => {
    const r = await correr(['estilos', 'borrar']);
    expect(r.codigo).not.toBe(0);
    expect(r.errores).toMatch(/Falta/);
    expect(r.llamadas).toHaveLength(0);
  });
});

describe('mclips · páginas oficiales (FR-043)', () => {
  it('«paginas buscar <clip>» y «paginas listar <clip>» llaman a su ruta', async () => {
    const b = await correr(['paginas', 'buscar', 'C1']);
    const l = await correr(['paginas', 'listar', 'C1']);
    expect([b.codigo, l.codigo]).toEqual([0, 0]);
    expect(b.llamadas.map((x) => `${x.metodo} ${x.ruta}`)).toEqual(['POST /api/clips/C1/paginas']);
    expect(l.llamadas.map((x) => `${x.metodo} ${x.ruta}`)).toEqual(['GET /api/clips/C1/paginas']);
  });

  it('«editar <clip> --estilo S1 --paginas producto=p1» manda paginas como objeto', async () => {
    const r = await correr(['editar', 'C1', '--estilo', 'S1', '--paginas', 'producto=p1']);
    expect(r.codigo).toBe(0);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/clips/C1/editar', cuerpo: { estilo_id: 'S1', paginas: { producto: 'p1' } } });
  });
});

// FR-045 (regla 22): la app responde 503 sin_conexion también cuando Claude no tiene red. El CLI enseña su mensaje tal cual.
describe('mclips · sin conexión (503 sin_conexion)', () => {
  const SIN_RED = { status: 503, cuerpo: { error: { codigo: 'sin_conexion', mensaje: 'Sin conexión a internet: no se pudo conectar con Claude. Revisa la conexión y pulsa Reintentar.', mensaje_en: 'No internet connection: could not connect to Claude. Check your connection and press Try again.' } } };

  it('sale con error y el mensaje de la app (no «La app respondió con un error (503)»)', async () => {
    const r = await correr(['guion', '--estructura', 'E1', '--tema', 'T'], () => SIN_RED);
    expect(r.codigo).toBe(1);
    expect(r.errores).toMatch(/Sin conexión a internet: no se pudo conectar con Claude\. Revisa la conexión y pulsa Reintentar\./);
    expect(r.errores).not.toMatch(/\(503\)/);
  });

  it('con --json el error sale por stderr con su código', async () => {
    const r = await correr(['guion', '--estructura', 'E1', '--tema', 'T', '--json'], () => SIN_RED);
    expect(r.codigo).toBe(1);
    expect(JSON.parse(r.errores).error).toMatchObject({ codigo: 'sin_conexion' });
  });
});

// P3-7: la pista de un campo posicional usa el nombre que enseña la ayuda (`uso`), no el del argumento del MCP.
describe('mclips · la pista de un argumento posicional casa con la ayuda', () => {
  const invalido = (campo: string) => () => ({ status: 400, cuerpo: { error: { codigo: 'datos_invalidos', mensaje: 'Indica el vídeo que quieres transcribir.', campo } } });

  it('transcribir: con campo «video» dice «Revisa <bruto>.», como el uso «mclips transcribir <bruto>»', async () => {
    const r = await correr(['transcribir', 'B1'], invalido('video'));
    expect(r.codigo).toBe(1);
    expect(r.errores).toMatch(/Revisa <bruto>\./);
    expect(r.errores).not.toMatch(/<video>/);
    expect(r.llamadas[0]).toMatchObject({ ruta: '/api/transcripciones', cuerpo: { video: 'B1' } });
  });

  it('estructura: con campo «video_competencia_id» dice «Revisa <video_competencia>.»', async () => {
    const r = await correr(['estructura', 'V1'], invalido('video_competencia_id'));
    expect(r.errores).toMatch(/Revisa <video_competencia>\./);
  });

  it('cada herramienta enseña en su uso un <…> por cada argumento posicional, en el mismo orden', () => {
    for (const h of HERRAMIENTAS) {
      const posicionales = h.cli.posicionales ?? [];
      const fichas = h.uso.split(/\s+/);
      const esOpcion = (f: string | undefined) => (f ?? '').replace(/^[[|]+/, '').startsWith('--');
      const huecos = fichas.filter((f, i) => /<[^>]+>/.test(f) && !esOpcion(fichas[i - 1]) && !esOpcion(f));
      expect(huecos.length, h.nombre).toBe(posicionales.length);
    }
  });
});
