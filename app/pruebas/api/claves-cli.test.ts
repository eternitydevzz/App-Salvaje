import { describe, it, expect, beforeEach } from "vitest";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as claves from "@/app/api/claves-cli/route";
import * as marca from "@/app/api/marca/route";
import * as actividad from "@/app/api/actividad/route";
import { reiniciarLimites } from "@/lib/limite";
import type Database from "better-sqlite3";

let db: Database.Database;
let cookie: string;
beforeEach(async () => {
  ({ db } = prepararApp());
  reiniciarLimites();
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
  cookie = cookieDe(r);
});

function conClave(metodo: string, ruta: string, clave: string, quien = "claude_cli", cuerpo?: unknown): Request {
  const cabeceras: Record<string, string> = { authorization: `Bearer ${clave}`, "x-mclips-quien": quien };
  if (cuerpo !== undefined) cabeceras["content-type"] = "application/json";
  return new Request(`http://127.0.0.1:4317${ruta}`, { method: metodo, headers: cabeceras, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
}

async function crearClave(nombre = "Claude Code"): Promise<{ clave: string; id: string }> {
  const r = await claves.POST(peticion("POST", "/api/claves-cli", { cookie, cuerpo: { nombre } }));
  expect(r.status).toBe(201);
  const c = await r.json();
  return { clave: c.clave, id: c.clave_cli.id };
}

describe("/api/claves-cli", () => {
  it("POST muestra la clave UNA vez; en la base solo queda su SHA-256 y el rol super_admin", async () => {
    const r = await claves.POST(peticion("POST", "/api/claves-cli", { cookie, cuerpo: { nombre: "Claude Code" } }));
    expect(r.status).toBe(201);
    const c = await r.json();
    expect(c.clave).toMatch(/^mclips_[A-Za-z0-9_-]{40,}$/);
    expect(c.clave_cli).toMatchObject({ nombre: "Claude Code", rol: "super_admin", anulada_en: null });
    expect(c.clave_cli).not.toHaveProperty("huella");
    const fila = db.prepare("SELECT huella, rol FROM clave_cli").get() as { huella: string; rol: string };
    expect(fila.huella).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(db.prepare("SELECT * FROM clave_cli").all())).not.toContain(c.clave);
    const lista = await (await claves.GET(peticion("GET", "/api/claves-cli", { cookie }))).text();
    expect(lista).not.toContain(c.clave);
    expect(JSON.parse(lista).claves).toHaveLength(1);
  });

  it("POST exige nombre", async () => {
    const r = await claves.POST(peticion("POST", "/api/claves-cli", { cookie, cuerpo: { nombre: " " } }));
    expect(r.status).toBe(400);
  });

  it("DELETE anula la clave (borrado lógico con anulada_en) y deja de valer", async () => {
    const { clave, id } = await crearClave();
    expect((await marca.GET(conClave("GET", "/api/marca", clave))).status).toBe(200);
    const r = await claves.DELETE(peticion("DELETE", `/api/claves-cli?id=${id}`, { cookie }));
    expect(r.status).toBe(200);
    expect((await r.json()).anulada_en).toMatch(/Z$/);
    expect((db.prepare("SELECT COUNT(*) n FROM clave_cli").get() as { n: number }).n).toBe(1);
    const otra = await marca.GET(conClave("GET", "/api/marca", clave));
    expect(otra.status).toBe(401);
    const noExiste = await claves.DELETE(peticion("DELETE", "/api/claves-cli?id=NOEXISTE", { cookie }));
    expect(noExiste.status).toBe(404);
    expect((await noExiste.json()).error.codigo).toBe("no_encontrado"); // regla 13 (H13)
  });

  it("solo la persona (cookie) gestiona claves: una clave de CLI no puede crear otras", async () => {
    const { clave } = await crearClave();
    const r = await claves.POST(conClave("POST", "/api/claves-cli", clave, "claude_cli", { nombre: "otra" }));
    expect(r.status).toBe(403);
    expect((await r.json()).error.codigo).toBe("solo_persona");
  });
});

describe("Authorization: Bearer en las rutas", () => {
  it("con clave válida responde y apunta la actividad con el quien de X-Mclips-Quien", async () => {
    const { clave } = await crearClave();
    const r = await marca.PUT(conClave("PUT", "/api/marca", clave, "claude_mcp", { tono: "directo" }));
    expect(r.status).toBe(200);
    const lista = await (await actividad.GET(peticion("GET", "/api/actividad", { cookie }))).json();
    const guardar = lista.actividad.find((a: { tipo: string }) => a.tipo === "marca.guardar");
    expect(guardar.quien).toBe("claude_mcp");
    const fila = db.prepare("SELECT ultimo_uso FROM clave_cli").get() as { ultimo_uso: string | null };
    expect(fila.ultimo_uso).toMatch(/Z$/);
  });

  it("una clave desconocida da 401 y no deja la clave en Logs", async () => {
    const r = await marca.GET(conClave("GET", "/api/marca", "mclips_inventada_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"));
    expect(r.status).toBe(401);
    expect((await r.json()).error.codigo).toBe("clave_invalida");
    expect(JSON.stringify(db.prepare("SELECT * FROM actividad").all())).not.toContain("inventada");
  });

  it("X-Mclips-Quien que no sea claude_cli o claude_mcp da 400", async () => {
    const { clave } = await crearClave();
    for (const quien of ["persona", "sistema", ""]) {
      const r = await marca.GET(conClave("GET", "/api/marca", clave, quien));
      expect(r.status, quien).toBe(400);
    }
  });

  it("límite de 60 peticiones por minuto por clave: la 61 da 429", async () => {
    const { clave } = await crearClave();
    const otra = await crearClave("otra");
    for (let i = 0; i < 60; i++) expect((await marca.GET(conClave("GET", "/api/marca", clave))).status).toBe(200);
    const r = await marca.GET(conClave("GET", "/api/marca", clave));
    expect(r.status).toBe(429);
    expect((await r.json()).error.codigo).toBe("demasiadas_peticiones");
    expect(r.headers.get("retry-after")).toMatch(/^\d+$/);
    expect((await marca.GET(conClave("GET", "/api/marca", otra.clave))).status).toBe(200);
  });
});
