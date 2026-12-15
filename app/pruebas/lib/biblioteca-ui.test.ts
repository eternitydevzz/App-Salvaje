// Lógica pura de la interfaz de P7: agrupar los guiones guardados por estructura (regla 27) y
// sacar las descripciones guardadas de las versiones de un clip (regla 28).
import { describe, it, expect } from "vitest";
import { agruparGuiones } from "@/componentes/PBiblioteca";
import { descripcionesGuardadas } from "@/componentes/PDescripciones";

const E = (id: string) => ({ id, video_competencia_id: null, nombre: id, pasos: [], creado_en: "2026-12-01T00:00:00Z" });
const G = (id: string, estructura_id: string | null) => ({ id, estructura_id, tema: "t", texto: "x", version: 1, creado_en: "2026-12-01T00:00:00Z" });

describe("agruparGuiones", () => {
  it("reparte los guiones por estructura sin cambiar su orden; los que no tienen estructura listada van a sueltos", () => {
    const r = agruparGuiones([E("e1"), E("e2")], [G("g1", "e2"), G("g2", "e1"), G("g3", null), G("g4", "e2"), G("g5", "borrada")]);
    expect(r.porEstructura.e1.map((g) => g.id)).toEqual(["g2"]);
    expect(r.porEstructura.e2.map((g) => g.id)).toEqual(["g1", "g4"]);
    expect(r.sueltos.map((g) => g.id)).toEqual(["g3", "g5"]);
  });

  it("una estructura sin guiones tiene su lista vacía", () => {
    expect(agruparGuiones([E("e1")], []).porEstructura).toEqual({ e1: [] });
  });
});

describe("descripcionesGuardadas", () => {
  const V = (id: string, gancho: string | null, descripcion: string | null) => ({ id, formato: "base", limpio: true, gancho, descripcion });

  it("devuelve las versiones con gancho y descripción, con su número en el clip", () => {
    const r = descripcionesGuardadas([V("a", null, null), V("b", "Gancho", "Texto\n\n#a #b #c #d #e"), V("c", "Otro", "Más")]);
    expect(r).toEqual([
      { id: "b", formato: "base", gancho: "Gancho", descripcion: "Texto\n\n#a #b #c #d #e", n: 2 },
      { id: "c", formato: "base", gancho: "Otro", descripcion: "Más", n: 3 },
    ]);
  });

  it("sin ninguna descripción escrita, null", () => {
    expect(descripcionesGuardadas([V("a", null, null), V("b", "Solo gancho", null)])).toBeNull();
    expect(descripcionesGuardadas([])).toBeNull();
  });
});
