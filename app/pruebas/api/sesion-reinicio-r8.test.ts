// Regla 8 del contrato, cambiada por el dueño el 2026-12-12 (hallazgo 2 del recorrido, informe 32 §9): las sesiones se
// guardan en la base (tabla `sesion`, migración 0008), solo con la huella SHA-256 del token. Al reiniciar la app (otro
// proceso sobre la misma base) la cookie sigue valiendo; salir, recuperar la cuenta o caducar la cierran (eliminado_en).
import { describe, it, expect, beforeEach, vi } from "vitest";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as marca from "@/app/api/marca/route";
import { createHash } from "node:crypto";
import { cerrarSesionesDe } from "@/lib/sesion";
import type Database from "better-sqlite3";

let db: Database.Database;
const CUENTA = { email: "ana@ejemplo.com", contrasena: "contrasena-larga" };

beforeEach(() => {
  ({ db } = prepararApp());
});

const entrar = async (rutas: typeof sesion = sesion) => cookieDe(await rutas.POST(peticion("POST", "/api/sesion", { cuerpo: CUENTA })));
const leerMarca = (cookie: string, rutas: typeof marca = marca) => rutas.GET(peticion("GET", "/api/marca", { cookie }));
/** Como reiniciar la app: módulos cargados de nuevo (nada en memoria) sobre la misma base. */
async function reiniciar() {
  vi.resetModules();
  const base = await import("@/lib/base");
  base.fijarBase(db);
  return { marca: await import("@/app/api/marca/route"), sesion: await import("@/app/api/sesion/route") };
}

describe("regla 8: la sesión sobrevive a un reinicio", () => {
  it("tras reiniciar, la misma cookie sigue valiendo (200) sin volver a entrar", async () => {
    const cookie = await entrar();
    expect((await leerMarca(cookie)).status).toBe(200);
    const nuevo = await reiniciar();
    expect((await leerMarca(cookie, nuevo.marca)).status).toBe(200);
  });

  it("en la base solo queda la huella SHA-256 del token, nunca el token", async () => {
    const cookie = await entrar();
    const token = cookie.split("=")[1];
    const huella = createHash("sha256").update(token).digest("hex");
    expect(db.prepare("SELECT huella FROM sesion").all()).toEqual([{ huella }]);
    const tablas = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name);
    for (const t of tablas) expect(JSON.stringify(db.prepare(`SELECT * FROM "${t}"`).all()).includes(token), `el token aparece en ${t}`).toBe(false);
  });

  it("al salir, la cookie deja de valer también tras reiniciar", async () => {
    const cookie = await entrar();
    expect((await sesion.DELETE(peticion("DELETE", "/api/sesion", { cookie }))).status).toBeLessThan(300);
    expect((await leerMarca(cookie)).status).toBe(401);
    const nuevo = await reiniciar();
    expect((await leerMarca(cookie, nuevo.marca)).status).toBe(401);
    expect(db.prepare("SELECT COUNT(*) n FROM sesion WHERE eliminado_en IS NULL").get()).toEqual({ n: 0 });
  });

  it("una sesión caducada da 401 y queda cerrada", async () => {
    const cookie = await entrar();
    db.prepare("UPDATE sesion SET caduca_en = '2000-01-01T00:00:00.000Z'").run();
    expect((await leerMarca(cookie)).status).toBe(401);
    expect(db.prepare("SELECT COUNT(*) n FROM sesion WHERE eliminado_en IS NULL").get()).toEqual({ n: 0 });
  });

  it("cerrar las sesiones de una persona (recuperar la cuenta) las cierra todas", async () => {
    const c1 = await entrar();
    const c2 = await entrar();
    cerrarSesionesDe((db.prepare("SELECT id FROM persona").get() as { id: string }).id);
    expect((await leerMarca(c1)).status).toBe(401);
    expect((await leerMarca(c2)).status).toBe(401);
  });
});
