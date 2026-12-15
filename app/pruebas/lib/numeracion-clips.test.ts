// Recorrido del 12-dic (informe 32 §9, hallazgo 6): al editar, el clip editado pasaba a ser «Clip 1» y el original «Clip 2»,
// porque Versiones y Publicar numeraban por la posición en GET /api/clips (el más nuevo primero). Ahora el número sale del
// tramo dentro de su bruto (por inicio) y el clip editado, que tiene el mismo tramo, lleva el número de su original.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { indicesDeClips } from "@/lib/pantallas-b";

const clip = (id: string, bruto_id: string, inicio_s: number, fin_s: number, puntuacion: number | null) => ({ id, bruto_id, inicio_s, fin_s, puntuacion });

describe("indicesDeClips", () => {
  it("el editado (más nuevo, primero en la lista) lleva el número de su original y el original no cambia", () => {
    const lista = [clip("ED", "B1", 0, 45, null), clip("OR", "B1", 0, 45, 74)];
    const n = indicesDeClips(lista);
    expect(n.get("OR")).toBe(0);
    expect(n.get("ED")).toBe(0);
  });

  it("dentro de un bruto se numera por el inicio, sin importar el orden de la lista; editar no mueve a los demás", () => {
    const antes = indicesDeClips([clip("C3", "B1", 60, 90, 50), clip("C1", "B1", 0, 30, 80), clip("C2", "B1", 30, 60, 70)]);
    expect([antes.get("C1"), antes.get("C2"), antes.get("C3")]).toEqual([0, 1, 2]);
    const despues = indicesDeClips([clip("ED", "B1", 30, 60, null), clip("C3", "B1", 60, 90, 50), clip("C1", "B1", 0, 30, 80), clip("C2", "B1", 30, 60, 70)]);
    expect([despues.get("C1"), despues.get("C2"), despues.get("ED"), despues.get("C3")]).toEqual([0, 1, 1, 2]);
  });

  it("cada bruto empieza en 1 (índice 0)", () => {
    const n = indicesDeClips([clip("A", "B1", 10, 20, 1), clip("B", "B2", 50, 60, 1), clip("C", "B2", 0, 10, 1)]);
    expect([n.get("A"), n.get("C"), n.get("B")]).toEqual([0, 0, 1]);
  });
});

describe("Versiones y Publicar numeran con indicesDeClips, no con la posición en la lista", () => {
  for (const archivo of ["BVersiones.tsx", "CPublicar.tsx"]) {
    it(archivo, () => {
      const fuente = fs.readFileSync(path.resolve(__dirname, "../../src/componentes", archivo), "utf8");
      expect(fuente).toContain("indicesDeClips(");
      expect(fuente).not.toMatch(/etiquetaClip\(c, i[,)]/);
    });
  }
});
