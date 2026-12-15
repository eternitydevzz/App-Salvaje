// Mini gráfica de los KPI (diseño 2026-12-14-capa-visual-arko): línea + área con degradado que se desvanece, como en
// Arko, en SVG propio (sin medir el contenedor: se pinta igual en el servidor y en las pruebas). Decorativa: la cifra y
// la nota del KPI ya dicen lo mismo en texto. Un null es un día sin dato: se salta (nunca se dibuja como 0).
import { useId } from "react";

const ANCHO = 100;
const ALTO = 28;

/** Coordenadas de los valores con dato: x repartida por día, y de min (abajo) a max (arriba); todo igual, a media altura. */
export function puntosMiniLinea(valores: readonly (number | null)[], ancho = ANCHO, alto = ALTO): [number, number][] {
  const con = valores.flatMap((v, i) => (v === null || !Number.isFinite(v) ? [] : [[i, v] as const]));
  if (con.length < 2) return [];
  const ns = con.map(([, v]) => v);
  const min = Math.min(...ns);
  const max = Math.max(...ns);
  const paso = valores.length > 1 ? ancho / (valores.length - 1) : 0;
  return con.map(([i, v]) => [i * paso, max === min ? alto / 2 : alto - ((v - min) / (max - min)) * alto]);
}

export function MiniLinea({ valores, className = "mt-2 h-7 w-full" }: { valores: readonly (number | null)[]; className?: string }) {
  const id = `ml-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const puntos = puntosMiniLinea(valores);
  if (!puntos.length) return null;
  const linea = puntos.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");
  const area = `${linea} L${puntos[puntos.length - 1][0].toFixed(2)} ${ALTO} L${puntos[0][0].toFixed(2)} ${ALTO} Z`;
  return (
    <svg className={className} viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="none" aria-hidden="true" focusable="false" data-mini-linea>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--primario)" stopOpacity={0.28} />
          <stop offset="100%" stopColor="var(--primario)" stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={linea} fill="none" stroke="var(--primario)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
