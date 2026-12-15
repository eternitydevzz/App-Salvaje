// MCP de punta a punta, como lo lanza Claude Code: `node cli/mcp.ts` por stdio, JSON-RPC línea a línea,
// contra una API falsa que escucha en 127.0.0.1 (un puerto libre entre 4400 y 4499; nunca sale a internet).
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CLAVE_PRUEBA } from './api-falsa.ts';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const MCP = path.resolve(AQUI, '../mcp.ts');
const CONTRATO = readFileSync(path.resolve(AQUI, '../../specs/001-maestria-clips-v1/contracts/mcp-y-cli.md'), 'utf8');

interface Peticion {
  metodo: string;
  ruta: string;
  query: Record<string, string>;
  cabeceras: Record<string, string | string[] | undefined>;
  cuerpo: unknown;
}

// ---------- API falsa por HTTP ----------
const peticiones: Peticion[] = [];
let responder: (p: Peticion) => { status?: number; cuerpo: unknown } = () => ({ cuerpo: { ok: true } });
let servidor: Server;
let base = '';

async function escucharEnLibre(s: Server): Promise<number> {
  for (let p = 4400; p <= 4499; p++) {
    const ok = await new Promise<boolean>((resolve) => {
      s.once('error', () => resolve(false));
      s.listen(p, '127.0.0.1', () => resolve(true));
    });
    if (ok) return p;
  }
  throw new Error('No hay ningún puerto libre entre 4400 y 4499.');
}

// ---------- Cliente JSON-RPC mínimo (lo que hace Claude Code) ----------
class ClienteStdio {
  private hijo: ChildProcessWithoutNullStreams;
  private resto = '';
  private siguiente = 1;
  private esperando = new Map<number, (m: any) => void>();
  /** Todo lo que el servidor ha escrito, para comprobar que la clave nunca sale. */
  salidaCruda = '';
  errores = '';
  codigoSalida: Promise<number | null>;

  constructor(env: Record<string, string>) {
    this.hijo = spawn(process.execPath, [MCP], { env: { PATH: process.env.PATH ?? '', ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
    this.codigoSalida = new Promise((r) => this.hijo.on('exit', (c) => r(c)));
    this.hijo.stderr.on('data', (d) => (this.errores += d));
    this.hijo.stdout.on('data', (d: Buffer) => {
      this.salidaCruda += d;
      this.resto += d;
      let i: number;
      while ((i = this.resto.indexOf('\n')) >= 0) {
        const linea = this.resto.slice(0, i).trim();
        this.resto = this.resto.slice(i + 1);
        if (!linea) continue;
        const m = JSON.parse(linea);
        if (typeof m.id === 'number') this.esperando.get(m.id)?.(m);
      }
    });
  }

  pedir(method: string, params?: unknown): Promise<any> {
    const id = this.siguiente++;
    const r = new Promise((resolve) => this.esperando.set(id, resolve));
    this.hijo.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) })}\n`);
    return r;
  }

  avisar(method: string) {
    this.hijo.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method })}\n`);
  }

  cerrar() {
    this.hijo.stdin.end();
    this.hijo.kill();
  }
}

let cliente: ClienteStdio;
const llamar = (name: string, args: Record<string, unknown>) => cliente.pedir('tools/call', { name, arguments: args });
const textoDe = (r: any): string => r.result?.content?.[0]?.text ?? '';

beforeAll(async () => {
  servidor = createServer((req, res) => {
    let datos = '';
    req.on('data', (d) => (datos += d));
    req.on('end', () => {
      const p: Peticion = { metodo: req.method ?? '', ruta: new URL(req.url ?? '/', 'http://x').pathname, query: Object.fromEntries(new URL(req.url ?? '/', 'http://x').searchParams), cabeceras: req.headers, cuerpo: datos ? JSON.parse(datos) : null };
      peticiones.push(p);
      const r = responder(p);
      res.writeHead(r.status ?? 200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(r.cuerpo));
    });
  });
  base = `http://127.0.0.1:${await escucharEnLibre(servidor)}`;
  cliente = new ClienteStdio({ MCLIPS_CLAVE: CLAVE_PRUEBA, MCLIPS_URL: base });
  const ini = await cliente.pedir('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude-code', version: '0.0.0' } });
  expect(ini.result.serverInfo.name).toBe('maestria-clips');
  expect(ini.result.capabilities.tools).toBeDefined();
  cliente.avisar('notifications/initialized');
}, 20_000);

afterAll(async () => {
  cliente?.cerrar();
  await new Promise((r) => servidor?.close(r));
});

