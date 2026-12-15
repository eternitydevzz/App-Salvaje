// Versiones v2 (F12, plan docs/superpowers/plans/2026-12-13-versiones-v2.md): galería, ediciones, cambios directos y
// chat de edición desde mclips y el MCP. Cada herramienta llama a una ruta de la regla 54 de api-local.md, tal cual.
// Todo contra la API falsa: nunca se llama a Claude de verdad.
import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ejecutarCli } from '../src/cli.ts';
import { crearApi } from '../src/api.ts';
import { HERRAMIENTAS, ejecutarHerramienta } from '../src/herramientas.ts';
import { crearServidorMcp } from '../src/servidor-mcp.ts';
import { apiFalsa, CLAVE_PRUEBA, ENTORNO } from './api-falsa.ts';

const NOMBRES = ['ver_galeria', 'listar_ediciones', 'ver_edicion', 'editar_con_chat', 'cambiar_edicion'];
const h = (n: string) => HERRAMIENTAS.find((x) => x.nombre === n)!;

function api(responder?: Parameters<typeof apiFalsa>[0]) {
  const f = apiFalsa(responder);
  return { api: crearApi({ base: 'http://127.0.0.1:4317', clave: CLAVE_PRUEBA, quien: 'claude_mcp', fetch: f.fetch }), llamadas: f.llamadas };
}

async function correr(argv: string[], responder?: Parameters<typeof apiFalsa>[0]) {
  const f = apiFalsa(responder);
  let salida = '';
  let errores = '';
  const codigo = await ejecutarCli(argv, { env: ENTORNO, fetch: f.fetch, salida: (t) => (salida += t), error: (t) => (errores += t) });
  return { codigo, salida, errores, llamadas: f.llamadas };
}

async function conectar(responder?: Parameters<typeof apiFalsa>[0]) {
  const f = apiFalsa(responder);
  const servidor = crearServidorMcp(crearApi({ base: 'http://127.0.0.1:4317', clave: CLAVE_PRUEBA, quien: 'claude_mcp', fetch: f.fetch }));
  const [a, b] = InMemoryTransport.createLinkedPair();
  const cliente = new Client({ name: 'prueba', version: '0.0.0' });
  await Promise.all([servidor.connect(a), cliente.connect(b)]);
  return { cliente, llamadas: f.llamadas };
}
const texto = (r: unknown) => (((r as { content?: { type: string; text: string }[] }).content ?? [])[0]?.text ?? '');

const CAMBIOS = [
  { op: 'poner', clave: 'cta.keyword', valor: 'GRATIS' },
  { op: 'quitar_tramo', desde_s: 11.8, hasta_s: 12.4 },
];

describe('Versiones v2: las cinco herramientas', () => {
  it('van seguidas, en este orden, con su comando de CLI (tras ellas, las de carruseles del 2026-12-14)', () => {
    const desde = HERRAMIENTAS.findIndex((x) => x.nombre === 'ver_galeria');
    expect(HERRAMIENTAS.slice(desde, desde + 5).map((x) => [x.nombre, x.uso])).toEqual([
      ['ver_galeria', 'mclips galeria [--estado <estado>] [--orden recientes|gancho|cortos] [--buscar "…"]'],
      ['listar_ediciones', 'mclips ediciones <clip>'],
      ['ver_edicion', 'mclips edicion <id>'],
      ['editar_con_chat', 'mclips editar-chat <edicion> "<texto>"'],
      ['cambiar_edicion', "mclips cambiar-edicion <edicion> --cambios '<json>'"],
    ]);
  });

  it('ninguna pide token (no gastan créditos ni publican) y sus esquemas no admiten campos de más', () => {
    for (const n of NOMBRES) {
      expect(h(n).confirmacion).toBe('no');
      expect(h(n).esquema.additionalProperties).toBe(false);
    }
    expect(h('ver_galeria').esquema.required ?? []).toEqual([]);
    expect(h('listar_ediciones').esquema.required).toEqual(['clip_id']);
    expect(h('ver_edicion').esquema.required).toEqual(['edicion_id']);
    expect(h('editar_con_chat').esquema.required).toEqual(['edicion_id', 'texto']);
    expect(h('cambiar_edicion').esquema.required).toEqual(['edicion_id', 'cambios']);
    expect(h('cambiar_edicion').esquema.properties.cambios.type).toBe('array');
  });

  it('las de solo leer lo dicen; el chat dice que gasta una llamada a Claude y que hay un tope diario', () => {
    for (const n of ['ver_galeria', 'listar_ediciones', 'ver_edicion']) expect(h(n).descripcion).toMatch(/Solo lee/);
    expect(h('editar_con_chat').descripcion).toMatch(/gasta una llamada a Claude/i);
    expect(h('editar_con_chat').descripcion).toMatch(/tope diario/i);
    expect(h('cambiar_edicion').descripcion).toMatch(/sin Claude/i);
  });
});

