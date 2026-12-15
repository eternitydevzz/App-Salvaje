"use client";
// B8 · regla 22 (FR-045): aviso global «sin conexión» y el botón Reintentar de las acciones que usan internet.
// Reintentar repite la acción una sola vez y solo al pulsarlo: nunca reintenta solo.
import { useEffect, useState } from "react";
import { esSinConexion } from "@/lib/conexion-ui";
import { useIdioma } from "./Idioma";

/** ¿Tiene red el navegador? Escucha los eventos online/offline. */
export function useEnLinea(): boolean {
  const [enLinea, setEnLinea] = useState(true);
  useEffect(() => {
    const poner = () => setEnLinea(navigator.onLine);
    poner();
    window.addEventListener("online", poner);
    window.addEventListener("offline", poner);
    return () => {
      window.removeEventListener("online", poner);
      window.removeEventListener("offline", poner);
    };
  }, []);
  return enLinea;
}

/** Aviso fijo bajo la cabecera mientras no hay red. */
export function AvisoSinRed() {
  const { t } = useIdioma();
  const enLinea = useEnLinea();
  if (enLinea) return null;
  return <p role="status" className="aviso-caja">{t("app.sin_red")}</p>;
}

/** Texto de un fallo: si es «sin conexión», el texto común (en los dos idiomas) y la marca para enseñar Reintentar. */
export function useFalloRed() {
  const { t } = useIdioma();
  return (error: { codigo: string } | null | undefined, textoNormal: string): { texto: string; sinRed: boolean } => {
    const sinRed = esSinConexion(error, typeof navigator === "undefined" ? true : navigator.onLine);
    return { texto: sinRed ? t("app.sin_conexion") : textoNormal, sinRed };
  };
}

export function BotonReintentar({ alPulsar, desactivado }: { alPulsar: () => void; desactivado?: boolean }) {
  const { t } = useIdioma();
  return (
    <button type="button" className="btn btn-borde" onClick={alPulsar} disabled={desactivado}>
      {t("app.reintentar")}
    </button>
  );
}
