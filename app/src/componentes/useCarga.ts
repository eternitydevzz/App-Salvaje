"use client";
// Carga un GET de la API local y da el estado listo para pintar: { cargando } | { fallo } | { datos }. `recargar` repite la lectura.
import { useCallback, useEffect, useRef, useState } from "react";
import { llamar, type Resultado } from "@/lib/llamar";
import type { Fallo } from "./Estados";

export type Carga<T> = { cargando: true } | { cargando: false; fallo: Fallo; datos?: undefined } | { cargando: false; datos: T; fallo?: undefined };

/**
 * Una lectura con turno: solo escribe si sigue siendo la última pedida (A3). Así una respuesta vieja que llega tarde
 * (dos «recargar» seguidos, o la ruta cambió) no pisa a la nueva, y tras desmontar no se escribe nada.
 */
export async function leerCarga<T>(
  ruta: string,
  turnos: { actual: number },
  poner: (c: Carga<T>) => void,
  leer: <U>(ruta: string) => Promise<Resultado<U>> = llamar,
): Promise<void> {
  const mio = ++turnos.actual;
  poner({ cargando: true });
  const r = await leer<T>(ruta);
  if (mio !== turnos.actual) return;
  if (r.error) return poner({ cargando: false, fallo: r.estado === 401 ? "sin_sesion" : "red" });
  poner({ cargando: false, datos: r.datos });
}

export function useCarga<T>(ruta: string): { carga: Carga<T>; recargar: () => void; refrescar: () => void } {
  const [carga, setCarga] = useState<Carga<T>>({ cargando: true });
  const turnos = useRef({ actual: 0 });
  const cargar = useCallback(() => leerCarga<T>(ruta, turnos.current, setCarga), [ruta]);
  useEffect(() => {
    const t = turnos.current;
    void cargar();
    // Al cambiar de ruta o desmontar, la lectura en curso deja de valer.
    return () => {
      t.actual++;
    };
  }, [cargar]);
  // Vuelve a leer sin pasar por «cargando» si ya hay datos: la lista no se desmonta y sus filas conservan su estado
  // (un error a la vista, un guion a medias). Si la lectura falla, se enseña el fallo como siempre.
  const refrescar = useCallback(
    () => leerCarga<T>(ruta, turnos.current, (c) => setCarga((previa) => (c.cargando && !previa.cargando && !previa.fallo ? previa : c))),
    [ruta],
  );
  return { carga, recargar: cargar, refrescar };
}
