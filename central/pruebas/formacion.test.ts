// F9 · formación y onboarding (agente A12, oleada 2). Contra el Supabase local: semilla + datos que crea esta prueba.
// Ejecutar con candado:
//   bash central/scripts/candado.sh bash -c "cd central && supabase db reset && npx vitest run pruebas/formacion.test.ts"
// Quién ve Formación (como el menú de la maqueta): superadmin, admin, admin de clippers y clipper. El director y el
// usuario no. Crean lecciones: superadmin (para todos o para un cliente), admin y admin de clippers (de su cliente).
import { afterAll, describe, expect, it } from 'vitest';
import { clienteAnonimo, clienteServicio, CRIS, entrarComo, idDe, HUGO } from './ayuda.ts';

const ahora = Date.now();
let n = 0;
const nuevoId = () => `01JA12${ahora}${++n}`.slice(0, 26).padEnd(26, '0');

const lecciones: string[] = [];
const leccion = (cliente: string | null, titulo: string) => {
  const id = nuevoId();
  lecciones.push(id);
  return {
    id,
    cliente_id: cliente,
    titulo,
    duracion: '12 min',
    video_url: 'https://iframe.mediadelivery.net/embed/123/abc',
    resumen: 'Un clipper puede llevar hasta 5 cuentas.',
    pasos: ['Email nuevo', 'Crear cuenta'],
    mapa: ['Email nuevo', 'Crear cuenta', 'Conectar en Zernio'],
    orden: 1,
  };
};

afterAll(async () => {
  const sb = clienteServicio();
  await sb.from('leccion_vista').delete().in('leccion_id', lecciones);
  await sb.from('leccion').delete().in('id', lecciones);
  await sb.from('onboarding_progreso').delete().neq('id', '');
});

const titulos = async (email: string) => {
  const sb = await entrarComo(email);
  const { data, error } = await sb.from('leccion').select('titulo').in('id', lecciones);
  if (error) throw new Error(`leccion como ${email}: ${error.message}`);
  return (data ?? []).map((f) => f.titulo as string).sort();
};

describe('leccion: quién crea', () => {
  it('el superadmin crea una lección para todos (cliente_id null) y una solo para Fernando', async () => {
    const sb = await entrarComo('fernando@prueba.local');
    expect((await sb.from('leccion').insert(leccion(null, 'G · para todos'))).error).toBeNull();
    expect((await sb.from('leccion').insert(leccion(CRIS, 'C · solo Fernando'))).error).toBeNull();
  });

  it('el admin de Hugo crea una de Hugo; ni global ni de otro cliente', async () => {
    const sb = await entrarComo('luis@prueba.local');
    expect((await sb.from('leccion').insert(leccion(HUGO, 'J · del admin'))).error).toBeNull();
    expect((await sb.from('leccion').insert(leccion(null, 'X · global del admin'))).error?.code).toBe('42501');
    expect((await sb.from('leccion').insert(leccion(CRIS, 'X · de Fernando'))).error?.code).toBe('42501');
  });

  it('el admin de clippers de Hugo crea una de Hugo y queda como su autor', async () => {
    const sb = await entrarComo('coord@prueba.local');
    const fila = leccion(HUGO, 'J · del coordinador');
    expect((await sb.from('leccion').insert(fila)).error).toBeNull();
    const { data } = await clienteServicio().from('leccion').select('creado_por').eq('id', fila.id).single();
    expect(data?.creado_por).toBe(await idDe('coord@prueba.local'));
  });

  it('el clipper, el director y el usuario no crean lecciones', async () => {
    for (const email of ['mateo@prueba.local', 'navarro@prueba.local', 'hugo@prueba.local']) {
      const sb = await entrarComo(email);
      expect((await sb.from('leccion').insert(leccion(HUGO, `X · de ${email}`))).error?.code, email).toBe('42501');
    }
  });

  it('el título no puede ir vacío y el vídeo, si va, es un enlace https', async () => {
    const sb = await entrarComo('fernando@prueba.local');
    expect((await sb.from('leccion').insert({ ...leccion(null, '   ') })).error?.code).toBe('23514');
    expect((await sb.from('leccion').insert({ ...leccion(null, 'X · sin https'), video_url: 'javascript:alert(1)' })).error?.code).toBe('23514');
    expect((await sb.from('leccion').insert({ ...leccion(null, 'X · pasos no lista'), pasos: { a: 1 } })).error?.code).toBe('23514');
  });
});

