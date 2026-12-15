// F7 · estilos publicados en el central (V2-FR-060): tabla estilo_publicado y bucket de Storage «estilos».
// Global: solo superadmin. De cliente: superadmin, admin y director de ese cliente. Cada uno ve los globales y los
// de sus clientes; el Storage sigue las mismas reglas por la primera carpeta de la ruta (global/ o <cliente>/).
import { afterAll, describe, expect, it } from 'vitest';
import { clienteServicio, CRIS, entrarComo, HUGO } from './ayuda.ts';

const ID = {
  fernando: '00000000-0000-4000-a000-000000000001',
  luis: '00000000-0000-4000-a000-000000000002',
  navarro: '00000000-0000-4000-a000-000000000003',
  coord: '00000000-0000-4000-a000-000000000004',
  mateo: '00000000-0000-4000-a000-000000000005',
  ana: '00000000-0000-4000-a000-000000000007',
};

const creados: string[] = [];
const rutas: string[] = [];
afterAll(async () => {
  const sb = clienteServicio();
  if (rutas.length) await sb.storage.from('estilos').remove(rutas);
  for (const id of creados) await sb.from('estilo_publicado').delete().eq('id', id);
});

function nuevoId(): string {
  return `01JESTILO${Date.now()}${Math.floor(Math.random() * 1e6)}`.slice(0, 26).padEnd(26, '0');
}

function fila(cliente: string | null, publicado_por: string, nombre = `Estilo ${Math.random()}`) {
  const id = nuevoId();
  const base = cliente ?? 'global';
  return {
    id,
    cliente_id: cliente,
    ambito: cliente ? 'cliente' : 'global',
    nombre,
    carpeta: cliente ? 'Clientes/Hugo' : 'Viral',
    ruta_storage: `${base}/${id}/v1`,
    version: 1,
    publicado_por,
  };
}

async function publicarComo(email: string, f: ReturnType<typeof fila>) {
  const sb = await entrarComo(email);
  const r = await sb.from('estilo_publicado').insert(f).select('id');
  if (!r.error) creados.push(f.id);
  return r;
}

describe('estilo_publicado', () => {
  it('navarro (director de Hugo) publica para Hugo; mateo (clipper de Hugo) lo ve y ana (de Fernando) no', async () => {
    const f = fila(HUGO, ID.navarro);
    expect((await publicarComo('navarro@prueba.local', f)).error).toBeNull();
    const mateo = await entrarComo('mateo@prueba.local');
    const ana = await entrarComo('ana@prueba.local');
    expect((await mateo.from('estilo_publicado').select('id').eq('id', f.id)).data).toHaveLength(1);
    expect((await ana.from('estilo_publicado').select('id').eq('id', f.id)).data).toHaveLength(0);
  });

  it('un global lo ven todos con membresía; solo el superadmin lo publica', async () => {
    const noVale = fila(null, ID.luis);
    expect((await publicarComo('luis@prueba.local', noVale)).error).not.toBeNull();
    const f = fila(null, ID.fernando);
    expect((await publicarComo('fernando@prueba.local', f)).error).toBeNull();
    for (const email of ['mateo@prueba.local', 'ana@prueba.local']) {
      const sb = await entrarComo(email);
      expect((await sb.from('estilo_publicado').select('id').eq('id', f.id)).data).toHaveLength(1);
    }
  });

  it('de cliente: admin y director sí; admin_clippers, clipper y alguien de otro cliente no', async () => {
    expect((await publicarComo('luis@prueba.local', fila(HUGO, ID.luis))).error).toBeNull();
    expect((await publicarComo('coord@prueba.local', fila(HUGO, ID.coord))).error).not.toBeNull();
    expect((await publicarComo('mateo@prueba.local', fila(HUGO, ID.mateo))).error).not.toBeNull();
    expect((await publicarComo('navarro@prueba.local', fila(CRIS, ID.navarro))).error).not.toBeNull();
  });

  it('nadie publica en nombre de otro', async () => {
    expect((await publicarComo('navarro@prueba.local', fila(HUGO, ID.luis))).error).not.toBeNull();
  });

  it('volver a publicar el mismo nombre en la misma carpeta sube la versión (no duplica)', async () => {
    const f = fila(HUGO, ID.navarro, 'Repetido');
    expect((await publicarComo('navarro@prueba.local', f)).error).toBeNull();
    const otra = { ...fila(HUGO, ID.navarro, 'repetido') };
    expect((await publicarComo('navarro@prueba.local', otra)).error).not.toBeNull();
    const navarro = await entrarComo('navarro@prueba.local');
    const r = await navarro.from('estilo_publicado').update({ version: 2, ruta_storage: `${HUGO}/${f.id}/v2` }).eq('id', f.id).select('version');
    expect(r.error).toBeNull();
    expect(r.data?.[0]?.version).toBe(2);
    const mateo = await entrarComo('mateo@prueba.local');
    const r2 = await mateo.from('estilo_publicado').update({ version: 9 }).eq('id', f.id).select('id');
    expect(r2.data ?? []).toHaveLength(0);
  });
});

describe('Storage «estilos»', () => {
  const json = (o: unknown) => new Blob([JSON.stringify(o)], { type: 'application/json' });

  it('el director sube a la carpeta de su cliente; el clipper la lee y otro cliente no', async () => {
    const ruta = `${HUGO}/${nuevoId()}/v1/spec.json`;
    const navarro = await entrarComo('navarro@prueba.local');
    const subida = await navarro.storage.from('estilos').upload(ruta, json({ escenas: [] }), { contentType: 'application/json' });
    expect(subida.error).toBeNull();
    rutas.push(ruta);
    const mateo = await entrarComo('mateo@prueba.local');
    const bajada = await mateo.storage.from('estilos').download(ruta);
    expect(bajada.error).toBeNull();
    expect(JSON.parse(await bajada.data!.text())).toEqual({ escenas: [] });
    const ana = await entrarComo('ana@prueba.local');
    expect((await ana.storage.from('estilos').download(ruta)).error).not.toBeNull();
  });

  it('el clipper no sube; solo el superadmin sube a global/', async () => {
    const mateo = await entrarComo('mateo@prueba.local');
    expect((await mateo.storage.from('estilos').upload(`${HUGO}/${nuevoId()}/v1/spec.json`, json({}), { contentType: 'application/json' })).error).not.toBeNull();
    const luis = await entrarComo('luis@prueba.local');
    expect((await luis.storage.from('estilos').upload(`global/${nuevoId()}/v1/spec.json`, json({}), { contentType: 'application/json' })).error).not.toBeNull();
    const fernando = await entrarComo('fernando@prueba.local');
    const ruta = `global/${nuevoId()}/v1/spec.json`;
    expect((await fernando.storage.from('estilos').upload(ruta, json({}), { contentType: 'application/json' })).error).toBeNull();
    rutas.push(ruta);
  });

  it('no admite vídeos: el bucket es solo para carpetas pequeñas', async () => {
    const navarro = await entrarComo('navarro@prueba.local');
    const r = await navarro.storage.from('estilos').upload(`${HUGO}/${nuevoId()}/v1/muestra.mp4`, new Blob([new Uint8Array(64)], { type: 'video/mp4' }), {
      contentType: 'video/mp4',
    });
    expect(r.error).not.toBeNull();
  });
});
