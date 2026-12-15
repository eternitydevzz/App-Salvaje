// @vitest-environment jsdom
// Repaso visual A5 (1440×900): en Ajustes (y Errores), el enlace activo de la barra lateral quedaba medio tapado al final del
// menú, que se desplaza, porque el menú (con Métricas) es más alto que su hueco. Como en la maqueta, la pantalla activa se ve
// entera: el menú se desplaza lo justo para enseñarla (solo el menú; la página no se mueve).
import { describe, expect, it } from "vitest";
import { verEnlaceActivo } from "@/componentes/Cabecera";

function caja(top: number, bottom: number) {
  return () => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => null }) as DOMRect;
}

function menu(enlace: { top: number; bottom: number } | null) {
  const nav = document.createElement("nav");
  nav.getBoundingClientRect = caja(100, 500);
  nav.scrollTop = 0;
  Object.defineProperty(nav, "scrollTop", { value: 0, writable: true });
  if (enlace) {
    const a = document.createElement("a");
    a.className = "on";
    a.getBoundingClientRect = caja(enlace.top, enlace.bottom);
    nav.appendChild(a);
  }
  return nav;
}

describe("verEnlaceActivo", () => {
  it("si el activo asoma por abajo, el menú baja lo justo", () => {
    const nav = menu({ top: 480, bottom: 520 });
    verEnlaceActivo(nav);
    expect(nav.scrollTop).toBe(20);
  });
  it("si asoma por arriba, sube lo justo", () => {
    const nav = menu({ top: 80, bottom: 120 });
    nav.scrollTop = 50;
    verEnlaceActivo(nav);
    expect(nav.scrollTop).toBe(30);
  });
  it("si ya se ve entero o no hay activo, no se mueve", () => {
    const visible = menu({ top: 200, bottom: 240 });
    verEnlaceActivo(visible);
    expect(visible.scrollTop).toBe(0);
    const sin = menu(null);
    verEnlaceActivo(sin);
    expect(sin.scrollTop).toBe(0);
    verEnlaceActivo(null);
  });
});
