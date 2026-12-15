// P6 · En simulación (MCLIPS_SIMULAR=1) la clave maestra vive en el servicio «maestria-clips-simulacion», nunca en «maestria-clips».
// La prueba usa un ejecutor falso: nunca llama a `security` ni toca el llavero real.
import { afterEach, describe, expect, it } from "vitest";
import { claveDelLlaveroMac, servicioLlavero } from "../../src/lib/cifrado";

type Orden = (programa: string, args: string[], entrada?: string) => string;

const original = process.env.MCLIPS_SIMULAR;
afterEach(() => {
  if (original === undefined) delete process.env.MCLIPS_SIMULAR;
  else process.env.MCLIPS_SIMULAR = original;
});

function servicioPedido(): { servicios: string[]; entradas: string[]; ejecutar: Orden } {
  const servicios: string[] = [];
  const entradas: string[] = [];
  const ejecutar: Orden = (programa, args, entrada) => {
    expect(programa).toBe("security");
    const i = args.indexOf("-s");
    if (i >= 0) servicios.push(args[i + 1]);
    if (entrada) entradas.push(entrada);
    if (args[0] === "find-generic-password") throw Object.assign(new Error("no existe"), { status: 44 });
    return "";
  };
  return { servicios, entradas, ejecutar };
}

describe("nombre del servicio del llavero", () => {
  it("con MCLIPS_SIMULAR=1 es «maestria-clips-simulacion»", () => {
    expect(servicioLlavero({ MCLIPS_SIMULAR: "1" })).toBe("maestria-clips-simulacion");
  });

  it("sin simulación sigue siendo «maestria-clips»", () => {
    expect(servicioLlavero({})).toBe("maestria-clips");
    expect(servicioLlavero({ MCLIPS_SIMULAR: "0" })).toBe("maestria-clips");
  });

  it("en simulación, leer y crear la clave usa solo el servicio de simulación (ejecutor falso)", () => {
    process.env.MCLIPS_SIMULAR = "1";
    const { servicios, entradas, ejecutar } = servicioPedido();
    expect(claveDelLlaveroMac(ejecutar).length).toBe(32);
    expect(servicios).toEqual(["maestria-clips-simulacion"]);
    expect(entradas).toHaveLength(1);
    expect(entradas[0]).toContain("-s maestria-clips-simulacion ");
    expect(entradas[0]).not.toMatch(/-s maestria-clips /);
  });
});
