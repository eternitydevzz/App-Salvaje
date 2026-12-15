// Afirmaciones de las pruebas de la función (sin bajar @std/assert de la red: no se instala nada).
export function assert(cond: unknown, mensaje = "esperaba verdadero"): asserts cond {
  if (!cond) throw new Error(mensaje);
}

function igual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a as object).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b as object).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => igual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export function assertEquals(real: unknown, esperado: unknown, mensaje = ""): void {
  if (!igual(real, esperado)) {
    throw new Error(`${mensaje ? `${mensaje}: ` : ""}esperaba ${JSON.stringify(esperado)}, llegó ${JSON.stringify(real)}`);
  }
}

/** Cada clave de `parte` está en `real` con el mismo valor (como toMatchObject, un nivel). */
export function assertParte(real: unknown, parte: Record<string, unknown>, mensaje = ""): void {
  const r = (real ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(parte)) assertEquals(r[k], v, `${mensaje}${mensaje ? " · " : ""}${k}`);
}
