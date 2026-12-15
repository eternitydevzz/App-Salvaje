import { describe, it, expect } from "vitest";
import { puede, quienPuedeInvitar, ACCIONES, type Accion } from "@/lib/permisos";
import { ROLES, type Rol } from "@/lib/central/tipos";
import { enlacesDe, menuDe } from "@/componentes/navegacion-v2";

// Copia literal de la tabla «5. Roles» de docs/plan-app-v2.html (una celda = una aserción).
// Orden de columnas: superadmin, admin, director, admin_clippers, clipper, usuario.
const TABLA: Record<Accion, [boolean, boolean, boolean, boolean, boolean, boolean]> = {
  ver_metricas: [true, true, true, true, true, true],
  editar: [true, true, true, false, true, false],
  publicar: [true, true, true, false, true, false], // clipper: «Tras el check» (ver abajo)
  revisar: [true, true, true, false, false, false],
  pasar_feed: [true, true, true, false, false, false],
  conectar_cuentas: [true, true, true, true, false, false],
  conectar_cuentas_propias: [true, true, true, true, true, false], // clipper: «Las suyas»
  invitar: [true, true, true, true, false, false],
  metas_pagos_configurar: [true, true, false, false, false, false],
  metas_pagos_ver: [true, true, true, true, true, false],
  crear_estilos: [true, true, true, false, false, false],
  crear_estilos_globales: [true, false, false, false, false, false],
  ver_logs: [true, true, false, false, false, false],
  crear_claves: [true, false, false, false, false, false],
  ajustes_globales: [true, false, false, false, false, false],
  // Oleada 2 (F9, V2-FR-070): quien tiene «Formación» en su menú y quien crea lecciones.
  ver_formacion: [true, true, false, true, true, false],
  crear_lecciones: [true, true, false, true, false, false],
};

describe("puede(rol, accion): tabla §5 del plan", () => {
  it("cubre todas las acciones", () => {
    expect(Object.keys(TABLA).sort()).toEqual([...ACCIONES].sort());
  });

  for (const accion of ACCIONES) {
    ROLES.forEach((rol, i) => {
      const esperado = TABLA[accion][i];
      it(`${rol} · ${accion} → ${esperado ? "sí" : "no"}`, () => {
        // El clipper con check (enPrueba: false) es el caso «sí» de publicar.
        expect(puede(rol, accion, { enPrueba: false })).toBe(esperado);
      });
    });
  }

  it("el clipper publica solo tras el check: en prueba o sin saberlo, no", () => {
    expect(puede("clipper", "publicar", { enPrueba: true })).toBe(false);
    expect(puede("clipper", "publicar")).toBe(false);
    expect(puede("clipper", "publicar", { enPrueba: false })).toBe(true);
  });

  it("en_prueba no afecta a los demás roles ni a las demás acciones", () => {
    expect(puede("director", "publicar", { enPrueba: true })).toBe(true);
    expect(puede("clipper", "editar", { enPrueba: true })).toBe(true);
  });

  it("ver_formacion es justo quien tiene «Formación» en su menú (maqueta v2)", () => {
    for (const r of ROLES) expect(puede(r, "ver_formacion")).toBe(enlacesDe(menuDe(r)).some((e) => e.href === "/formacion"));
  });

  it("sin rol (sin cliente elegido) no puede nada", () => {
    for (const a of ACCIONES) expect(puede(null, a)).toBe(false);
  });
});

describe("quienPuedeInvitar(rol)", () => {
  const casos: [Rol, Rol[]][] = [
    ["superadmin", ["admin", "director", "admin_clippers", "clipper", "usuario"]],
    ["admin", ["director", "admin_clippers", "clipper", "usuario"]],
    ["director", ["clipper"]],
    ["admin_clippers", ["clipper"]],
    ["clipper", []],
    ["usuario", []],
  ];
  for (const [rol, lista] of casos) {
    it(`${rol} → ${lista.join(", ") || "nadie"}`, () => expect(quienPuedeInvitar(rol)).toEqual(lista));
  }

  it("quien puede invitar a alguien es justo quien tiene `invitar`", () => {
    for (const r of ROLES) expect(quienPuedeInvitar(r).length > 0).toBe(puede(r, "invitar"));
  });
});
