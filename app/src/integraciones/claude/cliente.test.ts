import { describe, expect, it } from 'vitest';
import { comprobarClaude } from './cliente';
import { comprobarCodex } from '../codex/cliente';
import { ejecutorReal, type Ejecutor, type ResultadoEjecucion } from '../comun/ejecutor';
import claude from './grabadas/estado.json';
import codex from '../codex/grabadas/estado.json';

/** Ejecutor de mentira: responde según los argumentos y apunta qué se pidió. */
function ejecutorFalso(respuestas: Record<string, ResultadoEjecucion>) {
  const pedidos: string[] = [];
  const ejecutor: Ejecutor = async (programa, args) => {
    const clave = `${programa} ${args.join(' ')}`;
    pedidos.push(clave);
    return respuestas[clave] ?? { codigo: null, salida: '', fallo: 'no_instalado' };
  };
  return { ejecutor, pedidos };
}

describe('Claude · estado de la sesión sin gastar', () => {
  it('conectado: usa solo «claude --version» y «claude auth status --json»', async () => {
    const { ejecutor, pedidos } = ejecutorFalso({ 'claude --version': claude.version, 'claude auth status --json': claude.conectado });
    const r = await comprobarClaude({ ejecutor, simular: false });
    expect(r).toMatchObject({ servicio: 'claude', instalado: true, conectado: true, version: '2.1.337' });
    expect(pedidos).toEqual(['claude --version', 'claude auth status --json']);
    // Nada que pueda gastar: ni -p, ni prompts, ni login.
    for (const p of pedidos) expect(p).not.toMatch(/\s-p\b|--print|login|chat/);
  });

  it('desconectado: lo dice y explica cómo conectar', async () => {
    const { ejecutor } = ejecutorFalso({ 'claude --version': claude.version, 'claude auth status --json': claude.desconectado });
    const r = await comprobarClaude({ ejecutor, simular: false });
    expect(r.conectado).toBe(false);
    expect(r.instalado).toBe(true);
    expect(r.mensaje).toMatch(/no tiene sesión/i);
    expect(r.como_conectar).toContain('claude auth login');
  });

  it('no instalado: no pide el estado y lo explica', async () => {
    const { ejecutor, pedidos } = ejecutorFalso({});
    const r = await comprobarClaude({ ejecutor, simular: false });
    expect(r).toMatchObject({ instalado: false, conectado: false, version: null });
    expect(pedidos).toEqual(['claude --version']);
    expect(r.mensaje).toMatch(/no está instalado/i);
  });

  it('salida que no es JSON: no se inventa un «conectado»', async () => {
    const { ejecutor } = ejecutorFalso({ 'claude --version': claude.version, 'claude auth status --json': { codigo: 0, salida: 'loggedIn: yes' } });
    expect((await comprobarClaude({ ejecutor, simular: false })).conectado).toBe(false);
  });

  it('se queda colgado: tiempo agotado, no conectado', async () => {
    const { ejecutor } = ejecutorFalso({ 'claude --version': claude.version, 'claude auth status --json': { codigo: null, salida: '', fallo: 'tiempo' } });
    const r = await comprobarClaude({ ejecutor, simular: false });
    expect(r.conectado).toBe(false);
    expect(r.mensaje).toMatch(/no respondió/i);
  });

  it('modo simulado: responde con lo grabado y no ejecuta nada', async () => {
    const r = await comprobarClaude({ ejecutor: () => Promise.reject(new Error('no debe ejecutarse')) });
    expect(r).toMatchObject({ conectado: true, simulado: true });
  });
});

describe('Codex · estado de la sesión sin gastar', () => {
  it('conectado con «codex login status»', async () => {
    const { ejecutor, pedidos } = ejecutorFalso({ 'codex --version': codex.version, 'codex login status': codex.conectado });
    const r = await comprobarCodex({ ejecutor, simular: false });
    expect(r).toMatchObject({ servicio: 'codex', instalado: true, conectado: true, version: '0.158.0' });
    expect(pedidos).toEqual(['codex --version', 'codex login status']);
  });

  it('«Not logged in» cuenta como desconectado (aunque contenga «logged in»)', async () => {
    const { ejecutor } = ejecutorFalso({ 'codex --version': codex.version, 'codex login status': codex.desconectado });
    const r = await comprobarCodex({ ejecutor, simular: false });
    expect(r.conectado).toBe(false);
    expect(r.como_conectar).toContain('codex login');
  });

  it('avisa si la versión no es la probada (0.158.0), sin bloquear', async () => {
    const { ejecutor } = ejecutorFalso({ 'codex --version': { codigo: 0, salida: 'codex-cli 0.200.1' }, 'codex login status': codex.conectado });
    const r = await comprobarCodex({ ejecutor, simular: false });
    expect(r.conectado).toBe(true);
    expect(r.avisos.join(' ')).toMatch(/0\.158\.0/);
  });

  it('no instalado', async () => {
    const { ejecutor } = ejecutorFalso({});
    expect(await comprobarCodex({ ejecutor, simular: false })).toMatchObject({ instalado: false, conectado: false });
  });

  it('modo simulado', async () => {
    expect(await comprobarCodex({ ejecutor: () => Promise.reject(new Error('no')) })).toMatchObject({ conectado: true, simulado: true });
  });
});

describe('Ejecutor real (programas locales inofensivos)', () => {
  it('ejecuta sin shell y devuelve la salida', async () => {
    const r = await ejecutorReal(process.execPath, ['-e', 'process.stdout.write("hola")']);
    expect(r).toEqual({ codigo: 0, salida: 'hola', stdout: 'hola', stderr: '' });
  });

  it('un programa que no existe es «no_instalado»', async () => {
    const r = await ejecutorReal('programa-que-no-existe-mclips', ['--version']);
    expect(r.fallo).toBe('no_instalado');
  });

  it('corta lo que tarda demasiado', async () => {
    const r = await ejecutorReal(process.execPath, ['-e', 'setTimeout(()=>{}, 5000)'], { timeoutMs: 200 });
    expect(r.fallo).toBe('tiempo');
  });

  it('los argumentos no pasan por un shell (no se interpretan)', async () => {
    const r = await ejecutorReal(process.execPath, ['-e', 'process.stdout.write(process.argv[1])', '$(echo inyectado);x']);
    expect(r.salida).toBe('$(echo inyectado);x');
  });
});
