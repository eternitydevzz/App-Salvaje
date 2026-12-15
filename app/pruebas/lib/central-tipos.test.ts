// Los tipos del central (lib/central/tipos.ts) salen de los generados (tipos-db.ts, tarea A5): si cambia una columna en
// el central y se regeneran, aquí (y en `npx tsc --noEmit`) se nota. Las comprobaciones de tipos las hace tsc.
import { describe, it, expect, expectTypeOf } from "vitest";
import type { Database } from "@/lib/central/tipos-db";
import {
  ROLES,
  type Rol,
  type FilaCentral,
  type PersonaCentral,
  type ClienteCentral,
  type MembresiaCentral,
  type CuentaSocialCentral,
  type PublicacionCentral,
  type MetricaCentral,
  type EventoClipCentral,
  type EncargoCentral,
  type ActividadCentral,
  type ErrorAppCentral,
  type SolicitudAccesoCentral,
} from "@/lib/central/tipos";

type Fila<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];

describe("tipos del central", () => {
  it("cada tipo tiene exactamente las columnas de su tabla generada", () => {
    expectTypeOf<keyof PersonaCentral>().toEqualTypeOf<keyof Fila<"persona">>();
    expectTypeOf<keyof ClienteCentral>().toEqualTypeOf<keyof Fila<"cliente">>();
    expectTypeOf<keyof MembresiaCentral>().toEqualTypeOf<keyof Fila<"membresia">>();
    expectTypeOf<keyof CuentaSocialCentral>().toEqualTypeOf<keyof Fila<"cuenta_social">>();
    expectTypeOf<keyof PublicacionCentral>().toEqualTypeOf<keyof Fila<"publicacion">>();
    expectTypeOf<keyof MetricaCentral>().toEqualTypeOf<keyof Fila<"metrica">>();
    expectTypeOf<keyof EventoClipCentral>().toEqualTypeOf<keyof Fila<"evento_clip">>();
    expectTypeOf<keyof EncargoCentral>().toEqualTypeOf<keyof Fila<"encargo">>();
    expectTypeOf<keyof ActividadCentral>().toEqualTypeOf<keyof Fila<"actividad">>();
    expectTypeOf<keyof ErrorAppCentral>().toEqualTypeOf<keyof Fila<"error_app">>();
    expectTypeOf<keyof SolicitudAccesoCentral>().toEqualTypeOf<keyof Fila<"solicitud_acceso">>();
    expectTypeOf<FilaCentral<"ajuste_global">>().toEqualTypeOf<Fila<"ajuste_global">>();
  });

  it("solicitud_acceso lleva cliente_id, rol y responsable_id (desvío 2 del contrato)", () => {
    expectTypeOf<SolicitudAccesoCentral["cliente_id"]>().toEqualTypeOf<string | null>();
    expectTypeOf<SolicitudAccesoCentral["rol"]>().toEqualTypeOf<Exclude<Rol, "superadmin"> | null>();
    expectTypeOf<SolicitudAccesoCentral["responsable_id"]>().toEqualTypeOf<string | null>();
    expectTypeOf<SolicitudAccesoCentral["estado"]>().toEqualTypeOf<"pendiente" | "aprobada" | "rechazada">();
  });

  it("las columnas con check del central siguen siendo uniones cerradas", () => {
    expectTypeOf<PersonaCentral["estado"]>().toEqualTypeOf<"pendiente" | "activa" | "bloqueada">();
    expectTypeOf<MembresiaCentral["rol"]>().toEqualTypeOf<Exclude<Rol, "superadmin">>();
    expectTypeOf<EncargoCentral["estado"]>().toEqualTypeOf<"pendiente" | "en_curso" | "hecho" | "fallido">();
    expectTypeOf<EncargoCentral["datos"]>().toEqualTypeOf<Record<string, unknown>>();
    expectTypeOf<PublicacionCentral["tipo"]>().toEqualTypeOf<"trial" | "feed" | "carrusel" | "fijado">();
    expectTypeOf<CuentaSocialCentral["red"]>().toEqualTypeOf<"instagram" | "tiktok" | "youtube" | "facebook">();
  });

  it("los 6 roles", () => {
    expect(ROLES).toEqual(["superadmin", "admin", "director", "admin_clippers", "clipper", "usuario"]);
  });
});
