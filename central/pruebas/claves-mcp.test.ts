// F6 · claves de Claude (CLI y MCP remoto) en el central: crear_clave_mcp, revocar_clave_mcp y usar_clave_mcp.
// La clave se enseña una vez; en la base solo su hash. Solo el superadmin las crea, las ve y las revoca.
import { afterAll, describe, expect, it } from 'vitest';
import { clienteServicio, entrarComo } from './ayuda.ts';

const NAVARRO = '00000000-0000-4000-a000-000000000003';
const creadas: string[] = [];

async function crear(permisos: string[], dias: number | null = null, nombre = `prueba ${Date.now()}`) {
  const sb = await entrarComo('fernando@prueba.local');
  const { data, error } = await sb.rpc('crear_clave_mcp', { persona: NAVARRO, nombre, permisos, dias });
  if (error) throw new Error(error.message);
  const clave = data as string;
  const { data: fila } = await clienteServicio().from('clave_mcp').select('id').eq('nombre', nombre).single();
  creadas.push(fila!.id);
  return { clave, id: fila!.id as string, nombre };
}

afterAll(async () => {
  if (creadas.length) await clienteServicio().from('clave_mcp').delete().in('id', creadas);
});

describe('crear_clave_mcp', () => {
  it('el superadmin crea una clave mc_live_ para navarro; la base guarda el hash y los 4 últimos', async () => {
    const { clave, id } = await crear(['leer_metricas'], 30);
    expect(clave).toMatch(/^mc_live_[A-Za-z0-9]{40,}$/);
    const { data } = await clienteServicio().from('clave_mcp').select('*').eq('id', id).single();
    expect(data!.persona_id).toBe(NAVARRO);
    expect(data!.permisos).toEqual(['leer_metricas']);
    expect(data!.hash).not.toContain(clave.slice(8));
    expect(data!.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(data!.final).toBe(clave.slice(-4));
    const dias = (new Date(data!.caduca_en).getTime() - Date.now()) / 86_400_000;
    expect(dias).toBeGreaterThan(29.9);
    expect(dias).toBeLessThan(30.1);
    expect(data!.revocada_en).toBeNull();
  });

  it('sin días, no caduca nunca', async () => {
    const { id } = await crear(['leer_metricas', 'ver_logs']);
    const { data } = await clienteServicio().from('clave_mcp').select('caduca_en').eq('id', id).single();
    expect(data!.caduca_en).toBeNull();
  });

  it('el superadmin ve la lista pero nunca el hash', async () => {
    const { id } = await crear(['leer_clippers']);
    const sb = await entrarComo('fernando@prueba.local');
    const lista = await sb.from('clave_mcp').select('id, nombre, final, permisos').eq('id', id);
    expect(lista.error).toBeNull();
    expect(lista.data).toHaveLength(1);
    const hash = await sb.from('clave_mcp').select('hash').eq('id', id);
    expect(hash.error?.code).toBe('42501');
  });

  it('un admin no puede crear claves (42501) ni ver las que hay', async () => {
    await crear(['leer_metricas']);
    const sb = await entrarComo('luis@prueba.local');
    const r = await sb.rpc('crear_clave_mcp', { persona: NAVARRO, nombre: 'no', permisos: ['leer_metricas'], dias: null });
    expect(r.error?.code).toBe('42501');
    const lista = await sb.from('clave_mcp').select('id');
    expect(lista.data).toEqual([]);
  });

  it('permiso desconocido, lista vacía o nombre vacío: 22023', async () => {
    const sb = await entrarComo('fernando@prueba.local');
    for (const [nombre, permisos] of [['x', ['borrar_todo']], ['x', []], ['  ', ['leer_metricas']]] as const) {
      const r = await sb.rpc('crear_clave_mcp', { persona: NAVARRO, nombre, permisos, dias: null });
      expect(r.error?.code).toBe('22023');
    }
  });

  it('nadie escribe en clave_mcp a mano (ni el superadmin)', async () => {
    const sb = await entrarComo('fernando@prueba.local');
    const r = await sb.from('clave_mcp').insert({ persona_id: NAVARRO, nombre: 'a mano', hash: 'x', final: 'xxxx', permisos: ['ver_logs'] });
    expect(r.error).not.toBeNull();
  });
});

describe('revocar_clave_mcp', () => {
  it('el superadmin la revoca; un admin no', async () => {
    const { id } = await crear(['leer_metricas']);
    const luis = await entrarComo('luis@prueba.local');
    expect((await luis.rpc('revocar_clave_mcp', { id })).error?.code).toBe('42501');
    const fernando = await entrarComo('fernando@prueba.local');
    expect((await fernando.rpc('revocar_clave_mcp', { id })).error).toBeNull();
    const { data } = await clienteServicio().from('clave_mcp').select('revocada_en').eq('id', id).single();
    expect(data!.revocada_en).not.toBeNull();
  });

  it('una clave que no existe: P0002', async () => {
    const fernando = await entrarComo('fernando@prueba.local');
    expect((await fernando.rpc('revocar_clave_mcp', { id: 'NOEXISTE' })).error?.code).toBe('P0002');
  });
});

describe('usar_clave_mcp (solo service_role, la llama la función mcp)', () => {
  it('una persona con sesión no puede llamarla', async () => {
    const { clave } = await crear(['leer_metricas']);
    const sb = await entrarComo('fernando@prueba.local');
    const r = await sb.rpc('usar_clave_mcp', { clave });
    expect(r.error).not.toBeNull();
  });

  it('activa: devuelve persona, nombre y permisos y anota el último uso', async () => {
    const { clave, id, nombre } = await crear(['leer_metricas'], 90);
    const r = await clienteServicio().rpc('usar_clave_mcp', { clave });
    expect(r.error).toBeNull();
    expect(r.data).toMatchObject({ id, persona_id: NAVARRO, nombre, permisos: ['leer_metricas'], estado: 'activa', usos_minuto: 1 });
    const { data } = await clienteServicio().from('clave_mcp').select('ultimo_uso').eq('id', id).single();
    expect(data!.ultimo_uso).not.toBeNull();
  });

  it('desconocida: null', async () => {
    const r = await clienteServicio().rpc('usar_clave_mcp', { clave: 'mc_live_noexiste' });
    expect(r.error).toBeNull();
    expect(r.data).toBeNull();
  });

  it('revocada o caducada: lo dice y no cuenta el uso', async () => {
    const revocada = await crear(['leer_metricas']);
    await (await entrarComo('fernando@prueba.local')).rpc('revocar_clave_mcp', { id: revocada.id });
    const r1 = await clienteServicio().rpc('usar_clave_mcp', { clave: revocada.clave });
    expect(r1.data).toMatchObject({ estado: 'revocada', nombre: revocada.nombre });

    const caducada = await crear(['leer_metricas'], 30);
    await clienteServicio().from('clave_mcp').update({ caduca_en: new Date(Date.now() - 1000).toISOString() }).eq('id', caducada.id);
    const r2 = await clienteServicio().rpc('usar_clave_mcp', { clave: caducada.clave });
    expect(r2.data).toMatchObject({ estado: 'caducada' });
    const { data } = await clienteServicio().from('clave_mcp').select('ultimo_uso').eq('id', caducada.id).single();
    expect(data!.ultimo_uso).toBeNull();
  });

  it('cuenta los usos del minuto: la llamada 61 lleva usos_minuto 61', async () => {
    const { clave } = await crear(['leer_metricas']);
    let ultimo: { usos_minuto: number } | null = null;
    for (let i = 0; i < 61; i++) ultimo = (await clienteServicio().rpc('usar_clave_mcp', { clave })).data;
    expect(ultimo!.usos_minuto).toBe(61);
  });
});
