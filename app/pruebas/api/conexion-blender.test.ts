// Diseño 2026-12-14 fase 4: Blender en Ajustes → Conexiones. Sin clave: «Probar» mira que Blender esté instalado y que su
// complemento MCP («MCP for Blender», puerto 9876) conteste a un ping.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import net from "node:net";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { prepararApp } from "../ayuda";
import { probarConexion } from "@/lib/conexiones";
import { crearCuenta } from "@/lib/sesion";
import type Database from "better-sqlite3";

let db: Database.Database;
let ids: { marca_id: string; persona_id: string };
let servidor: net.Server | null = null;
const antes = { ...process.env };

beforeEach(() => {
  ({ db } = prepararApp());
  const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
  ids = { marca_id: c.marca.id, persona_id: c.persona.id };
  delete process.env.MCLIPS_SIMULAR; // la prueba de la conexión es local: no sale a internet
  const falso = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "blender-")), "Blender");
  fs.writeFileSync(falso, "");
  process.env.MCLIPS_BLENDER = falso;
});
afterEach(() => {
  process.env = { ...antes };
  servidor?.close();
  servidor = null;
});

function mcp(respuesta: string): Promise<number> {
  return new Promise((ok) => {
    servidor = net.createServer((s) => s.on("data", () => s.end(respuesta)));
    servidor.listen(0, "127.0.0.1", () => ok((servidor!.address() as net.AddressInfo).port));
  });
}

describe("probar Blender", () => {
  it("con el complemento contestando al ping, probada", async () => {
    process.env.MCLIPS_BLENDER_PUERTO = String(await mcp(JSON.stringify({ status: "success", result: { pong: true } })));
    expect((await probarConexion(db, ids, "blender")).estado).toBe("probada");
  });

  it("sin servidor MCP, la app arranca Blender en segundo plano (sin ventana) y, si contesta, probada", async () => {
    // Blender falso: un programa que abre el servidor en el puerto que le pasan, como servidor_mcp.py.
    const puerto = 20000 + Math.floor(Math.random() * 20000);
    const falso = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "blender-")), "Blender");
    fs.writeFileSync(falso, `#!/usr/bin/env node\nconst p = Number(process.argv[process.argv.length - 1]);\nrequire("net").createServer((s) => s.on("data", () => s.end(JSON.stringify({ status: "success", result: { pong: true } })))).listen(p, "127.0.0.1");\nsetTimeout(() => process.exit(0), 4000);\n`);
    fs.chmodSync(falso, 0o755);
    process.env.MCLIPS_BLENDER = falso;
    process.env.MCLIPS_BLENDER_PUERTO = String(puerto);
    expect((await probarConexion(db, ids, "blender")).estado).toBe("probada");
  }, 30_000);

  it("si Blender no puede arrancar el servidor: 409 blender_no_conectado con el motivo", async () => {
    process.env.MCLIPS_BLENDER_PUERTO = "1"; // nada escucha ahí y el Blender falso no arranca nada
    const e = await probarConexion(db, ids, "blender").catch((x) => x);
    expect(e.estado).toBe(409);
    expect(e.codigo).toBe("blender_no_conectado");
    expect(e.message).toMatch(/MCP for Blender/);
  }, 30_000);

  it("sin Blender: 409 blender_no_instalado", async () => {
    process.env.MCLIPS_BLENDER = "/no/existe/Blender";
    const e = await probarConexion(db, ids, "blender").catch((x) => x);
    expect(e.codigo).toBe("blender_no_instalado");
  });
});
