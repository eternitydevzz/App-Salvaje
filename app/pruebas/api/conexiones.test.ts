import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as conexiones from "@/app/api/conexiones/route";
import * as conexion from "@/app/api/conexiones/[servicio]/route";
import * as probar from "@/app/api/conexiones/[servicio]/probar/route";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { abrirBase, fijarBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { fijarProveedorClave } from "@/lib/cifrado";
import { leerSecreto } from "@/lib/conexiones";
import { CARPETA_MIGRACIONES } from "../ayuda";
import type Database from "better-sqlite3";

const SECRETO = "zr_prueba_ABCDEFGH12345678wxyz";

let db: Database.Database;
let cookie: string;
beforeEach(async () => {
  ({ db } = prepararApp());
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
  cookie = cookieDe(r);
});
afterEach(() => {
  process.env.MCLIPS_SIMULAR = "1";
});

describe("GET /api/conexiones", () => {
  it("lista los 10 servicios (pexels y blender desde la 0013, pixabay desde la 0015), todos sin configurar al principio", async () => {
    const r = await conexiones.GET(peticion("GET", "/api/conexiones", { cookie }));
    const { conexiones: lista } = await r.json();
    expect(lista.map((c: { servicio: string }) => c.servicio)).toEqual(["claude", "codex", "zernio", "scrapecreators", "elevenlabs", "heygen", "voicestudio", "pexels", "blender", "pixabay"]);
    expect(lista.every((c: { configurada: boolean; estado: string }) => !c.configurada && c.estado === "sin_configurar")).toBe(true);
  });

  it("sin sesión responde 401", async () => {
    expect((await conexiones.GET(peticion("GET", "/api/conexiones"))).status).toBe(401);
  });
});

describe("PUT /api/conexiones/:servicio", () => {
  it("guarda la clave cifrada y nunca la devuelve: solo configurada y últimos 4", async () => {
    const r = await conexion.PUT(peticion("PUT", "/api/conexiones/zernio", { cookie, cuerpo: { secreto: SECRETO } }), params({ servicio: "zernio" }));
    expect(r.status).toBe(200);
    const texto = await r.text();
    expect(texto).not.toContain(SECRETO);
    expect(texto).not.toContain("secreto_cifrado");
    const c = JSON.parse(texto);
    expect(c).toEqual({ servicio: "zernio", estado: "configurada", configurada: true, ultimos4: "wxyz", comprobada_en: null });
    const fila = db.prepare("SELECT secreto_cifrado FROM conexion WHERE servicio='zernio'").get() as { secreto_cifrado: string };
    expect(fila.secreto_cifrado).not.toContain(SECRETO);
    const lista = await (await conexiones.GET(peticion("GET", "/api/conexiones", { cookie }))).text();
    expect(lista).not.toContain(SECRETO);
    expect(JSON.parse(lista).conexiones.find((x: { servicio: string }) => x.servicio === "zernio").ultimos4).toBe("wxyz");
  });

  it("cambiar la clave sustituye la anterior sin duplicar filas", async () => {
    await conexion.PUT(peticion("PUT", "/api/conexiones/zernio", { cookie, cuerpo: { secreto: SECRETO } }), params({ servicio: "zernio" }));
    await conexion.PUT(peticion("PUT", "/api/conexiones/zernio", { cookie, cuerpo: { secreto: "otra_clave_9999" } }), params({ servicio: "zernio" }));
    const n = db.prepare("SELECT COUNT(*) n FROM conexion WHERE servicio='zernio'").get() as { n: number };
    expect(n.n).toBe(1);
  });

  it("la clave no aparece en Logs ni en Errores", async () => {
    await conexion.PUT(peticion("PUT", "/api/conexiones/zernio", { cookie, cuerpo: { secreto: SECRETO } }), params({ servicio: "zernio" }));
    const volcado = JSON.stringify([db.prepare("SELECT * FROM actividad").all(), db.prepare("SELECT * FROM error_app").all()]);
    expect(volcado).not.toContain(SECRETO);
    expect(volcado).toContain("conexion.guardar");
  });

  it("rechaza un servicio desconocido, una clave vacía y Claude/Codex (usan sesión, no clave)", async () => {
    expect((await conexion.PUT(peticion("PUT", "/api/conexiones/x", { cookie, cuerpo: { secreto: SECRETO } }), params({ servicio: "x" }))).status).toBe(404);
    expect((await conexion.PUT(peticion("PUT", "/api/conexiones/zernio", { cookie, cuerpo: { secreto: " " } }), params({ servicio: "zernio" }))).status).toBe(400);
    const r = await conexion.PUT(peticion("PUT", "/api/conexiones/claude", { cookie, cuerpo: { secreto: SECRETO } }), params({ servicio: "claude" }));
    expect(r.status).toBe(400);
    expect((await r.json()).error.codigo).toBe("sin_clave");
  });
});

describe("POST /api/conexiones/:servicio/probar", () => {
  it("en simulación marca la conexión como probada y anota la fecha", async () => {
    await conexion.PUT(peticion("PUT", "/api/conexiones/zernio", { cookie, cuerpo: { secreto: SECRETO } }), params({ servicio: "zernio" }));
    const r = await probar.POST(peticion("POST", "/api/conexiones/zernio/probar", { cookie }), params({ servicio: "zernio" }));
    expect(r.status).toBe(200);
    const c = await r.json();
    expect(c.estado).toBe("probada");
    expect(c.comprobada_en).toMatch(/Z$/);
  });

  it("Claude se puede probar sin clave (usa la sesión del usuario)", async () => {
    const r = await probar.POST(peticion("POST", "/api/conexiones/claude/probar", { cookie }), params({ servicio: "claude" }));
    expect(r.status).toBe(200);
    expect((await r.json()).estado).toBe("probada");
  });

  it("un servicio con clave y sin configurar no se puede probar", async () => {
    const r = await probar.POST(peticion("POST", "/api/conexiones/heygen/probar", { cookie }), params({ servicio: "heygen" }));
    expect(r.status).toBe(400);
    expect((await r.json()).error.codigo).toBe("sin_clave");
  });

  it("sin simulación, HeyGen (sin prueba gratuita) no inventa: 503 y lo anota en Errores (regla 34)", async () => {
    process.env.MCLIPS_SIMULAR = "0";
    await conexion.PUT(peticion("PUT", "/api/conexiones/heygen", { cookie, cuerpo: { secreto: SECRETO } }), params({ servicio: "heygen" }));
    const r = await probar.POST(peticion("POST", "/api/conexiones/heygen/probar", { cookie }), params({ servicio: "heygen" }));
    expect(r.status).toBe(503);
    expect((await r.json()).error.codigo).toBe("integracion_no_disponible");
    const estado = db.prepare("SELECT estado FROM conexion WHERE servicio='heygen'").get() as { estado: string };
    expect(estado.estado).toBe("configurada");
    const n = db.prepare("SELECT COUNT(*) n FROM error_app").get() as { n: number };
    expect(n.n).toBe(1);
  });
});

describe("P10 · FR-004: la clave en reposo (AES-256-GCM, clave maestra fuera de la base)", () => {
  it("no aparece en claro en el archivo de la base ni en su WAL, y se descifra igual", async () => {
    // Base en disco (prepararApp usa una en memoria) para mirar los bytes de verdad.
    const datos = process.env.MCLIPS_DATOS!;
    const ruta = path.join(datos, "maestria.db");
    const enDisco = abrirBase(ruta);
    aplicarMigraciones(enDisco, CARPETA_MIGRACIONES);
    fijarBase(enDisco);
    const c = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
    expect((await conexion.PUT(peticion("PUT", "/api/conexiones/zernio", { cookie: c, cuerpo: { secreto: SECRETO } }), params({ servicio: "zernio" }))).status).toBe(200);

    const marca = (enDisco.prepare("SELECT id FROM marca").get() as { id: string }).id;
    expect(leerSecreto(enDisco, marca, "zernio")).toBe(SECRETO);
    const guardado = (enDisco.prepare("SELECT secreto_cifrado FROM conexion WHERE servicio='zernio'").get() as { secreto_cifrado: string }).secreto_cifrado;
    expect(guardado).toMatch(/^v1:[^:]+:[^:]+:[^:]+$/);

    const bytes = () => ["", "-wal", "-shm"].map((s) => (fs.existsSync(ruta + s) ? fs.readFileSync(ruta + s) : Buffer.alloc(0)));
    for (const b of bytes()) {
      expect(b.includes(SECRETO)).toBe(false);
      expect(b.includes("ABCDEFGH12345678")).toBe(false);
    }
    enDisco.pragma("wal_checkpoint(TRUNCATE)");
    expect(fs.readFileSync(ruta).includes(SECRETO)).toBe(false);
    // Nada más en la carpeta de datos la lleva en claro.
    for (const f of fs.readdirSync(datos, { recursive: true }) as string[]) {
      const abs = path.join(datos, f);
      if (fs.statSync(abs).isFile()) expect(fs.readFileSync(abs).includes(SECRETO), f).toBe(false);
    }

    // Con otra clave maestra no se descifra (y no sale nada en claro).
    fijarProveedorClave(() => randomBytes(32));
    expect(leerSecreto(enDisco, marca, "zernio")).toBeUndefined();
    enDisco.close();
  });
});

describe("P11 · regla 4: tras probar, GET /api/conexiones solo trae los 4 últimos", () => {
  it("después de probar la conexión la lista sigue sin la clave ni el texto cifrado", async () => {
    await conexion.PUT(peticion("PUT", "/api/conexiones/zernio", { cookie, cuerpo: { secreto: SECRETO } }), params({ servicio: "zernio" }));
    const p = await probar.POST(peticion("POST", "/api/conexiones/zernio/probar", { cookie }), params({ servicio: "zernio" }));
    expect(p.status).toBe(200);
    const textoProbar = await p.text();
    expect(textoProbar).not.toContain(SECRETO);
    expect(textoProbar).not.toContain("secreto_cifrado");

    const texto = await (await conexiones.GET(peticion("GET", "/api/conexiones", { cookie }))).text();
    expect(texto).not.toContain(SECRETO);
    expect(texto).not.toContain("secreto_cifrado");
    expect(texto).not.toContain("v1:");
    const z = JSON.parse(texto).conexiones.find((x: { servicio: string }) => x.servicio === "zernio");
    expect(z).toEqual({ servicio: "zernio", estado: "probada", configurada: true, ultimos4: "wxyz", comprobada_en: expect.stringMatching(/Z$/) });
  });
});
