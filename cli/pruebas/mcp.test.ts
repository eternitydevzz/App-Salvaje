import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { crearServidorMcp } from '../src/servidor-mcp.ts';
import { crearApi } from '../src/api.ts';
import { HERRAMIENTAS } from '../src/herramientas.ts';
import { apiFalsa, CLAVE_PRUEBA } from './api-falsa.ts';

async function conectar(responder?: Parameters<typeof apiFalsa>[0]) {
  const f = apiFalsa(responder);
  const api = crearApi({ base: 'http://127.0.0.1:4317', clave: CLAVE_PRUEBA, quien: 'claude_mcp', fetch: f.fetch });
  const servidor = crearServidorMcp(api);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const cliente = new Client({ name: 'prueba', version: '0.0.0' });
  await Promise.all([servidor.connect(a), cliente.connect(b)]);
  return { cliente, llamadas: f.llamadas };
}

const texto = (r: unknown) => (((r as { content?: { type: string; text: string }[] }).content ?? [])[0]?.text ?? '');

describe('MCP stdio · herramientas', () => {
  it('expone exactamente las herramientas del contrato (las mismas que mclips)', async () => {
    const { cliente } = await conectar();
    const { tools } = await cliente.listTools();
    expect(tools.map((t) => t.name)).toEqual(HERRAMIENTAS.map((h) => h.nombre));
  });

  it('publicar exige token_confirmacion en su esquema y lo explica', async () => {
    const { cliente } = await conectar();
    const { tools } = await cliente.listTools();
    const publicar = tools.find((t) => t.name === 'publicar')!;
    expect(publicar.inputSchema.required).toEqual(['token_confirmacion']);
    expect(publicar.description).toMatch(/vista_previa_publicacion/);
  });

  it('ver_marca llama a GET /api/marca como claude_mcp', async () => {
    const { cliente, llamadas } = await conectar(() => ({ cuerpo: { nombre: 'Mi marca' } }));
    const r = await cliente.callTool({ name: 'ver_marca', arguments: {} });
    expect(r.isError).toBeFalsy();
    expect(JSON.parse(texto(r))).toEqual({ nombre: 'Mi marca' });
    expect(llamadas[0]).toMatchObject({ metodo: 'GET', ruta: '/api/marca', cabeceras: { 'x-mclips-quien': 'claude_mcp' } });
  });
});

describe('MCP · publicar sin token es rechazado', () => {
  for (const args of [{}, { token_confirmacion: '' }, { confirmar: true }]) {
    it(`rechaza ${JSON.stringify(args)} sin llamar a la API`, async () => {
      const { cliente, llamadas } = await conectar();
      const r = await cliente.callTool({ name: 'publicar', arguments: args });
      expect(r.isError).toBe(true);
      expect(texto(r)).toMatch(/vista previa/i);
      expect(llamadas).toHaveLength(0);
    });
  }

  it('con token publica una sola vez', async () => {
    const { cliente, llamadas } = await conectar();
    const r = await cliente.callTool({ name: 'publicar', arguments: { token_confirmacion: 'tok-1' } });
    expect(r.isError).toBeFalsy();
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0]).toMatchObject({ ruta: '/api/publicaciones', cuerpo: { confirmar: true, token_confirmacion: 'tok-1' } });
  });

  it('una herramienta que no existe da error, no se cae', async () => {
    const { cliente } = await conectar();
    const r = await cliente.callTool({ name: 'leer_claves', arguments: {} });
    expect(r.isError).toBe(true);
  });
});

describe('MCP · arranque real por stdio', () => {
  it('«node cli/mcp.ts» responde a initialize y lista todas las herramientas (sin llamar a la API)', async () => {
    const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
    const { fileURLToPath } = await import('node:url');
    const ruta = fileURLToPath(new URL('../mcp.ts', import.meta.url));
    const transporte = new StdioClientTransport({
      command: process.execPath,
      args: [ruta],
      env: { PATH: process.env.PATH ?? '', MCLIPS_CLAVE: CLAVE_PRUEBA, MCLIPS_URL: 'http://127.0.0.1:4317' },
      stderr: 'pipe',
    });
    const cliente = new Client({ name: 'prueba-stdio', version: '0.0.0' });
    await cliente.connect(transporte);
    const { tools } = await cliente.listTools();
    expect(tools.map((t) => t.name)).toEqual(HERRAMIENTAS.map((h) => h.nombre));
    await cliente.close();
  }, 20000);
});

