// FR-040 (P5 de la matriz de A1): marca y persona desde el día uno. Con todas las migraciones aplicadas, cada tabla de
// negocio lleva `marca_id` y `persona_id` (data-model.md: «toda tabla de negocio lleva marca_id y persona_id»), además de
// `creado_en`, `actualizado_en` y `eliminado_en` (sincronizable). Las exentas van en una lista explícita, cada una con su
// motivo; una tabla nueva sin esas columnas hace fallar la prueba hasta que se añadan o se justifique aquí.
import { describe, it, expect } from "vitest";
import { baseDePrueba } from "../ayuda";

/** Tablas que no llevan `marca_id` ni `persona_id`, y por qué. */
const EXENTAS_DE_LAS_DOS: Record<string, string> = {
  migracion: "registro interno de las migraciones aplicadas: es del esquema, no de una marca ni de una persona",
  persona: "es la propia persona (su id es el persona_id de las demás); en la v1 no pertenece a una marca",
  marca: "es la propia marca (su id es el marca_id de las demás)",
  sesion_central: "v2 (0021): sesión de este equipo con el central; es de la persona (persona_id) y su cliente_activo hace de marca",
  bandeja_central: "v2 (0023): cola de salida hacia el central; cada fila lleva su cliente y su persona dentro del JSON que se envía",
};

/** Tablas que no son sincronizables (sin eliminado_en): se borran de verdad, y por qué. */
const EXENTAS_DE_SINCRONIZAR: Record<string, string> = {
  sesion_central: "v2 (0021): guarda tokens del central cifrados; al salir o caducar se borra la fila (no se deja ni borrada lógicamente)",
  bandeja_central: "v2 (0023): una fila enviada al central sale de la bandeja; lo enviado ya vive en su tabla local y en el central",
};

/** Tablas que llevan `marca_id` pero no `persona_id`, y por qué. */
const EXENTAS_DE_PERSONA: Record<string, string> = {
  // Ninguna: `ubicacion` ganó persona_id en la migración 0018 (FR-040, diseño 2026-12-14-fr040-fr016).
};

const SINCRONIZABLE = ["creado_en", "actualizado_en", "eliminado_en"];

function esquema(): Map<string, string[]> {
  const db = baseDePrueba();
  const tablas = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[]).map((t) => t.name);
  return new Map(tablas.map((t) => [t, (db.prepare(`PRAGMA table_info("${t}")`).all() as { name: string }[]).map((c) => c.name)]));
}

describe("FR-040: marca_id y persona_id en las tablas de negocio", () => {
  const tablas = esquema();

  it("hay tablas (las migraciones se aplicaron) y las exentas existen de verdad (no se quedan nombres viejos en la lista)", () => {
    expect(tablas.size).toBeGreaterThan(15);
    for (const t of [...Object.keys(EXENTAS_DE_LAS_DOS), ...Object.keys(EXENTAS_DE_PERSONA), ...Object.keys(EXENTAS_DE_SINCRONIZAR)]) expect(tablas.has(t), t).toBe(true);
  });

  it("toda tabla no exenta lleva marca_id y persona_id", () => {
    const faltan: string[] = [];
    for (const [t, columnas] of tablas) {
      if (t in EXENTAS_DE_LAS_DOS) continue;
      if (!columnas.includes("marca_id")) faltan.push(`${t}.marca_id`);
      if (!(t in EXENTAS_DE_PERSONA) && !columnas.includes("persona_id")) faltan.push(`${t}.persona_id`);
    }
    expect(faltan).toEqual([]);
  });

  it("las exentas siguen sin esas columnas (si alguna las gana, se quita de la lista)", () => {
    for (const t of Object.keys(EXENTAS_DE_LAS_DOS)) {
      const c = tablas.get(t)!;
      expect(c.includes("marca_id") && c.includes("persona_id"), t).toBe(false);
    }
    for (const t of Object.keys(EXENTAS_DE_PERSONA)) expect(tablas.get(t)!.includes("persona_id"), t).toBe(false);
  });

  it("toda tabla es sincronizable: creado_en, actualizado_en y eliminado_en", () => {
    const faltan: string[] = [];
    for (const [t, columnas] of tablas) {
      if (t in EXENTAS_DE_SINCRONIZAR) continue;
      for (const c of SINCRONIZABLE) if (!columnas.includes(c)) faltan.push(`${t}.${c}`);
    }
    expect(faltan).toEqual([]);
  });
});
