"use client";
// Teleprompter (FR-016): el guion a pantalla completa, con letra grande y desplazamiento automático de velocidad ajustable.
// Con «reducir movimiento» no se mueve solo: se avanza a saltos con botones o con Av Pág / Re Pág. Escape cierra.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronsDown, ChevronsUp, Pause, Play, Rabbit, Turtle, Upload, X } from "lucide-react";
import { VELOCIDAD, limitarVelocidad, desplazamiento, siguientePosicion, accionTecla, saltoPagina } from "@/lib/contenido-ui";
import { useIdioma } from "./Idioma";

function usePrefiereMenosMovimiento(): boolean {
  // Se lee ya en el primer pintado (el teleprompter solo se abre en el navegador): sin un instante con los botones de animación.
  const [reducir, setReducir] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducir(mq.matches);
    const cambio = (e: MediaQueryListEvent) => setReducir(e.matches);
    mq.addEventListener("change", cambio);
    return () => mq.removeEventListener("change", cambio);
  }, []);
  return reducir;
}

// Botón de borde para fondo oscuro (el «btn-borde» de la app es claro en modo claro y no se leería).
const BORDE = "btn border border-white/30 bg-white/10 text-white hover:bg-white/20";
// F3 · Fondo: el azul marino de la maqueta (cabecera y modo oscuro), casi negro para leer de lejos; el texto blanco pasa de 15:1.
const FONDO = "bg-[#060a18] bg-[radial-gradient(800px_500px_at_15%_0%,rgb(43_89_209/.28),transparent_65%)]";

export function PTeleprompter({ texto, alCerrar, alSubirBruto }: { texto: string; alCerrar: () => void; alSubirBruto: () => void }) {
  const { t } = useIdioma();
  const reducir = usePrefiereMenosMovimiento();
  const caja = useRef<HTMLDivElement>(null);
  const posicion = useRef(0);
  const [andando, setAndando] = useState(false);
  const [empezado, setEmpezado] = useState(false);
  const [velocidad, setVelocidad] = useState<number>(VELOCIDAD.porDefecto);

  const mover = useCallback((delta: number) => {
    const c = caja.current;
    if (!c) return;
    posicion.current = siguientePosicion(posicion.current, delta, c.scrollHeight - c.clientHeight);
    c.scrollTop = posicion.current;
  }, []);
  const saltar = useCallback((sentido: 1 | -1) => mover(sentido * saltoPagina(caja.current?.clientHeight ?? 0)), [mover]);
  const alternar = useCallback(() => { setEmpezado(true); setAndando((a) => !a); }, []);

  // Desplazamiento automático (nunca con «reducir movimiento»).
  useEffect(() => {
    if (!andando || reducir) return;
    let previo = performance.now();
    let id = requestAnimationFrame(function paso(ahora) {
      mover(desplazamiento(velocidad, ahora - previo));
      previo = ahora;
      id = requestAnimationFrame(paso);
    });
    return () => cancelAnimationFrame(id);
  }, [andando, reducir, velocidad, mover]);

  // Si la persona desplaza a mano (rueda o dedo), se sigue desde ahí.
  const alDesplazar = () => { if (caja.current) posicion.current = caja.current.scrollTop; };

  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      const accion = accionTecla(e.key);
      if (!accion) return;
      if (accion === "pausa" && (e.target as HTMLElement | null)?.closest("button")) return; // el espacio ya pulsa el botón con el foco
      e.preventDefault();
      if (accion === "salir") alCerrar();
      else if (accion === "avanzar") saltar(1);
      else if (accion === "retroceder") saltar(-1);
      else if (reducir) { if (accion === "mas_rapido") saltar(-1); else if (accion === "mas_lento") saltar(1); }
      else if (accion === "pausa") alternar();
      else setVelocidad((v) => limitarVelocidad(v + (accion === "mas_rapido" ? VELOCIDAD.paso : -VELOCIDAD.paso)));
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [alCerrar, saltar, alternar, reducir]);

  // Foco dentro del diálogo al abrir; al cerrar vuelve a donde estaba. Sin scroll de la página de debajo.
  const dialogo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    const desbordeAntes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogo.current?.focus();
    return () => { document.body.style.overflow = desbordeAntes; antes?.focus?.(); };
  }, []);

  // En un portal al <body>: dentro de la pantalla, un antepasado con animación (transform) encerraría el «fixed».
  return createPortal(
    <div ref={dialogo} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="titulo-teleprompter" className={`fixed inset-0 z-50 flex flex-col text-white outline-none ${FONDO}`}>
      <h2 id="titulo-teleprompter" className="sr-only">{t("p.tel_titulo")}</h2>
      {/* Línea de lectura a un tercio de la pantalla. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/3 z-10 h-0.5 bg-[#6a92f7]/45" />
      <div ref={caja} onScroll={alDesplazar} className="flex-1 overflow-y-auto px-5 sm:px-[10vw]">
        <p className="whitespace-pre-wrap pb-[60vh] pt-[33vh] text-3xl font-semibold leading-snug [overflow-wrap:anywhere] sm:text-5xl sm:leading-tight">{texto}</p>
        <div className="flex justify-center pb-[40vh]">
          <button className="btn btn-primario" onClick={alSubirBruto}><Upload />{t("p.tel_subir_bruto")}</button>
        </div>
      </div>
      {/* Barra de mandos de vidrio, como la «ventana» de la maqueta pero sobre fondo oscuro (.mandos-tele: opaca con «reducir transparencia»). */}
      <div className="p-3">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-2 mandos-tele rounded-[22px] border border-white/15 p-3 shadow-[0_30px_70px_-20px_rgb(0_0_0/.6)]">
          {reducir ? (
            <>
              <button className={BORDE} onClick={() => saltar(-1)}><ChevronsUp />{t("p.tel_retroceder")}</button>
              <button className="btn btn-primario" onClick={() => saltar(1)}><ChevronsDown />{t("p.tel_avanzar")}</button>
            </>
          ) : (
            <>
              <button className="btn btn-primario" onClick={alternar}>{andando ? <Pause /> : <Play />}{andando ? t("p.tel_pausar") : empezado ? t("p.tel_seguir") : t("p.tel_empezar")}</button>
              <button className={BORDE} onClick={() => setVelocidad((v) => limitarVelocidad(v - VELOCIDAD.paso))} disabled={velocidad <= VELOCIDAD.min}><Turtle />{t("p.tel_mas_lento")}</button>
              <span className="min-w-24 rounded-full bg-white/10 px-3 py-1 text-center text-sm font-semibold tabular-nums" aria-live="polite">{t("p.tel_velocidad", { n: velocidad })}</span>
              <button className={BORDE} onClick={() => setVelocidad((v) => limitarVelocidad(v + VELOCIDAD.paso))} disabled={velocidad >= VELOCIDAD.max}><Rabbit />{t("p.tel_mas_rapido")}</button>
            </>
          )}
          <button className={BORDE} onClick={alCerrar}><X />{t("p.tel_salir")}</button>
          <p className="w-full text-center text-xs text-white/70">{reducir ? t("p.tel_ayuda_reducido") : t("p.tel_ayuda")}</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
