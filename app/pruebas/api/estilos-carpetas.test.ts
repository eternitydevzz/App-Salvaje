// F7 (V2-FR-060): rutas de carpetas, publicar y sincronizar estilos. El central real se prueba en
// pruebas/central/estilos.test.ts; aquí, el modo local (v1 intacta) y los permisos con el doble del central.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import { DobleCentral, MATEO, ID_HUGO, ID_CRIS, activarModoCentral, desactivarModoCentral } from "../doble-central";
import * as sesion from "@/app/api/sesion/route";
import * as carpetas from "@/app/api/estilos/carpetas/route";
import * as carpeta from "@/app/api/estilos/[id]/carpeta/route";
import * as publicar from "@/app/api/estilos/[id]/publicar/route";
import * as sincronizar from "@/app/api/estilos/sincronizar/route";
import * as clientes from "@/app/api/central/clientes/route";

let db: Database.Database;
let datos: string;

function estilo(id: string, nombre: string, marca_id: string, persona_id: string, opciones: { spec?: string; carpeta_menu?: string; estado?: string } = {}): void {
  const dir = path.join(datos, "estilos", id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "spec.json"), opciones.spec ?? "{}");
  const ahora = "2026-12-01T00:00:00Z";
  db.prepare(
    "INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en, carpeta_menu) VALUES (?, ?, ?, ?, ?, 'reelkit', ?, ?, ?, ?)",
  ).run(id, marca_id, persona_id, nombre, `estilos/${id}`, opciones.estado ?? "validado", ahora, ahora, opciones.carpeta_menu ?? "Viral");
}

describe("modo local (v1)", () => {
  let cookie: string;
  const ids = () => db.prepare("SELECT m.id AS marca, p.id AS persona FROM marca m, persona p LIMIT 1").get() as { marca: string; persona: string };

  beforeEach(async () => {
    ({ db, datos } = prepararApp());
    cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  });

  it("GET /api/estilos/carpetas da el árbol con los estilos del menú; un estilo roto no aparece", async () => {
    const { marca, persona } = ids();
    estilo("E1", "Bueno", marca, persona, { carpeta_menu: "Motion/Rápidos" });
    estilo("E2", "Roto", marca, persona, { spec: "{ roto" });
    estilo("E3", "Borrador", marca, persona, { estado: "borrador" });
    const r = await carpetas.GET(peticion("GET", "/api/estilos/carpetas", { cookie }));
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.central).toBe(false);
    expect(j.carpetas.map((c: { ruta: string }) => c.ruta)).toEqual(["Viral", "Motion", "Talking head"]);
    const motion = j.carpetas.find((c: { ruta: string }) => c.ruta === "Motion");
    expect(motion.subcarpetas[0].estilos.map((e: { nombre: string }) => e.nombre)).toEqual(["Bueno"]);
    expect(JSON.stringify(j.carpetas)).not.toContain("Roto");
    expect(j.rotos.map((e: { nombre: string }) => e.nombre)).toEqual(["Roto"]);
    expect(j.puede).toEqual({ publicar_cliente: false, publicar_global: false });
  });

  it("PUT /api/estilos/:id/carpeta mueve el estilo; una carpeta que no vale da 400", async () => {
    const { marca, persona } = ids();
    estilo("E1", "Bueno", marca, persona);
    const mover = (cuerpo: unknown) => carpeta.PUT(peticion("PUT", "/api/estilos/E1/carpeta", { cookie, cuerpo }), params({ id: "E1" }));
    const r = await mover({ carpeta: " Talking head / Entrevistas " });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ estilo: { id: "E1", carpeta_menu: "Talking head/Entrevistas" } });
    expect((await mover({ carpeta: "../fuera" })).status).toBe(400);
    expect((await carpeta.PUT(peticion("PUT", "/api/estilos/NO/carpeta", { cookie, cuerpo: { carpeta: "Viral" } }), params({ id: "NO" }))).status).toBe(404);
  });

  it("publicar y sincronizar solo existen en modo central", async () => {
    const { marca, persona } = ids();
    estilo("E1", "Bueno", marca, persona);
    const p = await publicar.POST(peticion("POST", "/api/estilos/E1/publicar", { cookie, cuerpo: { ambito: "cliente" } }), params({ id: "E1" }));
    expect(p.status).toBe(409);
    expect((await p.json()).error.codigo).toBe("solo_central");
    expect((await sincronizar.POST(peticion("POST", "/api/estilos/sincronizar", { cookie }))).status).toBe(409);
  });
});

describe("modo central (doble): permisos con puede()", () => {
  let doble: DobleCentral;
  let cookie: string;

  beforeEach(async () => {
    ({ db, datos } = prepararApp());
    activarModoCentral();
    doble = new DobleCentral().instalar();
    doble.usuario(MATEO);
    doble.cliente(ID_HUGO, "Hugo · Digital Guidance");
    doble.cliente(ID_CRIS, "Fernando Ortiz");
    doble.membresia(MATEO.id, ID_HUGO, "clipper");
    doble.membresia(MATEO.id, ID_CRIS, "director");
    cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: MATEO.email, contrasena: MATEO.contrasena } })));
  });

  afterEach(() => {
    doble.quitar();
    desactivarModoCentral();
  });

  const elegir = (cliente_id: string) => clientes.PUT(peticion("PUT", "/api/central/clientes", { cookie, cuerpo: { cliente_id } }));
  const publicarComo = (ambito: unknown) => publicar.POST(peticion("POST", "/api/estilos/E1/publicar", { cookie, cuerpo: { ambito } }), params({ id: "E1" }));

  it("el clipper no publica en su cliente", async () => {
    expect((await elegir(ID_HUGO)).status).toBe(200);
    estilo("E1", "Bueno", ID_HUGO, MATEO.id);
    const r = await publicarComo("cliente");
    expect(r.status).toBe(403);
    expect((await r.json()).error.codigo).toBe("sin_permiso");
  });

  it("el director no publica globales; un ámbito que no existe da 400", async () => {
    expect((await elegir(ID_CRIS)).status).toBe(200);
    estilo("E1", "Bueno", ID_CRIS, MATEO.id);
    expect((await publicarComo("global")).status).toBe(403);
    expect((await publicarComo("todos")).status).toBe(400);
  });

  it("GET /api/estilos/carpetas añade Clientes/<cliente> y dice qué puede publicar el rol", async () => {
    expect((await elegir(ID_CRIS)).status).toBe(200);
    const j = await (await carpetas.GET(peticion("GET", "/api/estilos/carpetas", { cookie }))).json();
    expect(j.central).toBe(true);
    expect(j.carpetas.at(-1).subcarpetas.map((c: { ruta: string }) => c.ruta)).toEqual(["Clientes/Fernando Ortiz"]);
    expect(j.puede).toEqual({ publicar_cliente: true, publicar_global: false });
  });
});
