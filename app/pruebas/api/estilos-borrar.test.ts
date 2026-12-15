// DELETE /api/estilos/:id (contrato, regla 29, P8): borrado lógico que deja la carpeta y libera el nombre.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as estilos from "@/app/api/estilos/route";
import * as estilo from "@/app/api/estilos/[id]/route";
import * as validar from "@/app/api/estilos/[id]/validar/route";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});

const marca = () => (db.prepare("SELECT id FROM marca LIMIT 1").get() as { id: string }).id;
const persona = () => (db.prepare("SELECT id FROM persona LIMIT 1").get() as { id: string }).id;

/** Estilo con su carpeta (spec y muestra de mentira: el borrado no los lee). */
function estiloDePrueba(id: string, nombre: string, marca_id = marca()): string {
  const dir = path.join(datos, "estilos", id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "spec.json"), "{}");
  fs.writeFileSync(path.join(dir, "muestra.mp4"), "x");
  db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'reelkit', 'borrador', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')").run(
    id, marca_id, persona(), nombre, `estilos/${id}`,
  );
  return dir;
}

const borrar = (id: string, conCookie = true) => estilo.DELETE(peticion("DELETE", `/api/estilos/${id}`, conCookie ? { cookie } : {}), params({ id }));

describe("DELETE /api/estilos/:id", () => {
  it("200 con el estilo público, pone eliminado_en, deja la carpeta y sale de la lista", async () => {
    const dir = estiloDePrueba("E1", "Limpio");
    const r = await borrar("E1");
    expect(r.status, await r.clone().text()).toBe(200);
    const { estilo: e } = await r.json();
    expect(Object.keys(e).sort()).toEqual(["creado_en", "estado", "id", "motor", "nombre", "validado_en"]);
    expect(e).toMatchObject({ id: "E1", nombre: "Limpio", motor: "reelkit", estado: "borrador" });
    expect((db.prepare("SELECT eliminado_en FROM estilo WHERE id = 'E1'").get() as { eliminado_en: string | null }).eliminado_en).toBeTruthy();
    expect(fs.readdirSync(dir).sort()).toEqual(["muestra.mp4", "spec.json"]);
    const lista = (await (await estilos.GET(peticion("GET", "/api/estilos", { cookie }))).json()).estilos as { id: string }[];
    expect(lista.map((x) => x.id)).not.toContain("E1"); // queda solo el estilo de serie (regla 48)
  });

  it("deja libre el nombre: se puede crear otro estilo igual", async () => {
    estiloDePrueba("E1", "Limpio");
    expect((await borrar("E1")).status).toBe(200);
    const nombres = db.prepare("SELECT nombre FROM estilo WHERE marca_id = ? AND eliminado_en IS NULL").all(marca());
    expect(nombres).toEqual([]);
  });

  it("404 si no existe, es de otra marca o ya está borrado; un borrado ya no se valida", async () => {
    const otra = "M-OTRA";
    db.prepare("INSERT INTO marca (id, nombre, creado_en, actualizado_en) VALUES (?, 'Otra', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')").run(otra);
    estiloDePrueba("E2", "Ajeno", otra);
    estiloDePrueba("E3", "Mío");
    for (const id of ["NO-EXISTE", "E2"]) {
      const r = await borrar(id);
      expect(r.status).toBe(404);
      expect((await r.json()).error.codigo).toBe("no_encontrado");
    }
    expect((await borrar("E3")).status).toBe(200);
    const r = await borrar("E3");
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe("no_encontrado");
    const v = await validar.POST(peticion("POST", "/api/estilos/E3/validar", { cookie }), params({ id: "E3" }));
    expect(v.status).toBe(404);
    expect((db.prepare("SELECT eliminado_en FROM estilo WHERE id = 'E2'").get() as { eliminado_en: string | null }).eliminado_en).toBeNull();
  });

  it("queda en actividad como estilo.borrar (también el 404)", async () => {
    estiloDePrueba("E1", "Limpio");
    await borrar("E1");
    await borrar("E1");
    const filas = db.prepare("SELECT resultado FROM actividad WHERE tipo = 'estilo.borrar' ORDER BY rowid").all() as { resultado: string }[];
    expect(filas.map((f) => f.resultado)).toEqual(["ok", "error 404"]);
  });

  it("401 sin sesión", async () => {
    estiloDePrueba("E1", "Limpio");
    const r = await borrar("E1", false);
    expect(r.status).toBe(401);
    expect((await r.json()).error.codigo).toBe("sin_sesion");
    expect((db.prepare("SELECT eliminado_en FROM estilo WHERE id = 'E1'").get() as { eliminado_en: string | null }).eliminado_en).toBeNull();
  });
});
