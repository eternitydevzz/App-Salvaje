// F5a (A6) · Inicio por rol y Contenido publicado contra el central LOCAL (cliente real de supabase-js, sin el doble).
// Se salta sin MCLIPS_CENTRAL_URL. Cómo se ejecuta (con el candado del Supabase compartido y la base recién puesta):
//   bash central/scripts/candado.sh bash -c 'cd central && supabase db reset && cd ../app && \
//     eval "$(cd ../central && supabase status -o env | sed -n "s/^API_URL=/export MCLIPS_CENTRAL_URL=/p; s/^ANON_KEY=/export MCLIPS_CENTRAL_ANON=/p")" && \
//     npx vitest run pruebas/central/panel-integracion.test.ts'
import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, it, expect, beforeAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as panel from "@/app/api/central/panel/route";
import * as publicado from "@/app/api/central/publicado/route";

const URL_CENTRAL = process.env.MCLIPS_CENTRAL_URL;
const ANON = process.env.MCLIPS_CENTRAL_ANON;
const CARPETA_CENTRAL = path.resolve(__dirname, "../../../central");
const PUB_MATEO = "01JPUBHUGOMATEO000000000";
const PUB_LUCIA = "01JPUBHUGOLUCIA000000000";
const PUB_ANA = "01JPUBCRISANA0000000000";

function servicio(): SupabaseClient {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(URL_CENTRAL ?? "")) throw new Error(`Solo contra el local, no contra ${URL_CENTRAL}`);
  const salida = execFileSync("supabase", ["status", "-o", "env", "--workdir", CARPETA_CENTRAL], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const clave = /^SERVICE_ROLE_KEY="?([^"\n]+)"?$/m.exec(salida)?.[1];
  if (!clave) throw new Error("supabase status no da SERVICE_ROLE_KEY");
  return createClient(URL_CENTRAL!, clave, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function entrar(email: string): Promise<string> {
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email, contrasena: "prueba-1234" } }));
  expect(r.status).toBe(200);
  return cookieDe(r);
}

describe.skipIf(!URL_CENTRAL || !ANON)("F5a contra el central local", () => {
  beforeAll(async () => {
    prepararApp();
    const hace = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    // Lecturas como las que deja la función metricas-hora (ids propios de esta prueba; upsert: repetible).
    const { error } = await servicio()
      .from("metrica")
      .upsert([
        { id: "MET66APPMATEO1", publicacion_id: PUB_MATEO, leida_en: hace(1), vistas: 12000, likes: 400, comentarios: 30, compartidos: 10 },
        { id: "MET66APPLUCIA1", publicacion_id: PUB_LUCIA, leida_en: hace(2), vistas: 5000, likes: 100, comentarios: 9, compartidos: 4 },
        { id: "MET66APPANA001", publicacion_id: PUB_ANA, leida_en: hace(1), vistas: 50000, likes: 900, comentarios: 70, compartidos: 30 },
      ]);
    if (error) throw new Error(error.message);
  });

  it("Hugo (usuario) ve /publicado: todo lo de su cliente, nada de otro, y su rol es de solo lectura", async () => {
    const cookie = await entrar("hugo@prueba.local");
    const r = await publicado.GET(peticion("GET", "/api/central/publicado", { cookie }));
    expect(r.status).toBe(200);
    const d = (await r.json()) as { rol: string; publicaciones: { clave: string; vistas: number }[]; pegando: { clave: string }[] };
    expect(d.rol).toBe("usuario");
    expect(d.publicaciones.map((p) => [p.clave, p.vistas])).toEqual([
      [PUB_MATEO, 12000],
      [PUB_LUCIA, 5000],
    ]);
    expect(d.pegando.map((p) => p.clave)).toEqual([PUB_MATEO]);
  });

  it("Hugo no puede escribir métricas aunque lo intente (la RLS manda)", async () => {
    const c = createClient(URL_CENTRAL!, ANON!, { auth: { persistSession: false, autoRefreshToken: false } });
    await c.auth.signInWithPassword({ email: "hugo@prueba.local", password: "prueba-1234" });
    const { error } = await c.from("metrica").insert({ id: "MET66HUGONO", publicacion_id: PUB_MATEO, leida_en: new Date().toISOString(), vistas: 1 });
    expect(error).not.toBeNull();
  });

  it("Inicio: el usuario ve los KPIs de todo su cliente; el clipper solo los suyos", async () => {
    const hugo = (await (await panel.GET(peticion("GET", "/api/central/panel", { cookie: await entrar("hugo@prueba.local") }))).json()) as {
      kpis: { vistas: number; pegando: number; cuentas_activas: number };
      por_clipper: { nombre: string }[];
    };
    expect(hugo.kpis).toMatchObject({ vistas: 17000, pegando: 1, cuentas_activas: 3 });
    expect(hugo.por_clipper.map((x) => x.nombre)).toEqual(["Mateo", "Lucía"]);
    const mateo = (await (await panel.GET(peticion("GET", "/api/central/panel", { cookie: await entrar("mateo@prueba.local") }))).json()) as {
      rol: string;
      kpis: { vistas: number };
    };
    expect(mateo.rol).toBe("clipper");
    expect(mateo.kpis.vistas).toBe(12000);
  });
});
