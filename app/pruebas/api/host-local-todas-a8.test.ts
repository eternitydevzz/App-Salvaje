// A8 · DNS rebinding y CSRF en TODA la API: ninguna ruta de /api responde a un Host de fuera ni a un Origin de otra web,
// aunque traiga sesión o clave de CLI válidas. Recorre TODAS las route.ts sin excepciones: una ruta nueva que no pase
// por el filtro (conSesion o exigirPeticionLocal) hace fallar esta prueba.
import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, params, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import { crearClaveCli } from "@/lib/claves-cli";

const API = path.resolve(__dirname, "../../src/app/api");
const METODOS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

function rutas(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? rutas(p) : e.name === "route.ts" ? [p] : [];
  });
}

let cookie = "";
let clave = "";

beforeAll(async () => {
  const { db } = prepararApp();
  const r = await sesion.POST(
    new Request("http://127.0.0.1:4317/api/sesion", {
      method: "POST",
      headers: { host: "127.0.0.1:4317", "content-type": "application/json" },
      body: JSON.stringify({ email: "ana@ejemplo.com", contrasena: "contrasena-larga" }),
    }),
  );
  expect(r.status).toBe(201);
  cookie = cookieDe(r);
  const { persona } = (await r.json()) as { persona: { id: string } };
  const marca = db.prepare("SELECT id FROM marca LIMIT 1").get() as { id: string };
  clave = crearClaveCli(db, { marca_id: marca.id, persona_id: persona.id }, "prueba A8").clave;
});

/** Petición con credenciales válidas (cookie o clave) y el Host/Origin indicados. */
function pedir(metodo: string, url: string, cabeceras: Record<string, string>, conClave: boolean): Request {
  const h: Record<string, string> = { ...cabeceras };
  if (conClave) {
    h.authorization = `Bearer ${clave}`;
    h["x-mclips-quien"] = "claude_cli";
  } else {
    h.cookie = cookie;
  }
  const conCuerpo = metodo !== "GET" && metodo !== "DELETE";
  if (conCuerpo) h["content-type"] = "application/json";
  return new Request(`http://${cabeceras.host}${url}`, { method: metodo, headers: h, body: conCuerpo ? "{}" : undefined });
}

const CASOS: { nombre: string; cabeceras: Record<string, string> }[] = [
  { nombre: "Host de fuera (DNS rebinding)", cabeceras: { host: "malo.example:4317" } },
  { nombre: "Origin de otra web", cabeceras: { host: "127.0.0.1:4317", origin: "https://malo.example" } },
  // Otro servidor de este mismo equipo (un servidor de desarrollo, Jupyter…): mismo sitio, así que la cookie viaja.
  { nombre: "Origin de otro puerto de este equipo", cabeceras: { host: "127.0.0.1:4317", origin: "http://127.0.0.1:8080" } },
];

describe("Toda ruta de /api rechaza peticiones que no vienen de este equipo → 403 origen_no_local", () => {
  const archivos = rutas(API);
  it("hay rutas que recorrer", () => expect(archivos.length).toBeGreaterThan(50));

  for (const archivo of archivos) {
    const url = "/api/" + path.relative(API, path.dirname(archivo)).split(path.sep).join("/");
    it(url, async () => {
      const modulo = (await import(archivo)) as Record<string, unknown>;
      const ids = Object.fromEntries([...url.matchAll(/\[(\w+)\]/g)].map((m) => [m[1], "01NOEXISTE00000000000000AA"]));
      let metodos = 0;
      for (const metodo of METODOS) {
        const manejador = modulo[metodo] as ((req: Request, extra: unknown) => Promise<Response>) | undefined;
        if (!manejador) continue;
        metodos++;
        for (const caso of CASOS) {
          for (const conClave of [false, true]) {
            const r = await manejador(pedir(metodo, url, caso.cabeceras, conClave), params(ids));
            const donde = `${metodo} ${url} · ${caso.nombre} · ${conClave ? "clave CLI" : "cookie"}`;
            expect(r.status, donde).toBe(403);
            const cuerpo = (await r.json()) as { error?: { codigo?: string } };
            expect(cuerpo.error?.codigo, donde).toBe("origen_no_local");
            expect(r.headers.get("set-cookie"), donde).toBeNull();
          }
        }
      }
      expect(metodos, url).toBeGreaterThan(0);
    });
  }
});

describe("Lo local sigue valiendo", () => {
  it("la app en el navegador (Origin http://127.0.0.1:4317) con su cookie", async () => {
    const { GET } = await import("@/app/api/clips/route");
    const r = await GET(pedir("GET", "/api/clips", { host: "127.0.0.1:4317", origin: "http://127.0.0.1:4317" }, false));
    expect(r.status).toBe(200);
  });

  it("el CLI y el MCP (Host 127.0.0.1, clave, sin Origin)", async () => {
    const { GET } = await import("@/app/api/clips/route");
    const r = await GET(pedir("GET", "/api/clips", { host: "127.0.0.1:4317" }, true));
    expect(r.status).toBe(200);
  });

  it("localhost y [::1] también", async () => {
    const { GET } = await import("@/app/api/marca/publica/route");
    for (const host of ["localhost:4317", "[::1]:4317"]) {
      const r = await GET(new Request(`http://${host}/api/marca/publica`, { headers: { host } }));
      expect(r.status, host).toBe(200);
    }
  });

  it("el Origin con el puerto por defecto escrito o sin escribir es el mismo sitio", async () => {
    const { GET } = await import("@/app/api/clips/route");
    const r = await GET(pedir("GET", "/api/clips", { host: "127.0.0.1", origin: "http://127.0.0.1:80" }, false));
    expect(r.status).toBe(200);
  });

  it("una petición de prueba sin cabecera Host usa el host de la URL", async () => {
    const { GET } = await import("@/app/api/clips/route");
    const r = await GET(new Request("http://127.0.0.1:3000/api/clips", { headers: { cookie } }));
    expect(r.status).toBe(200);
  });
});