describe('MCP por stdio, de punta a punta (como Claude Code)', () => {
  it('tools/list: los mismos nombres que la tabla de mcp-y-cli.md y los campos nuevos en el esquema', async () => {
    const r = await cliente.pedir('tools/list');
    const herramientas = r.result.tools as { name: string; inputSchema: { properties: Record<string, { type: string }>; required?: string[] } }[];
    const enContrato = [...new Set([...CONTRATO.matchAll(/^\|\s*`([a-z_]+)`(?:\s*\(cambia\))?\s*\|\s*`mclips/gm)].map((m) => m[1]))];
    const esperadas = enContrato;
    expect(herramientas.map((h) => h.name).sort()).toEqual(esperadas.sort());
    for (const n of ['listar_competencia', 'listar_videos_competencia', 'listar_publicaciones']) expect(herramientas.map((h) => h.name)).toContain(n);
    const esquema = (n: string) => herramientas.find((h) => h.name === n)!.inputSchema;
    expect(esquema('editar_clip').properties.palabra.type).toBe('string');
    expect(esquema('editar_clip').required).toEqual(['clip_id', 'estilo_id']);
    expect(esquema('buscar_competencia').properties.confirmar_tope.type).toBe('boolean');
    expect(esquema('vista_previa_publicacion').properties.reintentar_id.type).toBe('string');
    expect(esquema('vista_previa_publicacion').properties.carrusel_id.type).toBe('string');
    expect(esquema('escribir_guion').properties.idioma.type).toBe('string');
    expect(esquema('publicar').required).toEqual(['token_confirmacion']);
  });

  it('tools/call correcto: llama a la ruta con la clave y quién, y devuelve el JSON de la app', async () => {
    peticiones.length = 0;
    responder = () => ({ status: 202, cuerpo: { trabajo_id: 'T1' } });
    const r = await llamar('editar_clip', { clip_id: 'C1', estilo_id: 'S1', palabra: "L'Oréal" });
    expect(r.result.isError).toBeFalsy();
    expect(JSON.parse(textoDe(r))).toEqual({ trabajo_id: 'T1' });
    expect(peticiones).toHaveLength(1);
    expect(peticiones[0]).toMatchObject({ metodo: 'POST', ruta: '/api/clips/C1/editar', cuerpo: { estilo_id: 'S1', palabra: "L'Oréal" } });
    expect(peticiones[0].cabeceras.authorization).toBe(`Bearer ${CLAVE_PRUEBA}`);
    expect(peticiones[0].cabeceras['x-mclips-quien']).toBe('claude_mcp');
  });

  it('tools/call de H17: listar_videos_competencia hace un GET con ?cuenta= y devuelve el JSON de la app', async () => {
    peticiones.length = 0;
    responder = () => ({ cuerpo: { videos: [{ id: 'VC1', veces_sobre_media: 3.2 }] } });
    const r = await llamar('listar_videos_competencia', { cuenta_id: 'CC1' });
    expect(r.result.isError).toBeFalsy();
    expect(JSON.parse(textoDe(r))).toEqual({ videos: [{ id: 'VC1', veces_sobre_media: 3.2 }] });
    expect(peticiones).toHaveLength(1);
    expect(peticiones[0]).toMatchObject({ metodo: 'GET', ruta: '/api/videos-competencia', query: { cuenta: 'CC1' }, cuerpo: null });
  });

  it('tools/call con error de la app: isError y el texto con código y campo (regla 6); la clave sale tapada', async () => {
    responder = () => ({
      status: 400,
      cuerpo: { error: { codigo: 'datos_invalidos', mensaje: `Escribe la palabra que la gente comentará (clave ${CLAVE_PRUEBA}).`, campo: 'palabra' } },
    });
    const r = await llamar('editar_clip', { clip_id: 'C1', estilo_id: 'S1' });
    expect(r.result.isError).toBe(true);
    expect(textoDe(r)).toContain('Escribe la palabra que la gente comentará');
    expect(textoDe(r)).toContain('(código: datos_invalidos; campo: palabra)');
    expect(textoDe(r)).not.toContain(CLAVE_PRUEBA);
  });

  it('herramienta inexistente: isError en español, sin llamar a la app y sin tumbar el servidor', async () => {
    peticiones.length = 0;
    const r = await llamar('borrar_todo', {});
    expect(r.result.isError).toBe(true);
    expect(textoDe(r)).toMatch(/No existe la herramienta «borrar_todo»/);
    expect(peticiones).toHaveLength(0);
    expect((await cliente.pedir('tools/list')).result.tools.length).toBeGreaterThan(30);
  });

  it('argumentos que no cumplen el esquema: isError, sin llamar a la app', async () => {
    peticiones.length = 0;
    const casos: [string, Record<string, unknown>, RegExp][] = [
      ['editar_clip', { estilo_id: 'S1' }, /clip_id/], // falta uno obligatorio
      ['editar_clip', { clip_id: 'C1', estilo_id: 'S1', palabra: 7 }, /palabra/], // tipo equivocado
      ['editar_clip', { clip_id: 'C1', estilo_id: 'S1', palabras: 'GUIA' }, /palabras/], // nombre mal escrito: no se ignora
      ['buscar_competencia', { usuario: 'rival', token_confirmacion: 'tok', confirmar_tope: 'quizas' }, /confirmar_tope/],
      ['escribir_guion', { estructura_id: 'E1', tema: 'T', idioma: 'klingon' }, /idioma/], // fuera del enum
    ];
    for (const [nombre, args, campo] of casos) {
      const r = await llamar(nombre, args);
      expect(r.result.isError, `${nombre} ${JSON.stringify(args)}`).toBe(true);
      expect(textoDe(r), `${nombre} ${JSON.stringify(args)}`).toMatch(campo);
    }
    expect(peticiones).toHaveLength(0);
  });

  it('la clave nunca ha salido por stdout ni por stderr', () => {
    expect(cliente.salidaCruda.length).toBeGreaterThan(0);
    expect(cliente.salidaCruda + cliente.errores).not.toContain(CLAVE_PRUEBA);
  });
});

describe('MCP por stdio sin clave', () => {
  it('no arranca: sale con 1 y el aviso por stderr remite a Sistema; stdout limpio', async () => {
    const sin = new ClienteStdio({ MCLIPS_URL: 'http://127.0.0.1:4400' });
    const codigo = await sin.codigoSalida;
    expect(codigo).toBe(1);
    expect(sin.errores).toMatch(/Sistema → Claves de mclips y del MCP/);
    expect(sin.salidaCruda).toBe('');
  }, 15_000);
});
