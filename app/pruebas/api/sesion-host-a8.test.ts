// A8 · DNS rebinding y CSRF al entrar: una web de fuera que apunta su dominio a 127.0.0.1 (o que manda un formulario a
// 127.0.0.1) no puede crear la cuenta, entrar ni recuperar la contraseña. Solo valen peticiones de este equipo.
import { describe, it, expect, beforeEach } from "vitest";
import type Database from "better-sqlite3";
import { prepararApp } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as recuperar from "@/app/api/sesion/recuperar/route";

let db: Database.Database;
const CUERPO = { email: "ana@ejemplo.com", contrasena: "contrasena-larga" };

function pedir(url: string, cabeceras: Record<string, string> = {}, cuerpo: unknown = CUERPO): Request {
  // fetch de Node pone Host a partir de la URL; aquí se fija a mano, como lo mandaría el navegador.
  return new Request(url, { method: "POST", headers: { "content-type": "text/plain", ...cabeceras }, body: JSON.stringify(cuerpo) });
}
const cuentas = () => (db.prepare("SELECT COUNT(*) AS n FROM persona").get() as { n: number }).n;

beforeEach(() => {
  ({ db } = prepararApp());
});

describe("POST /api/sesion solo desde este equipo", () => {
  it("con un Host de fuera (DNS rebinding) no crea la cuenta: 403", async () => {
    const r = await sesion.POST(pedir("http://malo.example:4317/api/sesion", { host: "malo.example:4317" }));
    expect(r.status).toBe(403);
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(cuentas()).toBe(0);
  });

  it("con un Origin de otra web (formulario o fetch de fuera) no crea la cuenta: 403", async () => {
    const r = await sesion.POST(pedir("http://127.0.0.1:4317/api/sesion", { host: "127.0.0.1:4317", origin: "https://malo.example" }));
    expect(r.status).toBe(403);
    expect(cuentas()).toBe(0);
  });

  it("desde 127.0.0.1, localhost o [::1] (con o sin Origin propio) sí", async () => {
    const r = await sesion.POST(pedir("http://127.0.0.1:4317/api/sesion", { host: "127.0.0.1:4317", origin: "http://127.0.0.1:4317" }));
    expect(r.status).toBe(201);
    for (const host of ["localhost:4317", "[::1]:4317", "127.0.0.1:4317"]) {
      const otra = await sesion.POST(pedir(`http://${host}/api/sesion`, { host }));
      expect(otra.status, host).toBe(200);
    }
  });
});

describe("POST /api/sesion/recuperar solo desde este equipo", () => {
  it("con un Host de fuera: 403 sin comprobar nada", async () => {
    const r = await recuperar.POST(
      pedir("http://malo.example:4317/api/sesion/recuperar", { host: "malo.example:4317" }, { email: "ana@ejemplo.com", clave_recuperacion: "x", contrasena_nueva: "otra-contrasena" }),
    );
    expect(r.status).toBe(403);
  });
});
