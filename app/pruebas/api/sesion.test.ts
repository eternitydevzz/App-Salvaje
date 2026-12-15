import { describe, it, expect, beforeEach } from "vitest";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as recuperar from "@/app/api/sesion/recuperar/route";
import * as marca from "@/app/api/marca/route";
import { listarActividad } from "@/lib/registro";
import type Database from "better-sqlite3";

let db: Database.Database;
beforeEach(() => {
  ({ db } = prepararApp());
});

const datos = { email: "ana@ejemplo.com", contrasena: "contrasena-larga" };

describe("POST /api/sesion", () => {
  it("la primera vez crea la cuenta, la marca «Maestria» y muestra una vez la clave de recuperación", async () => {
    const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: datos }));
    expect(r.status).toBe(201);
    const cuerpo = await r.json();
    expect(cuerpo.creada).toBe(true);
    expect(cuerpo.persona.email).toBe("ana@ejemplo.com");
    expect(cuerpo.persona).not.toHaveProperty("hash_contrasena");
    expect(cuerpo.clave_recuperacion).toMatch(/^[A-Z2-7]{4}(-[A-Z2-7]{4}){5}$/);
    const cookie = r.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/mclips_sesion=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    const fila = db.prepare("SELECT hash_contrasena, hash_recuperacion FROM persona").get() as Record<string, string>;
    expect(fila.hash_contrasena).not.toContain("contrasena-larga");
    expect(fila.hash_recuperacion).not.toContain(cuerpo.clave_recuperacion);
    const m = db.prepare("SELECT nombre FROM marca").get() as { nombre: string };
    expect(m.nombre).toBe("Maestria");
  });

  it("después entra con la misma contraseña y no vuelve a dar clave de recuperación", async () => {
    await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: datos }));
    const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: datos }));
    expect(r.status).toBe(200);
    const cuerpo = await r.json();
    expect(cuerpo.creada).toBe(false);
    expect(cuerpo).not.toHaveProperty("clave_recuperacion");
  });

  it("rechaza una contraseña mala o un email que no es el de la cuenta", async () => {
    await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: datos }));
    for (const malo of [{ ...datos, contrasena: "otra-cosa-larga" }, { ...datos, email: "otro@ejemplo.com" }]) {
      const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: malo }));
      expect(r.status).toBe(401);
      const cuerpo = await r.json();
      expect(cuerpo.error.codigo).toBe("credenciales");
      expect(cuerpo.error.mensaje).toMatch(/contraseña/);
    }
  });

  it("valida email y contraseña mínima de 8 caracteres", async () => {
    const r1 = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "no-email", contrasena: "contrasena-larga" } }));
    expect(r1.status).toBe(400);
    const r2 = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "a@b.com", contrasena: "corta" } }));
    expect(r2.status).toBe(400);
    expect((await r2.json()).error.codigo).toBe("datos_invalidos");
  });

  it("deja la entrada en Logs", async () => {
    const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: datos }));
    const { persona } = await r.json();
    const marcaId = (db.prepare("SELECT id FROM marca").get() as { id: string }).id;
    const tipos = listarActividad(db, marcaId, {}).map((a) => a.tipo);
    expect(tipos).toContain("sesion.crear_cuenta");
    expect(persona.id).toHaveLength(26);
  });
});

describe("DELETE /api/sesion", () => {
  it("cierra la sesión: la cookie deja de valer", async () => {
    const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: datos }));
    const cookie = cookieDe(r);
    expect((await marca.GET(peticion("GET", "/api/marca", { cookie }))).status).toBe(200);
    const salir = await sesion.DELETE(peticion("DELETE", "/api/sesion", { cookie }));
    expect(salir.status).toBe(200);
    expect(salir.headers.get("set-cookie")).toMatch(/Max-Age=0/);
    expect((await marca.GET(peticion("GET", "/api/marca", { cookie }))).status).toBe(401);
  });
});

describe("POST /api/sesion/recuperar", () => {
  it("con la clave de recuperación cambia la contraseña, da una clave nueva y anula la vieja", async () => {
    const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: datos }));
    const { clave_recuperacion } = await r.json();
    const rec = await recuperar.POST(
      peticion("POST", "/api/sesion/recuperar", {
        cuerpo: { email: datos.email, clave_recuperacion: clave_recuperacion.toLowerCase(), contrasena_nueva: "nueva-contrasena" },
      }),
    );
    expect(rec.status).toBe(200);
    const cuerpo = await rec.json();
    expect(cuerpo.clave_recuperacion).not.toBe(clave_recuperacion);
    expect(rec.headers.get("set-cookie")).toMatch(/mclips_sesion=/);
    const entrar = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { ...datos, contrasena: "nueva-contrasena" } }));
    expect(entrar.status).toBe(200);
    const otraVez = await recuperar.POST(
      peticion("POST", "/api/sesion/recuperar", {
        cuerpo: { email: datos.email, clave_recuperacion, contrasena_nueva: "otra-contrasena" },
      }),
    );
    expect(otraVez.status).toBe(401);
  });

  it("rechaza una clave de recuperación mala", async () => {
    await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: datos }));
    const rec = await recuperar.POST(
      peticion("POST", "/api/sesion/recuperar", {
        cuerpo: { email: datos.email, clave_recuperacion: "AAAA-AAAA-AAAA-AAAA-AAAA-AAAA", contrasena_nueva: "nueva-contrasena" },
      }),
    );
    expect(rec.status).toBe(401);
    expect((await rec.json()).error.codigo).toBe("credenciales");
  });
});
