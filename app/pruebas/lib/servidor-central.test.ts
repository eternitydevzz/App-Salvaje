// A11 · F1b (V2-FR-090–095): «Preparar mi Supabase» con la API de gestión SIMULADA (nunca la real).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, beforeEach } from "vitest";
import { apiGestionSimulada, crearClienteGestion, type ApiSimulada } from "@/lib/central/gestion-supabase";
import { comprobarToken, leerPaquete, preparar, trocearSql, vistaPrevia, validarDatosServidor, type Paquete } from "@/lib/central/servidor";
import { ErrorApiLocal } from "@/lib/api";

const REF = "abcdefghijklmnopqrst";
const OTRO = "zyxwvutsrqponmlkjihg";
const TOKEN = "sbp_prueba_falso_0123456789_abcdef_0123";

/** Paquete de prueba: 3 migraciones (una con función $$ y un cron) y una función de Edge. */
function paqueteDePrueba(): string {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-paquete-"));
  const mig = path.join(raiz, "migrations");
  fs.mkdirSync(mig, { recursive: true });
  fs.writeFileSync(path.join(mig, "20261215000100_base.sql"), "-- m1\ncreate table public.persona (id uuid primary key);\ncreate table if not exists public.cliente (id text primary key);\n");
  fs.writeFileSync(
    path.join(mig, "20261215000200_rls.sql"),
    "-- m2\nalter table public.persona enable row level security;\ncreate policy persona_leer on public.persona for select using (true);\ncreate policy \"cliente leer\" on public.cliente for select using (true);\n",
  );
  fs.writeFileSync(
    path.join(mig, "20261215000300_funciones.sql"),
    "-- m3\ncreate or replace function public.hola(x text) returns text language plpgsql as $$\nbegin\n  return 'a;b' || x; -- ; dentro\nend;\n$$;\nselect cron.schedule('metricas-cada-hora', '0 * * * *', $c$select 1$c$);\n",
  );
  fs.writeFileSync(path.join(mig, "LEEME.md"), "no es una migración");
  const fn = path.join(raiz, "functions", "metricas");
  fs.mkdirSync(fn, { recursive: true });
  fs.writeFileSync(path.join(fn, "index.ts"), "Deno.serve(() => new Response('ok'));\n");
  return raiz;
}

let raiz: string;
let paquete: Paquete;
let api: ApiSimulada;
const cliente = (token = TOKEN) => crearClienteGestion({ token, fetch: api.fetch });

beforeEach(() => {
  raiz = paqueteDePrueba();
  paquete = leerPaquete(raiz);
  api = apiGestionSimulada({ ref: REF, token: TOKEN });
});

describe("leerPaquete", () => {
  it("ordena las migraciones por nombre, ignora lo que no es .sql y lee las funciones con su huella", () => {
    expect(paquete.migraciones.map((m) => m.nombre)).toEqual(["20261215000100_base.sql", "20261215000200_rls.sql", "20261215000300_funciones.sql"]);
    expect(paquete.funciones.map((f) => f.slug)).toEqual(["metricas"]);
    expect(paquete.funciones[0].huella).toMatch(/^[0-9a-f]{64}$/);
  });

  it("el paquete real del central trae la migración de A11 al final de las suyas", () => {
    const real = leerPaquete(path.resolve(__dirname, "../../../central/supabase"));
    const nombres = real.migraciones.map((m) => m.nombre);
    expect(nombres).toEqual([...nombres].sort());
    expect(nombres).toContain("20261216007100_servidor_agencia.sql");
  });
});

describe("validarDatosServidor (antes de llamar a nada)", () => {
  it("rechaza un token que no es sbp_ y una referencia mal escrita", () => {
    expect(() => validarDatosServidor("hola", REF)).toThrowError(ErrorApiLocal);
    expect(() => validarDatosServidor(TOKEN, "corta")).toThrowError(ErrorApiLocal);
    expect(validarDatosServidor(` ${TOKEN} `, ` ${REF} `)).toEqual({ token: TOKEN, ref: REF });
  });
});

