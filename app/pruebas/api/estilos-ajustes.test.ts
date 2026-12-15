// GET/PUT /api/estilos/:id/ajustes: el panel de ajustes del estilo (14-dic).
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as ajustes from "@/app/api/estilos/[id]/ajustes/route";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
const T = "2026-12-01T00:00:00Z";

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});

function estilo(spec: Record<string, unknown>, estado = "validado"): string {
  const id = nuevoId();
  const m = db.prepare("SELECT id FROM marca").get() as { id: string };
  const p = db.prepare("SELECT id FROM persona").get() as { id: string };
  fs.mkdirSync(path.join(datos, "estilos", id), { recursive: true });
  fs.writeFileSync(path.join(datos, "estilos", id, "spec.json"), JSON.stringify(spec));
  db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en) VALUES (?, ?, ?, 'Copiado', ?, 'reelkit', ?, ?, ?)").run(id, m.id, p.id, `estilos/${id}`, estado, T, T);
  return id;
}

const spec = (id: string) => JSON.parse(fs.readFileSync(path.join(datos, "estilos", id, "spec.json"), "utf8"));

describe("/api/estilos/:id/ajustes", () => {
  it("GET da los ajustes y PUT los guarda en el spec sin cambiar el estado del estilo", async () => {
    const id = estilo({ look: { caption: { size: 84 } }, graficos: { cada_s: 8, tipos: ["nota"] }, cta: { keyword: "PALABRA" } });
    const g = await ajustes.GET(peticion("GET", `/api/estilos/${id}/ajustes`, { cookie }), params({ id }));
    expect((await g.json()).ajustes).toMatchObject({ tam_subtitulos: 84, graficos: true, graficos_cada_s: 8 });
    const p = await ajustes.PUT(peticion("PUT", `/api/estilos/${id}/ajustes`, { cookie, cuerpo: { tam_subtitulos: 110, graficos_cada_s: 5 } }), params({ id }));
    expect(p.status, await p.clone().text()).toBe(200);
    expect((await p.json()).ajustes).toMatchObject({ tam_subtitulos: 110, graficos_cada_s: 5 });
    expect(spec(id)).toMatchObject({ look: { caption: { size: 110 } }, graficos: { cada_s: 5, tipos: ["nota"] }, cta: { keyword: "PALABRA" } });
    expect((db.prepare("SELECT estado FROM estilo WHERE id = ?").get(id) as { estado: string }).estado).toBe("validado");
  });

  it("400 datos_invalidos con el campo y mensaje en inglés; el spec no cambia", async () => {
    const id = estilo({ look: { caption: { size: 84 } } });
    const p = await ajustes.PUT(peticion("PUT", `/api/estilos/${id}/ajustes`, { cookie, cuerpo: { tam_subtitulos: 999 } }), params({ id }));
    expect(p.status).toBe(400);
    const e = (await p.json()).error;
    expect(e).toMatchObject({ codigo: "datos_invalidos", campo: "tam_subtitulos" });
    expect(e.mensaje_en).toBeTruthy();
    expect(spec(id).look.caption.size).toBe(84);
  });

  it("404 con un estilo que no existe y 401 sin sesión", async () => {
    expect((await ajustes.GET(peticion("GET", "/api/estilos/NOEXISTE/ajustes", { cookie }), params({ id: "NOEXISTE" }))).status).toBe(404);
    expect((await ajustes.GET(peticion("GET", "/api/estilos/x/ajustes"), params({ id: "x" }))).status).toBe(401);
  });
});
