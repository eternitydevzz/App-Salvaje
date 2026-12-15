// Diseño 2026-12-14 broll: Claude elige el B-roll de cada clip; la app lo limpia antes de resolverlo.
import { describe, it, expect } from "vitest";
import { limpiarBrollClip, promptBroll, validarBrollEstilo } from "@/lib/broll";

describe("validarBrollEstilo", () => {
  it("cada_s de 3 a 20 y fuentes de la lista", () => {
    const e: string[] = [];
    validarBrollEstilo({ cada_s: 5, fuentes: ["stock", "bruto"] }, e);
    expect(e).toEqual([]);
    validarBrollEstilo({ cada_s: 1, fuentes: ["tiktok"], x: 1 }, e);
    expect(e.join(" ")).toMatch(/broll\.cada_s/);
    expect(e.join(" ")).toMatch(/broll\.fuentes/);
    expect(e.join(" ")).toMatch(/broll\.x/);
  });
});

describe("limpiarBrollClip", () => {
  it("se queda con los planos que valen para las fuentes y brutos que hay", () => {
    const r = limpiarBrollClip(
      [
        { t: 3, dur: 1.5, fuente: "stock", buscar: "city night skyline" },
        { t: 6, dur: 2, fuente: "bruto", bruto_id: "B1", desde: 4 },
        { t: 9, dur: 2, fuente: "bruto", bruto_id: "OTRO", desde: 1 }, // no es un candidato
        { t: 12, dur: 2, fuente: "captura" }, // el estilo no la usa
        { t: 15, dur: 2, fuente: "stock", buscar: "" }, // sin búsqueda
        { t: 99, dur: 2, fuente: "stock", buscar: "x" }, // fuera del clip
      ],
      { fuentes: ["stock", "bruto"], brutos: { B1: 30 }, duracion: 30 },
    );
    expect(r.lista).toEqual([
      { t: 3, dur: 1.5, fuente: "stock", buscar: "city night skyline" },
      { t: 6, dur: 2, fuente: "bruto", bruto_id: "B1", desde: 4 },
    ]);
    expect(r.errores).toHaveLength(4);
  });
});

describe("limpiarBrollClip con capturas de páginas oficiales (FR-043)", () => {
  it("una captura vale si es de una página del clip con captura; si no, se explica", () => {
    const r = limpiarBrollClip(
      [
        { t: 4, dur: 2, fuente: "captura", captura: "p2" },
        { t: 9, dur: 2, fuente: "captura", captura: "p7" }, // no es de este clip
        { t: 14, dur: 2, fuente: "captura" }, // sin captura
      ],
      { fuentes: ["captura"], brutos: {}, capturas: ["p1", "p2"], duracion: 30 },
    );
    expect(r.lista).toEqual([{ t: 4, dur: 2, fuente: "captura", captura: "p2" }]);
    expect(r.errores).toHaveLength(2);
    expect(r.errores.join(" ")).toMatch(/p1, p2/);
  });
});

describe("promptBroll", () => {
  it("lleva la transcripción, las fuentes, los brutos con sus miniaturas y desde cuándo", () => {
    const p = promptBroll({ cada_s: 5, fuentes: ["stock", "bruto"] }, [{ texto: "Hola", inicio: 0.5, fin: 0.9 }], 20, 3.2, [{ id: "B1", duracion: 30, miniaturas: ["/x/m_0_3.0s.jpg"] }]);
    expect(p).toContain("[0.50] Hola");
    expect(p).toContain("B1 (30.0 s)");
    expect(p).toContain("/x/m_0_3.0s.jpg");
    expect(p).toMatch(/ninguno antes del segundo 3.2/);
    expect(p).toMatch(/en inglés/);
  });

  it("con capturas, las ofrece con lo que se dice de cada página", () => {
    const p = promptBroll({ cada_s: 5, fuentes: ["captura"] }, [{ texto: "Hola", inicio: 0.5, fin: 0.9 }], 20, 3.2, [], [{ id: "p1", nombre: "Supabase", frase: "la base de datos de Supabase" }]);
    expect(p).toContain("p1 · Supabase: «la base de datos de Supabase»");
    expect(p).toMatch(/«captura»/);
    expect(p).not.toMatch(/en inglés/); // sin stock no se habla de buscar
  });
});
