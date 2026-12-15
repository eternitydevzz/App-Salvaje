import { describe, expect, it } from "vitest";
import { claveDelLlaveroMac } from "../../src/lib/cifrado";

type Orden = (programa: string, args: string[], entrada?: string) => string;

function falloCon(status: number): Error & { status: number } {
  return Object.assign(new Error("security falló"), { status });
}

describe("llavero de macOS", () => {
  it("devuelve la clave guardada sin crear otra", () => {
    const llamadas: string[] = [];
    const ejecutar: Orden = (_p, args) => {
      llamadas.push(args[0]);
      return "ab".repeat(32) + "\n";
    };
    const clave = claveDelLlaveroMac(ejecutar);
    expect(clave.length).toBe(32);
    expect(llamadas).toEqual(["find-generic-password"]);
  });

  it("crea la clave solo si el llavero dice que no existe (código 44)", () => {
    const llamadas: string[] = [];
    let todosLosArgumentos = "";
    let entradaEscrita = "";
    const ejecutar: Orden = (_p, args, entrada) => {
      llamadas.push(args[0]);
      todosLosArgumentos += args.join(" ");
      if (args[0] === "find-generic-password") throw falloCon(44);
      entradaEscrita = entrada ?? "";
      return "";
    };
    const clave = claveDelLlaveroMac(ejecutar);
    expect(clave.length).toBe(32);
    expect(llamadas).toEqual(["find-generic-password", "-i"]);
    // La clave nueva va por la entrada estándar, nunca en los argumentos (se vería con `ps`).
    expect(entradaEscrita).toContain("add-generic-password");
    expect(entradaEscrita).toContain(clave.toString("hex"));
    expect(todosLosArgumentos).not.toContain(clave.toString("hex"));
  });

  it("si guardar la clave nueva falla, el error se propaga y no se usa una clave que no quedó guardada", () => {
    const ejecutar: Orden = (_p, args) => {
      if (args[0] === "find-generic-password") throw falloCon(44);
      throw falloCon(45);
    };
    expect(() => claveDelLlaveroMac(ejecutar)).toThrow();
  });

  it("NO crea ni sobrescribe la clave si falla por otro motivo (bloqueado, acceso denegado)", () => {
    const llamadas: string[] = [];
    const ejecutar: Orden = (_p, args) => {
      llamadas.push(args[0]);
      throw falloCon(36);
    };
    expect(() => claveDelLlaveroMac(ejecutar)).toThrow(/llavero/i);
    expect(llamadas).toEqual(["find-generic-password"]);
  });
});
