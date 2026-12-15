// Tema de la interfaz (F0 de docs/PLAN-FRONTEND-maqueta-v1.md): Claro, Oscuro o Sistema (por defecto), recordado en este
// navegador. El oscuro es la clase `dark` en <html>, como en docs/maqueta-v1.html. Sin React: lo usan BotonTema y el script del <head>.

export type PreferenciaTema = "claro" | "oscuro" | "sistema";

export const CLAVE_TEMA = "mclips_tema";
export const CONSULTA_OSCURO = "(prefers-color-scheme: dark)";

/** Lo guardado, o «sistema» si no hay nada, no se entiende o el navegador no deja leer. */
export function leerPreferencia(almacen: Pick<Storage, "getItem"> | null | undefined): PreferenciaTema {
  try {
    const v = almacen?.getItem(CLAVE_TEMA);
    return v === "claro" || v === "oscuro" ? v : "sistema";
  } catch {
    return "sistema";
  }
}

/** «sistema» no se guarda: se borra la clave, y así vale lo mismo que no haber elegido nunca. */
export function guardarPreferencia(almacen: Pick<Storage, "setItem" | "removeItem">, p: PreferenciaTema): void {
  try {
    if (p === "sistema") almacen.removeItem(CLAVE_TEMA);
    else almacen.setItem(CLAVE_TEMA, p);
  } catch {
    // Sin almacén (modo privado estricto): el tema vale para esta visita.
  }
}

/** Orden del botón de tema: Sistema → Claro → Oscuro → Sistema. */
export function siguientePreferencia(p: PreferenciaTema): PreferenciaTema {
  return p === "sistema" ? "claro" : p === "claro" ? "oscuro" : "sistema";
}

export function temaOscuro(p: PreferenciaTema, sistemaOscuro: boolean): boolean {
  return p === "oscuro" || (p === "sistema" && sistemaOscuro);
}

/** Pone o quita `dark` en <html> y el color-scheme de los controles nativos (selects, barras de desplazamiento). */
export function aplicarTema(
  raiz: { classList: { toggle(clase: string, forzar: boolean): unknown }; style: { colorScheme: string } },
  oscuro: boolean,
): void {
  raiz.classList.toggle("dark", oscuro);
  raiz.style.colorScheme = oscuro ? "dark" : "light";
}

/**
 * Va en el <head> (layout.tsx) y corre antes de pintar, para que no parpadee el claro al abrir en oscuro.
 * Hace lo mismo que leerPreferencia + temaOscuro + aplicarTema (lo comprueba pruebas/lib/tema.test.ts).
 */
export const SCRIPT_TEMA = `(function(){var p=null;try{p=localStorage.getItem(${JSON.stringify(CLAVE_TEMA)})}catch(e){}try{var d=p==="oscuro"||(p!=="claro"&&matchMedia(${JSON.stringify(CONSULTA_OSCURO)}).matches);var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light"}catch(e){}})()`;
