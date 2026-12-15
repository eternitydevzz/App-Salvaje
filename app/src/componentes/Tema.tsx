"use client";
// Botón de tema (F0): Sistema → Claro → Oscuro, recordado en este navegador. El primer pintado lo hace SCRIPT_TEMA en el <head>;
// aquí solo se lee lo guardado, se cambia al pulsar y, en «Sistema», se sigue al sistema si cambia con la app abierta.
import { useEffect, useState } from "react";
import { Moon, Sun, SunMoon } from "lucide-react";
import {
  CONSULTA_OSCURO,
  aplicarTema,
  guardarPreferencia,
  leerPreferencia,
  siguientePreferencia,
  temaOscuro,
  type PreferenciaTema,
} from "@/lib/tema";
import type { ClaveTexto } from "@/i18n/textos";
import { useIdioma } from "./Idioma";

const NOMBRE: Record<PreferenciaTema, ClaveTexto> = { sistema: "f0.tema_sistema", claro: "f0.tema_claro", oscuro: "f0.tema_oscuro" };
const ICONO = { sistema: SunMoon, claro: Sun, oscuro: Moon } as const;

export function BotonTema({ className = "redondo" }: { className?: string }) {
  const { t } = useIdioma();
  // null hasta leer lo guardado: así no se pisa la clase que puso SCRIPT_TEMA (sería un parpadeo).
  const [leida, setLeida] = useState<PreferenciaTema | null>(null);
  const preferencia = leida ?? "sistema";

  useEffect(() => setLeida(leerPreferencia(localStorage)), []);

  useEffect(() => {
    if (!leida) return;
    const mq = window.matchMedia(CONSULTA_OSCURO);
    aplicarTema(document.documentElement, temaOscuro(preferencia, mq.matches));
    if (leida !== "sistema") return;
    const alCambiar = () => aplicarTema(document.documentElement, mq.matches);
    mq.addEventListener("change", alCambiar);
    return () => mq.removeEventListener("change", alCambiar);
  }, [leida, preferencia]);

  const siguiente = siguientePreferencia(preferencia);
  const Icono = ICONO[preferencia];
  const etiqueta = t("f0.tema_boton", { actual: t(NOMBRE[preferencia]), siguiente: t(NOMBRE[siguiente]) });
  return (
    <button
      type="button"
      className={className}
      aria-label={etiqueta}
      title={etiqueta}
      onClick={() => {
        guardarPreferencia(localStorage, siguiente);
        setLeida(siguiente);
      }}
    >
      <Icono />
    </button>
  );
}
