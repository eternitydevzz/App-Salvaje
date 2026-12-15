// ULID (26 caracteres, Crockford base32): 10 de tiempo en ms + 16 aleatorios. Sin dependencias.
import { randomBytes } from "node:crypto";

const ALFABETO = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

let ultimoMs = -1;
let ultimoAzar: number[] = [];

function azar(): number[] {
  const bytes = randomBytes(16);
  return Array.from(bytes, (b) => b % 32);
}

/** Genera un ULID. Dentro del mismo milisegundo incrementa la parte aleatoria para mantener el orden. */
export function nuevoId(ahora: number = Date.now()): string {
  let parteAzar: number[];
  if (ahora === ultimoMs) {
    parteAzar = [...ultimoAzar];
    for (let i = parteAzar.length - 1; i >= 0; i--) {
      if (parteAzar[i] < 31) {
        parteAzar[i]++;
        break;
      }
      parteAzar[i] = 0;
    }
  } else {
    parteAzar = azar();
  }
  ultimoMs = ahora;
  ultimoAzar = parteAzar;

  let tiempo = "";
  let t = ahora;
  for (let i = 0; i < 10; i++) {
    tiempo = ALFABETO[t % 32] + tiempo;
    t = Math.floor(t / 32);
  }
  return tiempo + parteAzar.map((n) => ALFABETO[n]).join("");
}
