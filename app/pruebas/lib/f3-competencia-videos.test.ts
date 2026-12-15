// F3 · Competencia, Vídeos y Guiones con el aspecto de docs/maqueta-v1.html, sin cambiar lo que hacen.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { elegidoEnArbol } from "@/componentes/PBiblioteca";

const fuente = (n: string) => fs.readFileSync(path.resolve(__dirname, "../../src/componentes", n), "utf8");
const MIOS = ["BCompetencia.tsx", "BVideos.tsx", "PBiblioteca.tsx", "PTeleprompter.tsx", "PRehacerGuion.tsx"];

describe("F3 · árbol de la biblioteca", () => {
  it("elige lo pedido si sigue en la lista; si no, lo primero; sin nada, null", () => {
    expect(elegidoEnArbol(["a", "b", "sueltos"], "b")).toBe("b");
    expect(elegidoEnArbol(["a", "b"], "borrada")).toBe("a");
    expect(elegidoEnArbol(["a", "b"], null)).toBe("a");
    expect(elegidoEnArbol([], null)).toBeNull();
  });
});

describe("F3 · reglas de las pantallas", () => {
  it("ninguna pantalla pinta su propio <h1> (el título va en Pantalla, sr-only)", () => {
    for (const n of MIOS) expect(fuente(n)).not.toMatch(/<h1/);
    expect(fuente("BCompetencia.tsx")).toMatch(/<Pantalla titulo="b.titulo_competencia">/);
    expect(fuente("BVideos.tsx")).toMatch(/<Pantalla titulo="b.titulo_videos">/);
  });

  it("la biblioteca conserva id=\"guiones\" (destino del enlace «Guiones» del menú)", () => {
    expect(fuente("PBiblioteca.tsx")).toMatch(/<section id="guiones"/);
  });

  it("la tabla de vídeos de la competencia se desplaza dentro de su caja (375 px sin scroll horizontal)", () => {
    expect(fuente("BCompetencia.tsx")).toMatch(/<div className="overflow-x-auto">\s*<table/);
  });

  it("los iconos vienen de lucide-react y la carga usa el esqueleto con texto para lectores", () => {
    for (const n of MIOS) expect(fuente(n)).toMatch(/from "lucide-react"/);
    const bib = fuente("PBiblioteca.tsx");
    expect(bib).toMatch(/className="esqueleto/);
    expect(bib).toMatch(/<span className="sr-only">\{t\("app.cargando"\)\}<\/span>/);
  });

  it("el orden de los vídeos sigue siendo «veces» o «vistas», ahora con botones aria-pressed", () => {
    const s = fuente("BCompetencia.tsx");
    expect(s).toMatch(/aria-pressed=\{orden === o\}/);
    expect(s).toMatch(/ordenarVideos\(videos\.carga\.datos\.videos, orden\)/);
  });

  it("el tipo de subida sigue siendo un grupo de radios (teclado y lector), con aspecto de pestañas", () => {
    const s = fuente("BVideos.tsx");
    expect(s).toMatch(/<input type="radio" name="vid-tipo" className="sr-only"/);
    expect(s).toMatch(/has-\[:focus-visible\]:outline/);
  });
});
