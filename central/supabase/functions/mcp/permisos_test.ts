// La tabla de permisos de la función mcp es una copia de app/src/lib/permisos.ts (Deno no carga la app tal cual).
// Esta prueba compara las dos celda a celda: si alguien cambia una y no la otra, falla.
import { assert, assertEquals } from "./afirmar.ts";
import * as app from "@/lib/permisos.ts";
import { ACCIONES, accionDe, PERMISOS_CLAVE, permitido, puede, ROLES } from "./permisos.ts";

Deno.test("misma lista de acciones que la app", () => {
  assertEquals([...ACCIONES], [...app.ACCIONES]);
});

Deno.test("puede() da lo mismo que la app en cada rol, acción y en prueba / con check", () => {
  for (const rol of [...ROLES, null]) {
    for (const accion of ACCIONES) {
      for (const enPrueba of [true, false, undefined]) {
        assertEquals(puede(rol, accion, { enPrueba }), app.puede(rol, accion, { enPrueba }), `${rol} · ${accion} · ${enPrueba}`);
      }
    }
  }
});

Deno.test("cada permiso de clave apunta a una acción de la tabla", () => {
  assertEquals([...PERMISOS_CLAVE], ["leer_metricas", "leer_clippers", "crear_versiones", "publicar", "gestionar_cuentas", "ver_logs"]);
  for (const p of PERMISOS_CLAVE) assert((ACCIONES as readonly string[]).includes(accionDe(p)));
});

Deno.test("manda el menor: la clave sin el permiso no deja, aunque el rol sí", () => {
  assertEquals(permitido(["leer_metricas"], "publicar", "director", false), false);
  assertEquals(permitido(["leer_metricas", "publicar"], "publicar", "director", false), true);
});

Deno.test("manda el menor: el rol sin la acción no deja, aunque la clave sí (el rol bajó)", () => {
  assertEquals(permitido(["ver_logs"], "ver_logs", "admin", false), true);
  assertEquals(permitido(["ver_logs"], "ver_logs", "clipper", false), false);
  assertEquals(permitido(["publicar"], "publicar", "clipper", true), false);
  assertEquals(permitido(["publicar"], "publicar", "clipper", false), true);
  assertEquals(permitido(["leer_metricas"], "leer_metricas", null, false), false);
});
