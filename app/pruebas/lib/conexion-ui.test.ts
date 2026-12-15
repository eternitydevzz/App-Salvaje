// B8 · regla 22 (FR-045): cuándo un fallo se enseña como «sin conexión» con Reintentar.
import { describe, it, expect } from "vitest";
import { esSinConexion } from "@/lib/conexion-ui";

describe("conexion-ui · B8 sin conexión", () => {
  it("es sin conexión si la API dice sin_conexion, aunque el navegador crea tener red", () => {
    expect(esSinConexion({ codigo: "sin_conexion" }, true)).toBe(true);
  });
  it("cualquier fallo con el navegador sin red cuenta como sin conexión (cubre claude -p)", () => {
    expect(esSinConexion({ codigo: "respuesta_invalida" }, false)).toBe(true);
    expect(esSinConexion({ codigo: "error_red" }, false)).toBe(true);
  });
  it("con red, los demás fallos no son sin conexión; sin fallo, tampoco", () => {
    expect(esSinConexion({ codigo: "respuesta_invalida" }, true)).toBe(false);
    expect(esSinConexion({ codigo: "sin_respuesta" }, true)).toBe(false);
    expect(esSinConexion(null, false)).toBe(false);
    expect(esSinConexion(undefined, true)).toBe(false);
  });
});
