import { describe, it, expect, beforeEach } from "vitest";
import type Database from "better-sqlite3";
import { baseDePrueba } from "../ayuda";
import { crearCuenta } from "@/lib/sesion";
import { registrarActividad, registrarError, marcarArreglado, listarActividad, listarErrores } from "@/lib/registro";

let db: Database.Database;
let ids: { marca_id: string; persona_id: string };

beforeEach(() => {
  db = baseDePrueba();
  const cuenta = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
  ids = { marca_id: cuenta.marca.id, persona_id: cuenta.persona.id };
});

describe("actividad", () => {
  it("registra quién, qué y dónde y lista de lo más nuevo a lo más viejo", () => {
    registrarActividad(db, { ...ids, quien: "persona", tipo: "marca.guardar", donde: "/api/marca", resultado: "ok" });
    registrarActividad(db, { ...ids, quien: "claude_mcp", tipo: "guion.crear", donde: "mcp", resultado: "ok" });
    const lista = listarActividad(db, ids.marca_id, { limite: 10 });
    expect(lista.map((a) => a.tipo).slice(0, 2)).toEqual(["guion.crear", "marca.guardar"]);
    expect(lista[0].quien).toBe("claude_mcp");
    expect(lista[0]).not.toHaveProperty("persona_id");
  });

  it("filtra por quien", () => {
    registrarActividad(db, { ...ids, quien: "persona", tipo: "a" });
    registrarActividad(db, { ...ids, quien: "sistema", tipo: "b" });
    const lista = listarActividad(db, ids.marca_id, { quien: "sistema" });
    expect(lista.every((a) => a.quien === "sistema")).toBe(true);
  });
});

describe("errores", () => {
  it("un error repetido suma veces en lugar de duplicarse", () => {
    const a = registrarError(db, { ...ids, sitio: "conexion.probar", texto: "Sin respuesta" });
    const b = registrarError(db, { ...ids, sitio: "conexion.probar", texto: "Sin respuesta" });
    expect(b.id).toBe(a.id);
    expect(b.veces).toBe(2);
    expect(listarErrores(db, ids.marca_id, {})).toHaveLength(1);
  });

  it("marcar arreglado guarda quién y cuándo; si vuelve a pasar se reabre", () => {
    const e = registrarError(db, { ...ids, sitio: "x", texto: "y" });
    const arreglado = marcarArreglado(db, ids.marca_id, e.id, "persona");
    expect(arreglado?.arreglado_en).toMatch(/Z$/);
    expect(arreglado?.arreglado_por).toBe("persona");
    expect(listarErrores(db, ids.marca_id, { soloPendientes: true })).toHaveLength(0);
    const otraVez = registrarError(db, { ...ids, sitio: "x", texto: "y" });
    expect(otraVez.veces).toBe(2);
    expect(otraVez.arreglado_en).toBeNull();
  });

  it("marcar arreglado un id que no existe devuelve null", () => {
    expect(marcarArreglado(db, ids.marca_id, "NOEXISTE", "persona")).toBeNull();
  });

  it("nunca guarda una clave en el texto del error", () => {
    const e = registrarError(db, { ...ids, sitio: "x", texto: "token sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUV" });
    expect(e.texto).not.toContain("ABCDEFGHIJKLMNOPQRSTUV");
  });
});
