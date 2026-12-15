import { describe, it, expect, beforeEach } from "vitest";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as marca from "@/app/api/marca/route";
import * as actividad from "@/app/api/actividad/route";
import * as errores from "@/app/api/errores/route";
import * as arreglado from "@/app/api/errores/[id]/arreglado/route";
import { registrarError } from "@/lib/registro";
import type Database from "better-sqlite3";

let db: Database.Database;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
beforeEach(async () => {
  ({ db } = prepararApp());
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
  cookie = cookieDe(r);
  const { persona } = await r.json();
  ids = { persona_id: persona.id, marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id };
});

describe("GET /api/actividad", () => {
  it("lista la actividad con quién, qué y dónde; las llamadas que cambian algo quedan registradas", async () => {
    await marca.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { tono: "serio" } }));
    const r = await actividad.GET(peticion("GET", "/api/actividad", { cookie }));
    expect(r.status).toBe(200);
    const { actividad: lista } = await r.json();
    const guardar = lista.find((a: { tipo: string }) => a.tipo === "marca.guardar");
    expect(guardar).toMatchObject({ quien: "persona", donde: "PUT /api/marca", resultado: "ok" });
  });

  it("respeta el límite y el filtro por quien", async () => {
    for (let i = 0; i < 5; i++) await marca.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { tono: `t${i}` } }));
    const r = await actividad.GET(peticion("GET", "/api/actividad?limite=2&quien=persona", { cookie }));
    const { actividad: lista } = await r.json();
    expect(lista).toHaveLength(2);
    const malo = await actividad.GET(peticion("GET", "/api/actividad?quien=nadie", { cookie }));
    expect(malo.status).toBe(400);
  });

  it("sin sesión responde 401", async () => {
    expect((await actividad.GET(peticion("GET", "/api/actividad"))).status).toBe(401);
  });
});

describe("Errores", () => {
  it("lista errores con contador de repeticiones y filtra pendientes", async () => {
    registrarError(db, { ...ids, sitio: "trabajo.render", texto: "ffmpeg no encontrado" });
    registrarError(db, { ...ids, sitio: "trabajo.render", texto: "ffmpeg no encontrado" });
    registrarError(db, { ...ids, sitio: "otro", texto: "algo" });
    const r = await errores.GET(peticion("GET", "/api/errores", { cookie }));
    const { errores: lista } = await r.json();
    expect(lista).toHaveLength(2);
    const ff = lista.find((e: { sitio: string }) => e.sitio === "trabajo.render");
    expect(ff.veces).toBe(2);
    expect(ff).toHaveProperty("primero_en");
    expect(ff).toHaveProperty("ultimo_en");
  });

  it("POST /api/errores/:id/arreglado lo marca y deja rastro en Logs", async () => {
    const e = registrarError(db, { ...ids, sitio: "x", texto: "y" });
    const r = await arreglado.POST(peticion("POST", `/api/errores/${e.id}/arreglado`, { cookie }), params({ id: e.id }));
    expect(r.status).toBe(200);
    const c = await r.json();
    expect(c.arreglado_por).toBe("persona");
    const pendientes = await (await errores.GET(peticion("GET", "/api/errores?estado=pendientes", { cookie }))).json();
    expect(pendientes.errores).toHaveLength(0);
    const tipos = (db.prepare("SELECT tipo FROM actividad").all() as { tipo: string }[]).map((a) => a.tipo);
    expect(tipos).toContain("error.arreglado");
  });

  it("un id que no existe da 404", async () => {
    const r = await arreglado.POST(peticion("POST", "/api/errores/NOEXISTE/arreglado", { cookie }), params({ id: "NOEXISTE" }));
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe("no_encontrado");
  });
});
