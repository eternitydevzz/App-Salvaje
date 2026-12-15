import { describe, it, expect } from "vitest";
import { cuerpoAjustes, IDIOMAS_GENERADOS } from "@/lib/configuracion-ui";

describe("configuracion-ui · A4 Ajustes", () => {
  it("ofrece los 4 idiomas de los textos generados (FR-008)", () => {
    expect(IDIOMAS_GENERADOS).toEqual(["neutro", "latino", "es-ES", "en"]);
  });
  it("arma el cuerpo de PUT /api/marca con el idioma y el tope como entero", () => {
    expect(cuerpoAjustes("latino", " 300 ")).toEqual({ ok: true, cuerpo: { idioma_textos: "latino", tope_creditos_mes: 300 } });
    expect(cuerpoAjustes("en", "0")).toEqual({ ok: true, cuerpo: { idioma_textos: "en", tope_creditos_mes: 0 } });
  });
  it("un tope vacío quita el tope (null)", () => {
    expect(cuerpoAjustes("neutro", "   ")).toEqual({ ok: true, cuerpo: { idioma_textos: "neutro", tope_creditos_mes: null } });
  });
  it("rechaza un tope que no es entero ≥ 0 y un idioma desconocido, sin llamar a la API", () => {
    for (const malo of ["-1", "1.5", "abc", "1e3", "12abc"]) expect(cuerpoAjustes("neutro", malo)).toEqual({ ok: false, error: "tope" });
    expect(cuerpoAjustes("fr", "10")).toEqual({ ok: false, error: "idioma" });
  });
});

import { resumenLimpieza, cuerpoConfirmarLimpieza } from "@/lib/configuracion-ui";

describe("configuracion-ui · B7 Limpiar lo publicado (regla 21)", () => {
  it("resume la vista previa: cuántos vídeos y cuánto ocupan, y si hay algo que limpiar", () => {
    const vista = { archivos: [{ version_id: "a", ruta: "v/a.mp4", bytes: 1024 ** 2 }, { version_id: "b", ruta: "v/b.mp4", bytes: 1024 ** 2 / 2 }], total_bytes: 1.5 * 1024 ** 2, token_confirmacion: "conf_x" };
    expect(resumenLimpieza(vista, "es")).toEqual({ vacia: false, n: 2, tamano: "1,5 MB" });
    expect(resumenLimpieza(vista, "en")).toEqual({ vacia: false, n: 2, tamano: "1.5 MB" });
    expect(resumenLimpieza({ archivos: [], total_bytes: 0, token_confirmacion: "conf_y" }, "es")).toEqual({ vacia: true, n: 0, tamano: "0 B" });
  });
  it("el cuerpo de la confirmación lleva confirmar:true y el token de la vista previa", () => {
    expect(cuerpoConfirmarLimpieza({ token_confirmacion: "conf_x" })).toEqual({ confirmar: true, token_confirmacion: "conf_x" });
  });
});
