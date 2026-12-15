// F7 (V2-FR-060): estilos en carpetas y subcarpetas (Viral, Motion, Talking head, Clientes/<cliente>).
import { describe, it, expect } from "vitest";
import { CARPETAS_BASE, normalizarCarpeta, arbolDeEstilos } from "@/lib/estilos-carpetas";

describe("normalizarCarpeta", () => {
  it("admite carpetas y subcarpetas y quita espacios de sobra", () => {
    expect(normalizarCarpeta("Viral")).toBe("Viral");
    expect(normalizarCarpeta("  Talking head / Entrevistas  ")).toBe("Talking head/Entrevistas");
    expect(normalizarCarpeta("Clientes/Hugo · Digital Guidance")).toBe("Clientes/Hugo · Digital Guidance");
  });

  it("rechaza vacías, con «..», demasiado hondas o largas", () => {
    for (const mal of ["", "   ", "Viral/../x", "./Viral", "a/b/c/d", "x".repeat(41), "Viral//x", "Vi\nral"]) {
      expect(normalizarCarpeta(mal), mal).toBeNull();
    }
  });
});

describe("arbolDeEstilos", () => {
  const e = (id: string, carpeta: string) => ({ id, nombre: id, carpeta_menu: carpeta });

  it("las carpetas base salen siempre, en su orden, y Clientes/<cliente> si hay cliente", () => {
    const arbol = arbolDeEstilos([], { cliente: "Hugo" });
    expect(arbol.map((c) => c.ruta)).toEqual([...CARPETAS_BASE, "Clientes"]);
    expect(arbol.at(-1)!.subcarpetas.map((c) => c.ruta)).toEqual(["Clientes/Hugo"]);
    expect(arbolDeEstilos([]).map((c) => c.ruta)).toEqual([...CARPETAS_BASE]);
  });

  it("cada estilo va en su carpeta o subcarpeta y cuenta en sus padres", () => {
    const arbol = arbolDeEstilos([e("a", "Viral"), e("b", "Viral/Ganchos"), e("c", "Motion"), e("d", "Raros")]);
    const viral = arbol.find((c) => c.ruta === "Viral")!;
    expect(viral.estilos.map((x) => x.id)).toEqual(["a"]);
    expect(viral.subcarpetas[0]).toMatchObject({ ruta: "Viral/Ganchos", nombre: "Ganchos" });
    expect(viral.total).toBe(2);
    expect(arbol.find((c) => c.ruta === "Raros")!.total).toBe(1);
  });

  it("una carpeta que no vale cae en Viral", () => {
    const arbol = arbolDeEstilos([e("x", "../fuera")]);
    expect(arbol.find((c) => c.ruta === "Viral")!.estilos.map((x) => x.id)).toEqual(["x"]);
  });
});
