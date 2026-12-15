// Límite de peticiones con ventana deslizante, en memoria (un solo servidor local). Modelo de ventas-mcp-logs-marca.
const marcas = new Map<string, number[]>();

/** Si cabe, apunta la petición y devuelve ok; si no, cuántos segundos esperar. */
export function dentroDelLimite(clave: string, maximo: number, ventanaMs: number, ahora: number = Date.now()): { ok: boolean; esperarS: number } {
  const recientes = (marcas.get(clave) ?? []).filter((t) => t > ahora - ventanaMs);
  if (recientes.length >= maximo) {
    marcas.set(clave, recientes);
    return { ok: false, esperarS: Math.max(1, Math.ceil((recientes[0] + ventanaMs - ahora) / 1000)) };
  }
  recientes.push(ahora);
  marcas.set(clave, recientes);
  return { ok: true, esperarS: 0 };
}

/** Solo para pruebas. */
export function reiniciarLimites(): void {
  marcas.clear();
}