describe('leccion: quién la ve', () => {
  it('un clipper de Hugo ve las de todos y las de Hugo, no las de Fernando', async () => {
    expect(await titulos('mateo@prueba.local')).toEqual(['G · para todos', 'J · del admin', 'J · del coordinador']);
  });

  it('una clipper de Fernando ve las de todos y las de Fernando', async () => {
    expect(await titulos('ana@prueba.local')).toEqual(['C · solo Fernando', 'G · para todos']);
  });

  it('el superadmin las ve todas', async () => {
    expect(await titulos('fernando@prueba.local')).toEqual(['C · solo Fernando', 'G · para todos', 'J · del admin', 'J · del coordinador']);
  });

  it('el usuario y el director no ven Formación; sin sesión, nada', async () => {
    expect(await titulos('hugo@prueba.local')).toEqual([]);
    expect(await titulos('navarro@prueba.local')).toEqual([]);
    const { data } = await clienteAnonimo().from('leccion').select('id');
    expect(data ?? []).toEqual([]);
  });
});

describe('leccion_vista', () => {
  const idVista = (persona: string, leccionId: string) => `${persona}:${leccionId}`;

  it('un clipper marca una lección como vista; repetirlo no duplica; solo él ve su marca', async () => {
    const mateo = await idDe('mateo@prueba.local');
    const sb = await entrarComo('mateo@prueba.local');
    const { data: l } = await sb.from('leccion').select('id').eq('titulo', 'G · para todos').single();
    const fila = { id: idVista(mateo, l!.id), persona_id: mateo, leccion_id: l!.id };
    expect((await sb.from('leccion_vista').upsert(fila, { ignoreDuplicates: true })).error).toBeNull();
    expect((await sb.from('leccion_vista').upsert(fila, { ignoreDuplicates: true })).error).toBeNull();
    const { data: mias } = await sb.from('leccion_vista').select('leccion_id').eq('leccion_id', l!.id);
    expect(mias).toEqual([{ leccion_id: l!.id }]);
    const lucia = await entrarComo('lucia@prueba.local');
    expect((await lucia.from('leccion_vista').select('id').eq('leccion_id', l!.id)).data).toEqual([]);
  });

  it('nadie marca por otro, ni una lección que no ve, ni con otro id', async () => {
    const mateo = await idDe('mateo@prueba.local');
    const lucia = await idDe('lucia@prueba.local');
    const sb = await entrarComo('mateo@prueba.local');
    const { data: g } = await clienteServicio().from('leccion').select('id').eq('titulo', 'G · para todos').single();
    const { data: c } = await clienteServicio().from('leccion').select('id').eq('titulo', 'C · solo Fernando').single();
    expect((await sb.from('leccion_vista').insert({ id: idVista(lucia, g!.id), persona_id: lucia, leccion_id: g!.id })).error?.code).toBe('42501');
    expect((await sb.from('leccion_vista').insert({ id: idVista(mateo, c!.id), persona_id: mateo, leccion_id: c!.id })).error?.code).toBe('42501');
    expect((await sb.from('leccion_vista').insert({ id: 'otro-id', persona_id: mateo, leccion_id: g!.id })).error).not.toBeNull();
  });

  it('el usuario no marca lecciones', async () => {
    const hugo = await idDe('hugo@prueba.local');
    const sb = await entrarComo('hugo@prueba.local');
    const { data: g } = await clienteServicio().from('leccion').select('id').eq('titulo', 'G · para todos').single();
    expect((await sb.from('leccion_vista').insert({ id: idVista(hugo, g!.id), persona_id: hugo, leccion_id: g!.id })).error?.code).toBe('42501');
  });
});

describe('onboarding_progreso', () => {
  it('cada persona guarda y relee su progreso (id = su uuid); nadie lee ni escribe el de otro', async () => {
    const mateo = await idDe('mateo@prueba.local');
    const lucia = await idDe('lucia@prueba.local');
    const sb = await entrarComo('mateo@prueba.local');
    const fila = { id: mateo, persona_id: mateo, plataforma: 'windows', hechos: ['ffmpeg', 'claude'], pospuesto: false };
    expect((await sb.from('onboarding_progreso').upsert(fila)).error).toBeNull();
    expect((await sb.from('onboarding_progreso').upsert({ ...fila, hechos: ['ffmpeg', 'claude', 'codex'] })).error).toBeNull();
    const { data } = await sb.from('onboarding_progreso').select('plataforma, hechos, pospuesto').eq('id', mateo).single();
    expect(data).toEqual({ plataforma: 'windows', hechos: ['ffmpeg', 'claude', 'codex'], pospuesto: false });
    const otra = await entrarComo('lucia@prueba.local');
    expect((await otra.from('onboarding_progreso').select('id').eq('id', mateo)).data).toEqual([]);
    expect((await otra.from('onboarding_progreso').insert({ ...fila, id: mateo })).error?.code).toBe('42501');
    expect((await otra.from('onboarding_progreso').insert({ ...fila, id: mateo, persona_id: lucia })).error).not.toBeNull();
  });

  it('plataforma solo mac o windows', async () => {
    const lucia = await idDe('lucia@prueba.local');
    const sb = await entrarComo('lucia@prueba.local');
    expect((await sb.from('onboarding_progreso').upsert({ id: lucia, persona_id: lucia, plataforma: 'linux' })).error?.code).toBe('23514');
  });
});
