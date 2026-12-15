"use client";
// Avisos comunes de carga y de fallo para las pantallas (mismo aspecto que Logs).
import Link from "next/link";
import { useIdioma } from "./Idioma";

export type Fallo = "sin_sesion" | "red";

export function Cargando() {
  const { t } = useIdioma();
  return <p className="sub" role="status">{t("app.cargando")}</p>;
}

export function AvisoFallo({ tipo, reintentar }: { tipo: Fallo; reintentar: () => void }) {
  const { t } = useIdioma();
  return (
    <div role="alert" className="aviso-caja flex flex-wrap items-center gap-3">
      <span className="flex-1">{tipo === "sin_sesion" ? t("app.sin_sesion") : t("app.error_red")}</span>
      {tipo === "sin_sesion" ? (
        <Link href="/bienvenida" className="btn btn-borde">{t("app.ir_entrar")}</Link>
      ) : (
        <button className="btn btn-borde" onClick={reintentar}>{t("app.reintentar")}</button>
      )}
    </div>
  );
}
