// ULID de 26 caracteres (Crockford base32): 10 de tiempo en ms + 16 al azar. Mismo formato que nuevo_ulid() del central.
const ALFABETO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function nuevoUlid(ms: number = Date.now()): string {
  let tiempo = '';
  let t = Math.floor(ms);
  for (let i = 0; i < 10; i++) {
    tiempo = ALFABETO[t % 32] + tiempo;
    t = Math.floor(t / 32);
  }
  const azar = crypto.getRandomValues(new Uint8Array(16));
  let resto = '';
  for (const b of azar) resto += ALFABETO[b % 32];
  return tiempo + resto;
}