describe("comprobarToken (V2-FR-091)", () => {
  it("con todos los permisos: nada falta ni sobra", async () => {
    const r = await comprobarToken(cliente(), REF);
    expect(r).toEqual({ faltan: [], sobran: [] });
  });

  it("sin «Edge Functions» lo dice: falta edge_functions", async () => {
    api = apiGestionSimulada({ ref: REF, token: TOKEN, faltan: ["edge_functions"] });
    const r = await comprobarToken(cliente(), REF);
    expect(r.faltan).toEqual(["edge_functions"]);
  });

  it("un token de otro proyecto se rechaza con servidor_otro_proyecto", async () => {
    const e = await comprobarToken(cliente(), OTRO).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErrorApiLocal);
    expect((e as ErrorApiLocal).codigo).toBe("servidor_otro_proyecto");
  });

  it("un token que no vale (401) se rechaza con servidor_token_invalido y sin el token en el mensaje", async () => {
    const e = (await comprobarToken(cliente("sbp_otro_falso_00000000_0000000000"), REF).catch((x: unknown) => x)) as ErrorApiLocal;
    expect(e.codigo).toBe("servidor_token_invalido");
    expect(e.message).not.toContain("sbp_");
  });

  it("si ve la organización u otros proyectos, dice qué sobra", async () => {
    api = apiGestionSimulada({ ref: REF, token: TOKEN, sobra: true });
    const r = await comprobarToken(cliente(), REF);
    expect(r.sobran).toEqual(["organizacion", "otros_proyectos"]);
  });

  it("solo lee: ninguna llamada escribe en el proyecto", async () => {
    await comprobarToken(cliente(), REF);
    expect(api.escrituras()).toEqual([]);
  });
});

describe("vistaPrevia (V2-FR-092)", () => {
  it("en un proyecto vacío lista tablas, políticas, funciones, cron, funciones de Edge y secretos, y no escribe nada", async () => {
    api.estado.secretos.add("ZERNIO_BASE");
    const v = await vistaPrevia(cliente(), REF, paquete);
    expect(v.version_actual).toBeNull();
    expect(v.version_app).toBe("20261215000300_funciones.sql");
    expect(v.migraciones_pendientes).toHaveLength(3);
    expect(v.tablas).toEqual(["persona", "cliente", "version_esquema"]);
    expect(v.politicas).toEqual(["persona_leer · persona", "cliente leer · cliente"]);
    expect(v.funciones_sql).toEqual(["hola"]);
    expect(v.cron).toEqual(["metricas-cada-hora"]);
    expect(v.funciones_edge).toEqual(["metricas"]);
    expect(v.secretos).toEqual(["ZERNIO_BASE"]);
    expect(v.al_dia).toBe(false);
    expect(api.escrituras()).toEqual([]);
  });
});