describe('ver_galeria · GET /api/galeria', () => {
  it('sin filtros, un GET sin query; con filtros, estado, orden y q en la query', async () => {
    const { api: a, llamadas } = api();
    await ejecutarHerramienta('ver_galeria', {}, a);
    await ejecutarHerramienta('ver_galeria', { estado: 'editado', orden: 'gancho', q: ' mi frase ' }, a);
    expect(llamadas.map((l) => [`${l.metodo} ${l.ruta}`, l.query, l.cuerpo])).toEqual([
      ['GET /api/galeria', {}, null],
      ['GET /api/galeria', { estado: 'editado', orden: 'gancho', q: 'mi frase' }, null],
    ]);
  });

  it('un estado o un orden desconocido es un error de uso y no llama', async () => {
    const { api: a, llamadas } = api();
    await expect(ejecutarHerramienta('ver_galeria', { estado: 'raro' }, a)).rejects.toMatchObject({ codigo: 'dato_malo' });
    await expect(ejecutarHerramienta('ver_galeria', { orden: 'viejos' }, a)).rejects.toMatchObject({ codigo: 'dato_malo' });
    await expect(ejecutarHerramienta('ver_galeria', { q: 'x'.repeat(201) }, a)).rejects.toMatchObject({ codigo: 'dato_malo' });
    expect(llamadas).toHaveLength(0);
  });

  it('CLI: «mclips galeria --estado publicado --orden cortos --buscar dinero»', async () => {
    const r = await correr(['galeria', '--estado', 'publicado', '--orden', 'cortos', '--buscar', 'dinero']);
    expect(r.codigo, r.errores).toBe(0);
    expect(r.llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/galeria', query: { estado: 'publicado', orden: 'cortos', q: 'dinero' } });
  });

  it('CLI: un estado mal escrito sale con 2 y sin llamar', async () => {
    const r = await correr(['galeria', '--estado', 'publicada']);
    expect(r.codigo).toBe(2);
    expect(r.errores).toMatch(/estado/);
    expect(r.llamadas).toHaveLength(0);
  });
});

describe('listar_ediciones y ver_edicion', () => {
  it('cada una hace un solo GET a su ruta, con el id codificado', async () => {
    const { api: a, llamadas } = api();
    await ejecutarHerramienta('listar_ediciones', { clip_id: 'C 1' }, a);
    await ejecutarHerramienta('ver_edicion', { edicion_id: 'ED1' }, a);
    expect(llamadas.map((l) => [`${l.metodo} ${l.ruta}`, l.cuerpo])).toEqual([
      ['GET /api/clips/C%201/ediciones', null],
      ['GET /api/ediciones/ED1', null],
    ]);
  });

  it('un id «..» no se convierte en otra ruta', async () => {
    const { api: a, llamadas } = api();
    await expect(ejecutarHerramienta('ver_edicion', { edicion_id: '..' }, a)).rejects.toMatchObject({ codigo: 'dato_malo' });
    await expect(ejecutarHerramienta('listar_ediciones', {}, a)).rejects.toMatchObject({ codigo: 'falta_dato' });
    expect(llamadas).toHaveLength(0);
  });

  it('CLI: «mclips ediciones C1» y «mclips edicion ED1» devuelven el JSON de la app', async () => {
    const cuerpo = { clip_origen_id: 'C1', ediciones: [{ id: 'ED1', numero: 1, padre_id: null }], chat: [] };
    const r = await correr(['ediciones', 'C1', '--json'], () => ({ cuerpo }));
    expect(r.codigo, r.errores).toBe(0);
    expect(JSON.parse(r.salida)).toEqual(cuerpo);
    const r2 = await correr(['edicion', 'ED1']);
    expect(r2.codigo, r2.errores).toBe(0);
    expect(r2.llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/ediciones/ED1' });
  });
});

describe('editar_con_chat · POST /api/ediciones/:id/chat', () => {
  it('manda solo { texto }', async () => {
    const { api: a, llamadas } = api();
    await ejecutarHerramienta('editar_con_chat', { edicion_id: 'ED1', texto: '  quita la pausa del segundo 12  ' }, a);
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/ediciones/ED1/chat', cuerpo: { texto: 'quita la pausa del segundo 12' } });
  });

  it('sin texto no llama (no gasta la llamada a Claude)', async () => {
    const { api: a, llamadas } = api();
    await expect(ejecutarHerramienta('editar_con_chat', { edicion_id: 'ED1', texto: '   ' }, a)).rejects.toMatchObject({ codigo: 'falta_dato' });
    expect(llamadas).toHaveLength(0);
  });

  it('CLI: «mclips editar-chat ED1 "…"» manda el texto entero como un solo argumento', async () => {
    const r = await correr(['editar-chat', 'ED1', 'resalta los números en verde']);
    expect(r.codigo, r.errores).toBe(0);
    expect(r.llamadas[0].cuerpo).toEqual({ texto: 'resalta los números en verde' });
  });

  it('CLI: 429 tope_chat dice el tope, cuándo se reinicia y que cambiar-edicion no usa Claude', async () => {
    const r = await correr(['editar-chat', 'ED1', 'otra'], () => ({
      status: 429,
      cuerpo: { error: { codigo: 'tope_chat', mensaje: 'Has llegado al tope de mensajes de hoy.', tope: 40, reinicia_en: '2026-12-14T00:00:00.000+01:00' } },
    }));
    expect(r.codigo).toBe(1);
    expect(r.errores).toContain('Has llegado al tope de mensajes de hoy.');
    expect(r.errores).toContain('40');
    expect(r.errores).toContain('2026-12-14T00:00:00.000+01:00');
    expect(r.errores).toContain('mclips cambiar-edicion');
  });

  it('CLI --json: el 429 lleva tope y reinicia_en en el error', async () => {
    const r = await correr(['editar-chat', 'ED1', 'otra', '--json'], () => ({
      status: 429,
      cuerpo: { error: { codigo: 'tope_chat', mensaje: 'Tope.', tope: 40, reinicia_en: '2026-12-14T00:00:00.000+01:00' } },
    }));
    expect(r.salida).toBe('');
    expect(JSON.parse(r.errores)).toEqual({ error: { codigo: 'tope_chat', mensaje: 'Tope.', tope: 40, reinicia_en: '2026-12-14T00:00:00.000+01:00' } });
  });

  it('CLI: 409 chat_en_curso pide esperar; 409 sin_segmentos manda a elegir otra edición', async () => {
    const enCurso = await correr(['editar-chat', 'ED1', 'x'], () => ({ status: 409, cuerpo: { error: { codigo: 'chat_en_curso', mensaje: 'Claude ya está con otra petición.' } } }));
    expect(enCurso.codigo).toBe(1);
    expect(enCurso.errores).toContain('Claude ya está con otra petición.');
    expect(enCurso.errores).toMatch(/espera/i);
    const sinSeg = await correr(['editar-chat', 'ED1', 'x'], () => ({ status: 409, cuerpo: { error: { codigo: 'sin_segmentos', mensaje: 'Esta edición no tiene montaje.' } } }));
    expect(sinSeg.errores).toContain('Esta edición no tiene montaje.');
    expect(sinSeg.errores).toContain('mclips ediciones');
  });

  it('CLI: 409 edicion_en_curso dice el trabajo que hay que esperar', async () => {
    const r = await correr(['editar-chat', 'ED1', 'x'], () => ({
      status: 409,
      cuerpo: { error: { codigo: 'edicion_en_curso', mensaje: 'Este clip ya se está editando.', trabajo_id: 'T9' } },
    }));
    expect(r.errores).toContain('mclips trabajo T9');
  });

  it('CLI: 422 cambio_invalido enseña cada motivo con su cambio', async () => {
    const r = await correr(['editar-chat', 'ED1', 'x'], () => ({
      status: 422,
      cuerpo: {
        error: {
          codigo: 'cambio_invalido',
          mensaje: 'Claude propuso un cambio que no vale.',
          mensaje_en: 'Invalid change.',
          motivos: [
            { indice: 0, motivo: 'La palabra «hola» no está en el vídeo.' },
            { indice: -1, motivo: 'El Reel quedaría por debajo de 8 s.' },
          ],
        },
      },
    }));
    expect(r.codigo).toBe(1);
    expect(r.errores).toContain('Claude propuso un cambio que no vale.');
    expect(r.errores).toContain('cambio 1: La palabra «hola» no está en el vídeo.');
    expect(r.errores).toContain('en conjunto: El Reel quedaría por debajo de 8 s.');
  });
});

describe('cambiar_edicion · POST /api/ediciones/:id/cambios', () => {
  it('MCP: la lista viaja tal cual en { cambios }', async () => {
    const { api: a, llamadas } = api();
    await ejecutarHerramienta('cambiar_edicion', { edicion_id: 'ED1', cambios: CAMBIOS }, a);
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/api/ediciones/ED1/cambios', cuerpo: { cambios: CAMBIOS } });
  });

  it('CLI: --cambios lee el JSON y manda la lista', async () => {
    const r = await correr(['cambiar-edicion', 'ED1', '--cambios', JSON.stringify(CAMBIOS)]);
    expect(r.codigo, r.errores).toBe(0);
    expect(r.llamadas[0].cuerpo).toEqual({ cambios: CAMBIOS });
  });

  const MALOS: [string, unknown][] = [
    ['no es JSON', '[{op:'],
    ['un objeto, no una lista', '{"op":"poner"}'],
    ['lista vacía', '[]'],
    ['más de 20', JSON.stringify(Array.from({ length: 21 }, () => ({ op: 'poner', clave: 'velocidad', valor: 1.1 })))],
    ['un elemento que no es objeto', '[1]'],
    ['MCP: un texto suelto', 'hola'],
    ['MCP: un número', 7],
  ];
  for (const [que, cambios] of MALOS) {
    it(`${que}: error de uso y no llama`, async () => {
      const { api: a, llamadas } = api();
      await expect(ejecutarHerramienta('cambiar_edicion', { edicion_id: 'ED1', cambios }, a)).rejects.toMatchObject({ codigo: 'dato_malo' });
      expect(llamadas).toHaveLength(0);
    });
  }

  it('20 cambios sí valen', async () => {
    const { api: a, llamadas } = api();
    const veinte = Array.from({ length: 20 }, () => ({ op: 'poner', clave: 'velocidad', valor: 1.1 }));
    await ejecutarHerramienta('cambiar_edicion', { edicion_id: 'ED1', cambios: veinte }, a);
    expect((llamadas[0].cuerpo as { cambios: unknown[] }).cambios).toHaveLength(20);
  });

  it('CLI: un JSON malo sale con 2, dice dónde va y no llama', async () => {
    const r = await correr(['cambiar-edicion', 'ED1', '--cambios', '{nada']);
    expect(r.codigo).toBe(2);
    expect(r.errores).toMatch(/--cambios/);
    expect(r.llamadas).toHaveLength(0);
  });

  it('CLI: 422 cambio_invalido enseña los motivos; 200 sin_cambios sale tal cual', async () => {
    const r = await correr(['cambiar-edicion', 'ED1', '--cambios', JSON.stringify(CAMBIOS)], () => ({
      status: 422,
      cuerpo: { error: { codigo: 'cambio_invalido', mensaje: 'Un cambio no vale.', motivos: [{ indice: 1, motivo: 'El tramo sale del Reel.' }] } },
    }));
    expect(r.codigo).toBe(1);
    expect(r.errores).toContain('cambio 2: El tramo sale del Reel.');
    const sin = await correr(['cambiar-edicion', 'ED1', '--cambios', JSON.stringify(CAMBIOS)], () => ({ cuerpo: { sin_cambios: true } }));
    expect(sin.codigo).toBe(0);
    expect(sin.salida).toContain('sin_cambios: true');
  });
});

describe('MCP · Versiones v2', () => {
  it('aparecen en tools/list; cambios es una lista de objetos', async () => {
    const { cliente } = await conectar();
    const { tools } = await cliente.listTools();
    const t = (n: string) => tools.find((x) => x.name === n)!;
    for (const n of NOMBRES) expect(t(n), n).toBeTruthy();
    expect(t('cambiar_edicion').inputSchema.properties?.cambios).toMatchObject({ type: 'array', items: { type: 'object' } });
    expect(t('editar_con_chat').description).toMatch(/tope diario/);
  });

  it('cada llamada va a su ruta como claude_mcp', async () => {
    const { cliente, llamadas } = await conectar();
    for (const [name, args] of [
      ['ver_galeria', { estado: 'todos' }],
      ['listar_ediciones', { clip_id: 'C1' }],
      ['ver_edicion', { edicion_id: 'ED1' }],
      ['editar_con_chat', { edicion_id: 'ED1', texto: 'más rápido' }],
      ['cambiar_edicion', { edicion_id: 'ED1', cambios: CAMBIOS }],
    ] as const) {
      const r = await cliente.callTool({ name, arguments: args });
      expect(r.isError, `${name}: ${texto(r)}`).toBeFalsy();
    }
    expect(llamadas.map((l) => [`${l.metodo} ${l.ruta}`, l.cabeceras['x-mclips-quien']])).toEqual([
      ['GET /api/galeria', 'claude_mcp'],
      ['GET /api/clips/C1/ediciones', 'claude_mcp'],
      ['GET /api/ediciones/ED1', 'claude_mcp'],
      ['POST /api/ediciones/ED1/chat', 'claude_mcp'],
      ['POST /api/ediciones/ED1/cambios', 'claude_mcp'],
    ]);
  });

  it('el 429 y el 422 llegan a Claude con reinicia_en y los motivos', async () => {
    const tope = await conectar(() => ({ status: 429, cuerpo: { error: { codigo: 'tope_chat', mensaje: 'Tope.', tope: 40, reinicia_en: '2026-12-14T00:00:00.000+01:00' } } }));
    const r = await tope.cliente.callTool({ name: 'editar_con_chat', arguments: { edicion_id: 'ED1', texto: 'x' } });
    expect(r.isError).toBe(true);
    expect(texto(r)).toContain('código: tope_chat');
    expect(texto(r)).toContain('reinicia_en: 2026-12-14T00:00:00.000+01:00');
    const malo = await conectar(() => ({ status: 422, cuerpo: { error: { codigo: 'cambio_invalido', mensaje: 'No vale.', motivos: [{ indice: 0, motivo: 'Falta la palabra.' }] } } }));
    const r2 = await malo.cliente.callTool({ name: 'cambiar_edicion', arguments: { edicion_id: 'ED1', cambios: CAMBIOS } });
    expect(r2.isError).toBe(true);
    expect(texto(r2)).toContain('cambio 1: Falta la palabra.');
  });
});