describe('MCP · limpiar lo publicado sin token es rechazado', () => {
  it('limpiar_publicado exige token_confirmacion en su esquema', async () => {
    const { cliente } = await conectar();
    const { tools } = await cliente.listTools();
    expect(tools.find((t) => t.name === 'limpiar_publicado')!.inputSchema.required).toEqual(['token_confirmacion']);
  });

  for (const args of [{}, { token_confirmacion: '' }, { confirmar: true }]) {
    it(`rechaza ${JSON.stringify(args)} sin llamar a la API`, async () => {
      const { cliente, llamadas } = await conectar();
      const r = await cliente.callTool({ name: 'limpiar_publicado', arguments: args });
      expect(r.isError).toBe(true);
      expect(texto(r)).toMatch(/vista previa/i);
      expect(llamadas).toHaveLength(0);
    });
  }

  it('vista_previa_limpieza y luego limpiar_publicado con el token, como claude_mcp', async () => {
    const { cliente, llamadas } = await conectar((l) => ({ cuerpo: l.ruta.endsWith('vista-previa') ? { que_pasara: 'x', token_confirmacion: 'tok-m' } : { borrados: 1 } }));
    const v = await cliente.callTool({ name: 'vista_previa_limpieza', arguments: {} });
    const token = JSON.parse(texto(v)).token_confirmacion;
    const r = await cliente.callTool({ name: 'limpiar_publicado', arguments: { token_confirmacion: token } });
    expect(r.isError).toBeFalsy();
    expect(llamadas.map((l) => `${l.metodo} ${l.ruta}`)).toEqual(['POST /api/sistema/limpiar/vista-previa', 'POST /api/sistema/limpiar']);
    expect(llamadas[1]).toMatchObject({ cuerpo: { confirmar: true, token_confirmacion: 'tok-m' }, cabeceras: { 'x-mclips-quien': 'claude_mcp' } });
  });
});

describe('MCP · sin conexión (FR-045)', () => {
  it('un 503 sin_conexion de la app es un error de la herramienta con el mensaje y el código', async () => {
    const { cliente } = await conectar(() => ({ status: 503, cuerpo: { error: { codigo: 'sin_conexion', mensaje: 'Sin conexión a internet: no se pudo conectar con Claude. Revisa la conexión y pulsa Reintentar.' } } }));
    const r = await cliente.callTool({ name: 'escribir_guion', arguments: { estructura_id: 'E1', tema: 'T' } });
    expect(r.isError).toBe(true);
    expect(texto(r)).toMatch(/^Sin conexión a internet: no se pudo conectar con Claude\./);
    expect(texto(r)).toMatch(/código: sin_conexion/);
  });
});

describe('MCP · H45: el clip ya se está editando', () => {
  it('el error dice el código y el trabajo en curso, para seguirlo con ver_trabajo', async () => {
    const { cliente } = await conectar(() => ({ status: 409, cuerpo: { error: { codigo: 'edicion_en_curso', mensaje: 'Este clip ya se está editando. Espera a que acabe.', trabajo_id: 'T9' } } }));
    const r = await cliente.callTool({ name: 'editar_clip', arguments: { clip_id: 'C1', estilo_id: 'S1' } });
    expect(r.isError).toBe(true);
    expect(texto(r)).toMatch(/^Este clip ya se está editando\./);
    expect(texto(r)).toContain('(código: edicion_en_curso; trabajo: T9)');
  });
});

describe('MCP · H17: competencia, vídeos y publicaciones (solo leen)', () => {
  it('aparecen en tools/list con su esquema', async () => {
    const { cliente } = await conectar();
    const { tools } = await cliente.listTools();
    const t = (n: string) => tools.find((x) => x.name === n)!;
    expect(t('listar_competencia').inputSchema.properties ?? {}).toEqual({});
    expect(t('listar_publicaciones').inputSchema.properties ?? {}).toEqual({});
    expect(Object.keys(t('listar_videos_competencia').inputSchema.properties ?? {})).toEqual(['cuenta_id']);
    for (const n of ['listar_competencia', 'listar_videos_competencia', 'listar_publicaciones']) expect(t(n).inputSchema.required ?? []).toEqual([]);
  });

  it('cada llamada es un GET a su ruta como claude_mcp', async () => {
    const { cliente, llamadas } = await conectar(() => ({ cuerpo: { videos: [] } }));
    for (const [name, args] of [
      ['listar_competencia', {}],
      ['listar_videos_competencia', { cuenta_id: 'CC1' }],
      ['listar_publicaciones', {}],
    ] as const) {
      const r = await cliente.callTool({ name, arguments: args });
      expect(r.isError, name).toBeFalsy();
    }
    expect(llamadas.map((l) => [`${l.metodo} ${l.ruta}`, l.query, l.cabeceras['x-mclips-quien']])).toEqual([
      ['GET /api/competencia', {}, 'claude_mcp'],
      ['GET /api/videos-competencia', { cuenta: 'CC1' }, 'claude_mcp'],
      ['GET /api/publicaciones', {}, 'claude_mcp'],
    ]);
  });

  it('un campo de más no se ignora: isError y sin llamar', async () => {
    const { cliente, llamadas } = await conectar();
    const r = await cliente.callTool({ name: 'listar_publicaciones', arguments: { borrar: true } });
    expect(r.isError).toBe(true);
    expect(llamadas).toHaveLength(0);
  });
});
