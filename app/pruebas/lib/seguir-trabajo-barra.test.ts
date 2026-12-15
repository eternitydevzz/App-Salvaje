// N5 (SC-004): el seguimiento de un trabajo enseña una barra de progreso accesible con el porcentaje y el paso.
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BarraProgreso } from "@/componentes/SeguirTrabajo";

const pintar = (progreso: number | undefined, paso?: string) => renderToStaticMarkup(createElement(BarraProgreso, { progreso, paso, etiqueta: "Progreso del trabajo" }));

describe("n5 · barra de progreso", () => {
  it("es un progressbar con aria-valuenow en porcentaje y enseña el paso", () => {
    const h = pintar(0.456, "cortando");
    expect(h).toMatch(/role="progressbar"/);
    expect(h).toMatch(/aria-valuemin="0"/);
    expect(h).toMatch(/aria-valuemax="100"/);
    expect(h).toMatch(/aria-valuenow="46"/);
    expect(h).toMatch(/aria-label="Progreso del trabajo"/);
    expect(h).toMatch(/46 %/);
    expect(h).toMatch(/cortando/);
    expect(h).toMatch(/width:46%/);
  });

  it("acota el progreso entre 0 y 100 y no inventa un paso", () => {
    expect(pintar(-1)).toMatch(/aria-valuenow="0"/);
    expect(pintar(3)).toMatch(/aria-valuenow="100"/);
    expect(pintar(undefined)).toMatch(/aria-valuenow="0"/);
    expect(pintar(0.2)).not.toMatch(/·/);
  });

  it("respeta «reducir movimiento»: la animación del relleno se apaga", () => {
    expect(pintar(0.5)).toMatch(/motion-reduce:transition-none/);
  });
});

describe("Repaso 22 · un paso largo no ensancha la página a 375 px", () => {
  /** Clases del texto «42 % · paso» (el span aria-hidden que va tras la barra). */
  const clasesTexto = (h: string) => h.match(/<span class="([^"]*)" aria-hidden="true">42 %/)?.[1] ?? "";

  it("el texto del paso puede encogerse y partirse; la barra guarda un ancho mínimo", () => {
    const h = pintar(0.42, "Recortando el clip 3 de 7 (reencuadre de caras a vertical)");
    const c = clasesTexto(h);
    expect(c, "no se encontró el texto del paso").not.toBe("");
    expect(c).not.toMatch(/\bshrink-0\b/);
    expect(c).toMatch(/\bmin-w-0\b/);
    expect(c).toMatch(/\[overflow-wrap:anywhere\]/);
    expect(h).toMatch(/role="progressbar"[^>]*class="[^"]*\bmin-w-16\b/);
  });
});
