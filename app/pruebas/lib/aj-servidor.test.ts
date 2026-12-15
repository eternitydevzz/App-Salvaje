// A11 · F1b: qué paso enseña Ajustes → Servidor central según el estado (V2-FR-090, 094 y 095).
import { describe, it, expect } from "vitest";
import { pasoServidor, type EstadoServidor } from "@/componentes/AjServidor";
import { es, en } from "@/i18n/v2/f1b";

const BASE: EstadoServidor = {
  modo: "local",
  origen: null,
  ref: null,
  url: null,
  anon_guardada: false,
  token_guardado: false,
  activo: false,
  primera_cuenta_pendiente: false,
};

describe("pasoServidor", () => {
  it("sin token: pegar el token", () => {
    expect(pasoServidor(BASE, null)).toBe("token");
  });

  it("con token y sin preparar: preparar", () => {
    expect(pasoServidor({ ...BASE, token_guardado: true, ref: "abcdefghijklmnopqrst" }, null)).toBe("preparar");
  });

  it("preparado y vacío: crear la primera cuenta", () => {
    expect(pasoServidor({ ...BASE, token_guardado: true, primera_cuenta_pendiente: true, anon_guardada: true }, null)).toBe("primera_cuenta");
  });

  it("en uso y la app trae un esquema más nuevo: «Actualizar mi Supabase»", () => {
    const activo = { ...BASE, modo: "central" as const, origen: "ajustes" as const, activo: true, token_guardado: true };
    expect(pasoServidor(activo, { al_dia: false })).toBe("actualizar");
    expect(pasoServidor(activo, { al_dia: true })).toBe("listo");
  });

  it("en uso sin token guardado: listo (para actualizar hará falta pegar otro)", () => {
    expect(pasoServidor({ ...BASE, modo: "central", activo: true }, null)).toBe("listo_sin_token");
  });

  it("puesto por variables de entorno: solo informa", () => {
    expect(pasoServidor({ ...BASE, modo: "central", origen: "entorno" }, null)).toBe("entorno");
  });
});

describe("textos de f1b", () => {
  it("las mismas claves en español e inglés, todas v2.f1b.*", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
    expect(Object.keys(es).every((k) => k.startsWith("v2.f1b."))).toBe(true);
  });
});
