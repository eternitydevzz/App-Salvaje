// Prueba de contrato CLI ↔ app: el `mclips` de verdad contra la app de verdad (next start, simulada, datos temporales).
// Cada prueba depende de rutas de la app que hace el subagente 1. Mientras falten, queda PENDIENTE (skip) con el
// motivo en el nombre; se pone en marcha sola en cuanto existan. Nada aquí se da por bueno sin la app real.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { arrancarApp, DESPLAZAMIENTO_CONTRATO, motivoSinApp, rutasQueFaltan, type AppArrancada } from './arnes-app.ts';

const sinApp = motivoSinApp();

/** it() que queda pendiente si falta la app compilada o alguna de sus rutas, y dice por qué. */
function conRutas(rutas: string[], nombre: string, fn: () => Promise<void> | void, timeout = 30_000) {
  const faltan = rutasQueFaltan(...rutas);
  const motivo = sinApp ?? (faltan.length ? `faltan en la app: ${faltan.map((r) => `/api/${r}`).join(', ')}` : null);
  if (motivo) it.skip(`${nombre} [PENDIENTE: ${motivo}]`, fn);
  else it(nombre, fn, timeout);
}

// Todas necesitan la clave de CLI: sin /api/claves-cli, mclips no puede autenticarse (Authorization: Bearer).
const BASE = ['claves-cli'];
const necesitaArranque = !sinApp && !rutasQueFaltan(...BASE).length;

let app: AppArrancada;

describe('Contrato CLI ↔ app (mclips contra next start con MCLIPS_SIMULAR=1)', () => {
  beforeAll(async () => {
    if (necesitaArranque) app = await arrancarApp(DESPLAZAMIENTO_CONTRATO['contrato-app']);
  }, 120_000);
  afterAll(() => app?.parar());

  conRutas([...BASE, 'marca'], 'mclips marca ver --json devuelve la marca', () => {
    const r = app.mclips(['marca', 'ver', '--json']);
    expect(r.codigo, r.errores).toBe(0);
    expect(JSON.parse(r.salida)).toHaveProperty('nombre');
  });

  // La app apunta en `actividad` las llamadas que cambian datos (POST/PUT/PATCH/DELETE), no las lecturas.
  conRutas([...BASE, 'actividad', 'publicaciones'], 'una llamada de mclips que cambia datos queda en actividad con quien = claude_cli', async () => {
    app.mclips(['publicar', '--confirmar', 'token-inventado-del-arnes']);
    const r = app.mclips(['actividad', '--json']);
    expect(r.codigo, r.errores).toBe(0);
    const lista = JSON.parse(r.salida).actividad as { quien: string }[];
    expect(lista.some((a) => a.quien === 'claude_cli')).toBe(true);
  });

  conRutas([...BASE, 'errores'], 'mclips errores --json devuelve la lista envuelta', () => {
    const r = app.mclips(['errores', '--json']);
    expect(r.codigo, r.errores).toBe(0);
    expect(Array.isArray(JSON.parse(r.salida).errores)).toBe(true);
  });

  conRutas([...BASE, 'marca'], 'una clave de CLI falsa es rechazada con un mensaje en español', () => {
    const r = app.mclips(['marca', 'ver'], { MCLIPS_CLAVE: 'clave-falsa-del-arnes' });
    expect(r.codigo).toBe(1);
    expect(r.errores.trim().length).toBeGreaterThan(0);
  });

  conRutas([...BASE, 'publicaciones'], 'publicar con un token inventado lo rechaza la app (no publica)', () => {
    const r = app.mclips(['publicar', '--confirmar', 'token-inventado-del-arnes']);
    expect(r.codigo).toBe(1);
    expect(r.errores).not.toMatch(/Error inesperado/);
  });

  conRutas(
    [...BASE, 'publicaciones', 'publicaciones/vista-previa', 'cuentas'],
    'vista previa + token: la vista previa da un token y solo con él se publica (Zernio simulado)',
    async () => {
      // Necesita una cuenta y una versión en la base: las crea la app (pendiente de definir cómo sembrarlas en simulación).
      const cuentas = await app.pedir('GET', '/api/cuentas', undefined, { cookie: app.cookie });
      const cuenta = cuentas.datos?.cuentas?.[0]?.id;
      expect(cuenta, 'la app simulada no trae ninguna cuenta propia para probar').toBeTruthy();
      const v = app.mclips(['publicar', '--vista-previa', '--version', 'VERSION_SIMULADA', '--cuenta', cuenta, '--json']);
      expect(v.codigo, v.errores).toBe(0);
      const token = JSON.parse(v.salida).token_confirmacion as string;
      expect(token).toBeTruthy();
      const p = app.mclips(['publicar', '--confirmar', token, '--json']);
      expect(p.codigo, p.errores).toBe(0);
    },
  );

  conRutas([...BASE, 'competencia'], 'competencia buscar de una cuenta que no está: error y sin gastar', () => {
    const r = app.mclips(['competencia', 'buscar', 'cuenta-que-no-existe']);
    expect(r.codigo).toBe(1);
    expect(r.errores).toMatch(/no está en tu competencia/);
  });

  conRutas([...BASE, 'trabajos', 'clips/[id]/versiones'], 'una tarea larga devuelve trabajo_id y aparece en /api/trabajos', async () => {
    const r = app.mclips(['versiones', 'CLIP_SIMULADO', '--json']);
    expect(r.codigo, r.errores).toBe(0);
    const { trabajo_id } = JSON.parse(r.salida) as { trabajo_id: string };
    expect(trabajo_id).toBeTruthy();
    const t = await app.pedir('GET', '/api/trabajos', undefined, { cookie: app.cookie });
    expect(JSON.stringify(t.datos)).toContain(trabajo_id);
  });

  conRutas([...BASE, 'clips/[id]/paginas'], 'FR-043: paginas listar y buscar de un clip que no existe dan el 404 de la app, en español', () => {
    for (const orden of ['listar', 'buscar']) {
      const r = app.mclips(['paginas', orden, 'CLIP_QUE_NO_EXISTE']);
      expect(r.codigo, orden).toBe(1);
      expect(r.errores, orden).toMatch(/No existe ese clip/);
    }
  });
});
