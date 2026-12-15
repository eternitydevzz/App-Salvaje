// B8 · regla 22 (FR-045): lógica pura del aviso «sin conexión» y del botón Reintentar.

/** Un fallo se enseña como «sin conexión» si la API lo dice (503 sin_conexion) o si el navegador está sin red. */
export function esSinConexion(error: { codigo: string } | null | undefined, enLinea: boolean): boolean {
  if (!error) return false;
  return error.codigo === "sin_conexion" || !enLinea;
}
