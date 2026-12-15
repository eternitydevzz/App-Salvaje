// F9 · pasada de Formación contra el central LOCAL (agente A12). supabase-js real, sin el doble; se salta sin
// MCLIPS_CENTRAL_URL. Bunny nunca se llama: la lección guarda el enlace pegado. Cómo se ejecuta (con candado):
//   bash central/scripts/candado.sh bash -c 'cd central && supabase db reset && cd ../app && \
//     eval "$(cd ../central && supabase status -o env | sed -n "s/^API_URL=/export MCLIPS_CENTRAL_URL=/p; s/^ANON_KEY=/export MCLIPS_CENTRAL_ANON=/p")" && \
//     npx vitest run pruebas/central/formacion-integracion.test.ts'
import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { prepararApp, peticion, params } from "../ayuda";
import { entrarComo } from "../central-fixtura";
import * as formacion from "@/app/api/central/formacion/route";
import * as vista from "@/app/api/central/formacion/[id]/vista/route";
import * as onboarding from "@/app/api/central/formacion/onboarding/route";

const URL_CENTRAL = process.env.MCLIPS_CENTRAL_URL;
const ANON = process.env.MCLIPS_CENTRAL_ANON;
const CARPETA_CENTRAL = path.resolve(__dirname, "../../../central");
const CONTRASENA = "prueba-1234";
const COORD = { email: "coord@prueba.local", contrasena: CONTRASENA };
const MATEO = { id: "00000000-0000-4000-a000-000000000005", email: "mateo@prueba.local", contrasena: CONTRASENA };
const HUGO_USUARIO = { email: "hugo@prueba.local", contrasena: CONTRASENA };

function servicio(): SupabaseClient {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(URL_CENTRAL ?? "")) throw new Error(`Solo contra el local, no contra ${URL_CENTRAL}`);
  const salida = execFileSync("supabase", ["status", "-o", "env", "--workdir", CARPETA_CENTRAL], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const clave = /^SERVICE_ROLE_KEY="?([^"\n]+)"?$/m.exec(salida)?.[1];
  if (!clave) throw new Error("supabase status no da SERVICE_ROLE_KEY: ¿está arrancado el local?");
  return createClient(URL_CENTRAL!, clave, { auth: { persistSession: false, autoRefreshToken: false } });
}

describe.skipIf(!URL_CENTRAL || !ANON)("Formación contra el central local (F9)", () => {
  let sb: SupabaseClient;
  const lecciones: string[] = [];

  beforeAll(() => {
    sb = servicio();
    prepararApp();
  });

  afterAll(async () => {
    if (!sb) return;
    await sb.from("leccion_vista").delete().in("leccion_id", lecciones);
    await sb.from("leccion").delete().in("id", lecciones);
    await sb.from("onboarding_progreso").delete().eq("id", MATEO.id);
  });

  it("el admin de clippers crea una lección; un clipper la ve, la marca como vista y el usuario no ve Formación", async () => {
    const coord = await entrarComo(COORD);
    const creada = await formacion.POST(
      peticion("POST", "/api/central/formacion", {
        cookie: coord.cookie,
        cuerpo: { titulo: "F9 · Crear multicuentas", duracion: "12 min", video_url: "https://iframe.mediadelivery.net/play/1/abc", resumen: "Hasta 5 cuentas.", pasos: ["Email", "Cuenta"], mapa: ["Email", "Zernio"] },
      }),
    );
    expect(creada.status).toBe(201);
    const { leccion } = await creada.json();
    lecciones.push(leccion.id);

    const mateo = await entrarComo(MATEO);
    const antes = await (await formacion.GET(peticion("GET", "/api/central/formacion", { cookie: mateo.cookie }))).json();
    const suya = antes.lecciones.find((l: { id: string }) => l.id === leccion.id);
    expect(suya).toMatchObject({ titulo: "F9 · Crear multicuentas", vista: false, video_embebido: "https://iframe.mediadelivery.net/embed/1/abc", pasos: ["Email", "Cuenta"] });

    for (let i = 0; i < 2; i++) {
      const r = await vista.POST(peticion("POST", `/api/central/formacion/${leccion.id}/vista`, { cookie: mateo.cookie }), params({ id: leccion.id }));
      expect(r.status).toBe(200);
    }
    const despues = await (await formacion.GET(peticion("GET", "/api/central/formacion", { cookie: mateo.cookie }))).json();
    expect(despues.lecciones.find((l: { id: string }) => l.id === leccion.id).vista).toBe(true);
    const { data: filas } = await sb.from("leccion_vista").select("persona_id").eq("leccion_id", leccion.id);
    expect(filas).toEqual([{ persona_id: MATEO.id }]);

    const hugo = await entrarComo(HUGO_USUARIO);
    expect((await formacion.GET(peticion("GET", "/api/central/formacion", { cookie: hugo.cookie }))).status).toBe(403);
  });

  it("el onboarding guarda su progreso en el central", async () => {
    const mateo = await entrarComo(MATEO);
    const r = await onboarding.PUT(peticion("PUT", "/api/central/formacion/onboarding", { cookie: mateo.cookie, cuerpo: { plataforma: "windows", hechos: ["ffmpeg", "claude"] } }));
    expect(r.status).toBe(200);
    const otra = await entrarComo(MATEO);
    const d = await (await onboarding.GET(peticion("GET", "/api/central/formacion/onboarding", { cookie: otra.cookie }))).json();
    expect(d.progreso).toEqual({ plataforma: "windows", hechos: ["ffmpeg", "claude"], pospuesto: false });
    expect(d.mostrar).toBe(true);
  });
});