describe("preparar (V2-FR-092)", () => {
  it("aplica las migraciones en orden por database/query, publica las funciones por functions/deploy y apunta la versión", async () => {
    const r = await preparar(cliente(), REF, paquete);
    expect(r.migraciones).toEqual(paquete.migraciones.map((m) => m.nombre));
    expect(r.funciones).toEqual(["metricas"]);
    const marcas = api.estado.sql.map((s) => /-- (m\d)/.exec(s)?.[1]).filter(Boolean);
    expect(marcas).toEqual(["m1", "m2", "m3"]);
    expect(api.estado.desplegadas.get("metricas")?.archivos).toEqual(["index.ts"]);
    expect([...api.estado.versiones.keys()]).toEqual([...paquete.migraciones.map((m) => m.nombre), "funcion:metricas"]);
    expect(r.url).toBe(`https://${REF}.supabase.co`);
    expect(r.anon).toBe(api.estado.anon);
  });

  it("cada migración va en una transacción junto con su apunte en version_esquema", async () => {
    await preparar(cliente(), REF, paquete);
    const m1 = api.estado.sql.find((s) => s.includes("-- m1"))!;
    expect(m1.startsWith("begin;")).toBe(true);
    expect(m1).toContain("insert into public.version_esquema (nombre, tipo, huella) values ('20261215000100_base.sql', 'migracion',");
    expect(m1.trimEnd().endsWith("commit;")).toBe(true);
  });

  it("preparar dos veces no cambia nada: la segunda no escribe ni publica", async () => {
    await preparar(cliente(), REF, paquete);
    const antes = api.escrituras().length;
    const r2 = await preparar(cliente(), REF, paquete);
    expect(r2.migraciones).toEqual([]);
    expect(r2.funciones).toEqual([]);
    expect(api.escrituras().length).toBe(antes);
    expect((await vistaPrevia(cliente(), REF, paquete)).al_dia).toBe(true);
  });

  it("una función cambiada se vuelve a publicar, y solo ella", async () => {
    await preparar(cliente(), REF, paquete);
    fs.writeFileSync(path.join(raiz, "functions", "metricas", "index.ts"), "Deno.serve(() => new Response('v2'));\n");
    const r = await preparar(cliente(), REF, leerPaquete(raiz));
    expect(r).toMatchObject({ migraciones: [], funciones: ["metricas"] });
  });

  it("«Actualizar»: con una migración nueva en la app, la vista previa la pide y preparar aplica solo esa", async () => {
    await preparar(cliente(), REF, paquete);
    fs.writeFileSync(path.join(raiz, "migrations", "20261216007100_nueva.sql"), "-- m4\ncreate table public.nueva (id text);\n");
    const nuevo = leerPaquete(raiz);
    const v = await vistaPrevia(cliente(), REF, nuevo);
    expect(v).toMatchObject({ version_actual: "20261215000300_funciones.sql", version_app: "20261216007100_nueva.sql", migraciones_pendientes: ["20261216007100_nueva.sql"], tablas: ["nueva"], al_dia: false });
    const r = await preparar(cliente(), REF, nuevo);
    expect(r.migraciones).toEqual(["20261216007100_nueva.sql"]);
  });

  it("si una migración es demasiado grande, la trocea por sentencias (sin partir el cuerpo $$) y la apunta al final", async () => {
    api = apiGestionSimulada({ ref: REF, token: TOKEN, limiteBytes: 300 }); // el apunte de una función (una sola sentencia) mide ~250
    const r = await preparar(cliente(), REF, paquete);
    expect(r.migraciones).toHaveLength(3);
    expect(api.estado.sql.every((s) => Buffer.byteLength(s) <= 300)).toBe(true);
    const cuerpo = api.estado.sql.find((s) => s.includes("function public.hola"))!;
    expect(cuerpo).toContain("return 'a;b' || x; -- ; dentro\nend;\n$$;");
    expect(api.estado.versiones.has("20261215000300_funciones.sql")).toBe(true);
  });

  it("si falta «Edge Functions» al publicar, para y dice el permiso que falta (las migraciones ya hechas quedan apuntadas)", async () => {
    api = apiGestionSimulada({ ref: REF, token: TOKEN, faltan: ["edge_functions"] });
    const e = (await preparar(cliente(), REF, paquete).catch((x: unknown) => x)) as ErrorApiLocal;
    expect(e.codigo).toBe("servidor_sin_permiso");
    expect(e.message).toContain("Edge Functions");
    expect(api.estado.versiones.size).toBe(3);
  });

  it("un error de SQL dice qué migración falló y nunca lleva el token", async () => {
    fs.writeFileSync(path.join(raiz, "migrations", "20261215000200_rls.sql"), `-- m2\nselect falla('${TOKEN}');\n`);
    const e = (await preparar(cliente(), REF, leerPaquete(raiz)).catch((x: unknown) => x)) as ErrorApiLocal;
    expect(e.codigo).toBe("servidor_migracion");
    expect(e.message).toContain("20261215000200_rls.sql");
    expect(JSON.stringify({ m: e.message, en: e.mensaje_en })).not.toContain(TOKEN);
    expect(api.estado.versiones.has("20261215000200_rls.sql")).toBe(false);
  });
});

describe("trocearSql", () => {
  it("respeta comillas, $$ y comentarios, y junta sentencias hasta el límite", () => {
    const sql = "select ';'; -- a;b\ncreate function f() returns int as $x$ select 1; $x$ language sql;\n/* c; d */ select 2;";
    expect(trocearSql(sql, 10_000)).toEqual([sql]);
    const trozos = trocearSql(sql, 60);
    expect(trozos.join("")).toBe(sql);
    expect(trozos.some((t) => t.includes("$x$ select 1; $x$"))).toBe(true);
  });
});
