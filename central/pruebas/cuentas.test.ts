// F3a · cuentas multi-red en el central (agente 62). Contra el Supabase local; los datos se crean y se borran aquí.
import { afterAll, describe, expect, it } from 'vitest';
import { clienteServicio, entrarComo, HUGO } from './ayuda';

const servicio = clienteServicio();
const creadas: string[] = [];

afterAll(async () => {
  if (creadas.length) await servicio.from('cuenta_social').delete().in('id', creadas);
});

describe('cuenta_social (F3a)', () => {
  it('no deja dos cuentas vivas con la misma red y usuario en un cliente (23505), sin importar mayúsculas', async () => {
    const coord = await entrarComo('coord@prueba.local');
    const a = await coord.from('cuenta_social').insert({ id: '01JF3AREPETIDA0000000000A', cliente_id: HUGO, red: 'tiktok', usuario: 'repetida_f3a' });
    expect(a.error).toBeNull();
    creadas.push('01JF3AREPETIDA0000000000A');
    const b = await coord.from('cuenta_social').insert({ id: '01JF3AREPETIDA0000000000B', cliente_id: HUGO, red: 'tiktok', usuario: 'Repetida_F3A' });
    expect(b.error?.code).toBe('23505');
    // En otra red sí se puede.
    const c = await coord.from('cuenta_social').insert({ id: '01JF3AREPETIDA0000000000C', cliente_id: HUGO, red: 'youtube', usuario: 'repetida_f3a' });
    expect(c.error).toBeNull();
    creadas.push('01JF3AREPETIDA0000000000C');
  });

  it('una cuenta borrada no ocupa su usuario', async () => {
    await servicio.from('cuenta_social').update({ eliminado_en: new Date().toISOString() }).eq('id', '01JF3AREPETIDA0000000000A');
    const coord = await entrarComo('coord@prueba.local');
    const d = await coord.from('cuenta_social').insert({ id: '01JF3AREPETIDA0000000000D', cliente_id: HUGO, red: 'tiktok', usuario: 'repetida_f3a' });
    expect(d.error).toBeNull();
    creadas.push('01JF3AREPETIDA0000000000D');
  });
});
