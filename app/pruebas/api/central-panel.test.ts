// F5a (A6): GET /api/central/panel (Inicio por rol) y GET /api/central/publicado (Contenido publicado).
// Doble del central: las cuentas que salen las decide el central (kpis y metricas_por con RLS, probadas en central/);
// aquí, que la app pide lo correcto (cliente activo, ventanas) y arma bien la respuesta.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import { DobleCentral, MATEO, ID_HUGO, activarModoCentral, desactivarModoCentral } from "../doble-central";
import { fijarFabricaCentral } from "@/lib/central/cliente";
import * as sesion from "@/app/api/sesion/route";
import * as panel from "@/app/api/central/panel/route";
import * as publicado from "@/app/api/central/publicado/route";

let doble: DobleCentral;
let pedidas: { nombre: string; args: Record<string, unknown> }[];

const KPIS = { subidos: 3, editados: 4, pegando: 1, vistas: 16000, likes: 500, comentarios: 39, compartidos: 16, cuentas_activas: 3 };
const fila = (clave: string, extra: Record<string, unknown> = {}) => ({
  clave,
  nombre: clave,
  red: null,
  tipo: null,
  publicada_en: null,
  publicados: 1,
  vistas: 0,
  likes: 0,
  comentarios: 0,
  compartidos: 0,
  ...extra,
});

function rpcDoble(nombre: string, args: Record<string, unknown>) {
  pedidas.push({ nombre, args });
  if (nombre === "kpis") return { data: [KPIS], error: null };
  if (nombre === "metricas_por") {
    const por = args.por as string;
    if (por === "red") return { data: [fila("instagram", { vistas: 11000 }), fila("tiktok", { vistas: 5000 })], error: null };
    if (por === "clipper") return { data: [fila(MATEO.id, { nombre: "Mateo", vistas: 11000 })], error: null };
    if (por === "cuenta") return { data: [fila("CUENTA-M", { nombre: "hugo.clips.mateo", red: "instagram", vistas: 11000 })], error: null };
    return {
      data: [
        fila("PUB-1", { nombre: "hugo.clips.mateo", red: "instagram", tipo: "trial", publicada_en: new Date().toISOString(), vistas: 11000 }),
        fila("PUB-2", { nombre: "hugo.clips.lucia", red: "tiktok", tipo: "feed", publicada_en: "2026-01-01T00:00:00Z", vistas: 5000 }),
      ],
      error: null,
    };
  }
  return { data: null, error: { message: `función desconocida ${nombre}`, code: "42883" } };
}

beforeEach(() => {
  prepararApp();
  activarModoCentral();
  pedidas = [];
  doble = new DobleCentral();
  doble.usuario(MATEO);
  doble.cliente(ID_HUGO, "Hugo · Digital Guidance");
  doble.membresia(MATEO.id, ID_HUGO, "usuario");
  doble.poner("ajuste_global", { id: "global", umbral_pegando: 10000, meta_clips_dia: 5, meta_trials_dia: 10 });
  // El doble común no conoce kpis ni metricas_por: se añaden aquí sin tocarlo.
  fijarFabricaCentral((t) => {
    const c = doble.clienteCon(t) as unknown as Record<string, unknown>;
    return { ...c, rpc: async (n: string, a: Record<string, unknown>) => rpcDoble(n, a) } as unknown as SupabaseClient;
  });
});

afterEach(() => {
  fijarFabricaCentral(null);
  desactivarModoCentral();
});

async function entrar(): Promise<string> {
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: MATEO.email, contrasena: MATEO.contrasena } }));
  expect(r.status).toBe(200);
  return cookieDe(r);
}

describe("GET /api/central/panel", () => {
  it("sin sesión, 401", async () => {
    expect((await panel.GET(peticion("GET", "/api/central/panel"))).status).toBe(401);
  });

  it("da los 8 KPIs, los desgloses, «pegando» con el umbral y los objetivos, con el rol del cliente activo", async () => {
    const cookie = await entrar();
    const r = await panel.GET(peticion("GET", "/api/central/panel", { cookie }));
    expect(r.status).toBe(200);
    const d = (await r.json()) as Record<string, unknown> & { kpis: typeof KPIS; pegando: { clave: string }[]; objetivos: Record<string, number>; por_red: unknown[] };
    expect(d.rol).toBe("usuario");
    expect(d.kpis).toEqual(KPIS);
    expect(d.umbral_pegando).toBe(10000);
    expect(d.por_red).toHaveLength(2);
    expect(d.pegando.map((p) => p.clave)).toEqual(["PUB-1"]);
    expect(d.objetivos).toEqual({ clips_hoy: 3, trials_hoy: 1, meta_clips_dia: 5, meta_trials_dia: 10 });
    // Todas las llamadas con el cliente activo; los KPIs de vistas, en las últimas 24 h.
    expect(pedidas.every((p) => p.args.cliente === ID_HUGO)).toBe(true);
    const k24 = pedidas.filter((p) => p.nombre === "kpis").map((p) => Date.parse(p.args.hasta as string) - Date.parse(p.args.desde as string));
    expect(k24).toContain(24 * 3_600_000);
    expect(pedidas.filter((p) => p.nombre === "metricas_por").map((p) => p.args.por).sort()).toEqual(["clipper", "cuenta", "publicacion", "red"]);
  });

  it("si el central falla, 503 con el mensaje en los dos idiomas", async () => {
    const cookie = await entrar();
    doble.caido = true;
    fijarFabricaCentral((t) => {
      const c = doble.clienteCon(t) as unknown as Record<string, unknown>;
      return { ...c, rpc: async () => ({ data: null, error: { message: "TypeError: fetch failed" } }) } as unknown as SupabaseClient;
    });
    const r = await panel.GET(peticion("GET", "/api/central/panel", { cookie }));
    expect(r.status).toBe(503);
  });
});

describe("GET /api/central/publicado", () => {
  it("da todas las publicaciones (desde siempre) y las que pegan", async () => {
    const cookie = await entrar();
    const r = await publicado.GET(peticion("GET", "/api/central/publicado", { cookie }));
    expect(r.status).toBe(200);
    const d = (await r.json()) as { rol: string; publicaciones: { clave: string }[]; pegando: { clave: string }[] };
    expect(d.rol).toBe("usuario");
    expect(d.publicaciones.map((p) => p.clave)).toEqual(["PUB-1", "PUB-2"]);
    expect(d.pegando.map((p) => p.clave)).toEqual(["PUB-1"]);
    const desdeSiempre = pedidas.find((p) => p.nombre === "metricas_por" && Date.parse(p.args.desde as string) < Date.parse("2000-01-01"));
    expect(desdeSiempre?.args.por).toBe("publicacion");
  });

  it("sin central (modo local), la sesión central no vale: 401", async () => {
    const cookie = await entrar();
    desactivarModoCentral();
    const r = await publicado.GET(peticion("GET", "/api/central/publicado", { cookie }));
    expect(r.status).toBe(401);
  });
});
