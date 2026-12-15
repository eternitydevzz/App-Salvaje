import { describe, it, expect } from "vitest";
import { seguirTrabajo } from "@/lib/seguir-trabajo";

type T = { id: string; tipo: string; estado: "en_cola" | "en_curso" | "hecho" | "fallido"; resultado: unknown };
const trabajo = (estado: T["estado"], resultado: unknown = null): T => ({ id: "t1", tipo: "transcribir", estado, resultado });

describe("seguirTrabajo", () => {
  it("espera hasta que el trabajo termina y avisa de cada cambio de estado", async () => {
    const respuestas = [trabajo("en_cola"), trabajo("en_curso"), trabajo("en_curso"), trabajo("hecho", { datos: { ok: 1 } })];
    const vistos: string[] = [];
    const r = await seguirTrabajo("t1", {
      leer: async () => ({ datos: respuestas.shift()! }),
      espera: 0,
      alCambiar: (t) => vistos.push(t.estado),
    });
    expect(r.estado).toBe("hecho");
    expect(vistos).toEqual(["en_cola", "en_curso", "hecho"]);
  });

  it("devuelve el trabajo fallido con su error, sin lanzar", async () => {
    const r = await seguirTrabajo("t1", { leer: async () => ({ datos: trabajo("fallido", { error: "No se pudo renderizar el reel." }) }), espera: 0 });
    expect(r.estado).toBe("fallido");
    expect(r.resultado).toEqual({ error: "No se pudo renderizar el reel." });
  });

  it("si la API falla lanza un error con su código", async () => {
    await expect(seguirTrabajo("t1", { leer: async () => ({ error: { codigo: "no_encontrado", mensaje: "No existe ese trabajo." } }), espera: 0 })).rejects.toMatchObject({ codigo: "no_encontrado" });
  });

  it("se rinde tras el máximo de intentos", async () => {
    await expect(seguirTrabajo("t1", { leer: async () => ({ datos: trabajo("en_curso") }), espera: 0, maxIntentos: 3 })).rejects.toMatchObject({ codigo: "tiempo_agotado" });
  });

  it("n5: avisa también cuando cambia el progreso o el paso, aunque el estado no cambie", async () => {
    const respuestas = [
      { ...trabajo("en_curso"), progreso: 0.1, paso: "cortando" },
      { ...trabajo("en_curso"), progreso: 0.1, paso: "cortando" },
      { ...trabajo("en_curso"), progreso: 0.5, paso: "cortando" },
      { ...trabajo("en_curso"), progreso: 0.5, paso: "rótulos" },
      { ...trabajo("hecho"), progreso: 1 },
    ];
    const vistos: string[] = [];
    await seguirTrabajo("t1", {
      leer: async () => ({ datos: respuestas.shift()! }),
      espera: 0,
      alCambiar: (t) => vistos.push(`${t.estado}:${t.progreso}:${t.paso ?? ""}`),
    });
    expect(vistos).toEqual(["en_curso:0.1:cortando", "en_curso:0.5:cortando", "en_curso:0.5:rótulos", "hecho:1:"]);
  });

  it("n5: sin límite por defecto mientras el trabajo siga vivo (más de 600 lecturas)", async () => {
    let n = 0;
    const r = await seguirTrabajo("t1", { leer: async () => ({ datos: ++n < 1500 ? trabajo("en_curso") : trabajo("hecho") }), espera: 0 });
    expect(r.estado).toBe("hecho");
    expect(n).toBe(1500);
  });

  it("se puede cancelar", async () => {
    const control = new AbortController();
    let llamadas = 0;
    const p = seguirTrabajo("t1", {
      leer: async () => {
        if (++llamadas === 2) control.abort();
        return { datos: trabajo("en_curso") };
      },
      espera: 0,
      senal: control.signal,
    });
    await expect(p).rejects.toMatchObject({ codigo: "cancelado" });
  });
});
