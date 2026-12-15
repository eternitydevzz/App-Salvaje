import { describe, expect, it } from 'vitest';
import { entrarComo } from './ayuda.ts';

describe('arranque del central local', () => {
  it('fernando entra con la contraseña de la semilla', async () => {
    const cliente = await entrarComo('fernando@prueba.local');
    const { data } = await cliente.auth.getSession();
    expect(data.session?.access_token).toBeTruthy();
  });

  it('la tabla persona responde sin error', async () => {
    const cliente = await entrarComo('fernando@prueba.local');
    const { error } = await cliente.from('persona').select();
    expect(error).toBeNull();
  });
});
