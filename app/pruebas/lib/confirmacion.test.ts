import { describe, it, expect, beforeEach } from "vitest";
import { emitirToken, consumirToken, olvidarTokens, MINUTOS_VALIDEZ } from "@/lib/confirmacion";
import { ErrorApiLocal } from "@/lib/api";

beforeEach(() => olvidarTokens());
const T0 = Date.UTC(2026, 11, 8, 12, 0, 0);

describe("tokens de confirmación", () => {
  it("el token vale 10 minutos, se usa una sola vez y devuelve lo que se previsualizó", () => {
    expect(MINUTOS_VALIDEZ).toBe(10);
    const { token, caduca_en } = emitirToken("publicar", "M1", { a: 1 }, T0);
    expect(token).toMatch(/^conf_[A-Za-z0-9_-]{40,}$/);
    expect(caduca_en).toBe("2026-12-08T12:10:00.000Z");
    expect(consumirToken("publicar", "M1", token, T0 + 9 * 60_000)).toEqual({ a: 1 });
    expect(() => consumirToken("publicar", "M1", token, T0 + 9 * 60_000)).toThrow(/token/i);
  });

  it("caduca a los 10 minutos", () => {
    const { token } = emitirToken("publicar", "M1", {}, T0);
    expect(() => consumirToken("publicar", "M1", token, T0 + 10 * 60_000 + 1)).toThrowError(expect.objectContaining({ codigo: "token_caducado" }));
  });

  it("no sirve para otra acción ni para otra marca, y ese intento no lo gasta", () => {
    const { token } = emitirToken("publicar", "M1", { x: 1 }, T0);
    expect(() => consumirToken("buscar", "M1", token, T0)).toThrowError(expect.objectContaining({ codigo: "token_invalido" }));
    expect(() => consumirToken("publicar", "M2", token, T0)).toThrowError(ErrorApiLocal);
    expect(consumirToken("publicar", "M1", token, T0)).toEqual({ x: 1 });
  });

  it("un token inventado o vacío es inválido", () => {
    for (const t of ["", "conf_inventado", "x".repeat(50)]) {
      expect(() => consumirToken("publicar", "M1", t, T0)).toThrowError(expect.objectContaining({ codigo: "token_invalido" }));
    }
  });
});
