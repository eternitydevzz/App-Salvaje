// F9 · formación y onboarding (agente A12): rutas /api/central/formacion. Doble del central, nunca Supabase real ni Bunny.
// La RLS (quién ve y quién crea) se prueba en central/pruebas/formacion.test.ts contra el local; aquí, lo que decide la app.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import { DobleCentral, MATEO, ANA, FERNANDO, ID_HUGO, ID_CRIS, activarModoCentral, desactivarModoCentral } from "../doble-central";
import * as sesion from "@/app/api/sesion/route";
import * as formacion from "@/app/api/central/formacion/route";
import * as vista from "@/app/api/central/formacion/[id]/vista/route";
import * as onboarding from "@/app/api/central/formacion/onboarding/route";
import { enlaceBunny, PASOS_ONBOARDING } from "@/app/api/central/formacion/datos";

let doble: DobleCentral;

function leccion(id: string, cliente_id: string | null, titulo: string, orden = 1) {
  return { id, cliente_id, titulo, duracion: "9 min", video_url: null, resumen: "r", pasos: ["a"], mapa: ["x", "y"], orden, creado_en: `2026-12-1${orden}T00:00:00Z` };
}

beforeEach(() => {
  prepararApp();
  activarModoCentral();
  doble = new DobleCentral().instalar();
  doble.usuario(MATEO);
  doble.usuario(ANA);
  doble.usuario(FERNANDO);
  doble.cliente(ID_HUGO, "Hugo · Digital Guidance");
  doble.cliente(ID_CRIS, "Fernando Ortiz");
  doble.membresia(MATEO.id, ID_HUGO, "clipper");
  doble.poner("leccion", leccion("L2", ID_HUGO, "De Hugo", 2));
  doble.poner("leccion", leccion("L1", null, "Para todos", 1));
  doble.poner("leccion", leccion("L3", ID_CRIS, "De Fernando", 3));
  doble.poner("leccion", { ...leccion("L4", null, "Borrada", 4), eliminado_en: "2026-12-01T00:00:00Z" });
  doble.poner("leccion_vista", { id: `${MATEO.id}:L1`, persona_id: MATEO.id, leccion_id: "L1" });
});

afterEach(() => {
  doble.quitar();
  desactivarModoCentral();
});

async function entrar(u: { email: string; contrasena: string }): Promise<string> {
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: u.email, contrasena: u.contrasena } }));
  expect(r.status).toBe(200);
  return cookieDe(r);
}

describe("enlaceBunny", () => {
  it("acepta enlaces https de Bunny y da el del reproductor; el resto, null", () => {
    expect(enlaceBunny("https://iframe.mediadelivery.net/play/123/abc-def")).toEqual({ url: "https://iframe.mediadelivery.net/play/123/abc-def", embebido: "https://iframe.mediadelivery.net/embed/123/abc-def" });
    expect(enlaceBunny(" https://iframe.mediadelivery.net/embed/123/abc ")).toEqual({ url: "https://iframe.mediadelivery.net/embed/123/abc", embebido: "https://iframe.mediadelivery.net/embed/123/abc" });
    expect(enlaceBunny("https://mi-zona.b-cdn.net/clase.mp4")).toEqual({ url: "https://mi-zona.b-cdn.net/clase.mp4", embebido: null });
    expect(enlaceBunny("http://iframe.mediadelivery.net/embed/1/2")).toBeNull();
    expect(enlaceBunny("https://youtube.com/watch?v=1")).toBeNull();
    expect(enlaceBunny("https://mediadelivery.net.malo.com/embed/1/2")).toBeNull();
    expect(enlaceBunny("javascript:alert(1)")).toBeNull();
  });
});

describe("GET /api/central/formacion", () => {
  it("el clipper ve las de todos y las de su cliente, en orden, sin borradas, con «vista» marcada", async () => {
    const cookie = await entrar(MATEO);
    const r = await formacion.GET(peticion("GET", "/api/central/formacion", { cookie }));
    expect(r.status).toBe(200);
    const d = await r.json();
    expect(d.rol).toBe("clipper");
    expect(d.puede_crear).toBe(false);
    expect(d.cliente).toEqual({ id: ID_HUGO, nombre: "Hugo · Digital Guidance" });
    expect(d.lecciones.map((l: { id: string; vista: boolean }) => [l.id, l.vista])).toEqual([["L1", true], ["L2", false]]);
    expect(d.lecciones[1]).toMatchObject({ titulo: "De Hugo", duracion: "9 min", resumen: "r", pasos: ["a"], mapa: ["x", "y"], video_url: null, video_embebido: null });
  });

  it("el usuario no ve Formación: 403", async () => {
    doble.membresia(MATEO.id, ID_HUGO, "usuario");
    const cookie = await entrar(MATEO);
    const r = await formacion.GET(peticion("GET", "/api/central/formacion", { cookie }));
    expect(r.status).toBe(403);
    expect((await r.json()).error.codigo).toBe("sin_permiso");
  });

  it("sin cliente elegido, 409; sin sesión, 401; en modo local, 404 o 401", async () => {
    const cookie = await entrar(ANA);
    expect((await formacion.GET(peticion("GET", "/api/central/formacion", { cookie }))).status).toBe(409);
    expect((await formacion.GET(peticion("GET", "/api/central/formacion"))).status).toBe(401);
    doble.quitar();
    desactivarModoCentral();
    expect([401, 404]).toContain((await formacion.GET(peticion("GET", "/api/central/formacion"))).status);
  });

  it("si el central no contesta, 503 sin_conexion", async () => {
    const cookie = await entrar(MATEO);
    doble.caido = true;
    const r = await formacion.GET(peticion("GET", "/api/central/formacion", { cookie }));
    expect(r.status).toBe(503);
  });
});

describe("POST /api/central/formacion (nueva lección)", () => {
  const cuerpo = {
    titulo: "  Crear multicuentas  ",
    duracion: "12 min",
    video_url: "https://iframe.mediadelivery.net/play/123/abc",
    resumen: "Hasta 5 cuentas.",
    pasos: ["Email nuevo", " ", "Crear cuenta"],
    mapa: ["Email", "Cuenta"],
  };

  it("el admin de clippers la crea para su cliente, con el enlace pegado y sin llamar a Bunny", async () => {
    doble.membresia(MATEO.id, ID_HUGO, "admin_clippers");
    const red = vi.spyOn(globalThis, "fetch");
    const cookie = await entrar(MATEO);
    const r = await formacion.POST(peticion("POST", "/api/central/formacion", { cookie, cuerpo }));
    expect(r.status).toBe(201);
    const { leccion: l } = await r.json();
    const fila = doble.filas("leccion").find((f) => f.id === l.id)!;
    expect(fila).toMatchObject({ cliente_id: ID_HUGO, titulo: "Crear multicuentas", video_url: cuerpo.video_url, pasos: ["Email nuevo", "Crear cuenta"], mapa: ["Email", "Cuenta"], orden: 3 });
    expect(red).not.toHaveBeenCalled();
    red.mockRestore();
  });

  it("el superadmin puede hacerla para todos los clientes; un admin que lo pide, la crea solo para el suyo", async () => {
    const c1 = await entrar(FERNANDO);
    const r1 = await formacion.POST(peticion("POST", "/api/central/formacion", { cookie: c1, cuerpo: { ...cuerpo, para_todos: true } }));
    expect(r1.status).toBe(201);
    const creada = doble.filas("leccion").find((f) => f.titulo === "Crear multicuentas")!;
    expect(creada.cliente_id).toBeNull();

    doble.membresia(MATEO.id, ID_HUGO, "admin");
    const c2 = await entrar(MATEO);
    const r2 = await formacion.POST(peticion("POST", "/api/central/formacion", { cookie: c2, cuerpo: { ...cuerpo, titulo: "Del admin", para_todos: true } }));
    expect(r2.status).toBe(201);
    expect(doble.filas("leccion").find((f) => f.titulo === "Del admin")!.cliente_id).toBe(ID_HUGO);
  });

  it("el clipper no crea lecciones: 403 y nada en el central", async () => {
    const cookie = await entrar(MATEO);
    const r = await formacion.POST(peticion("POST", "/api/central/formacion", { cookie, cuerpo }));
    expect(r.status).toBe(403);
    expect(doble.filas("leccion")).toHaveLength(4);
  });

  it("sin título o con un enlace que no es de Bunny: 400 con el campo", async () => {
    doble.membresia(MATEO.id, ID_HUGO, "admin");
    const cookie = await entrar(MATEO);
    const sinTitulo = await formacion.POST(peticion("POST", "/api/central/formacion", { cookie, cuerpo: { ...cuerpo, titulo: " " } }));
    expect(sinTitulo.status).toBe(400);
    expect((await sinTitulo.json()).error.campo).toBe("titulo");
    const otroVideo = await formacion.POST(peticion("POST", "/api/central/formacion", { cookie, cuerpo: { ...cuerpo, video_url: "https://youtube.com/x" } }));
    expect(otroVideo.status).toBe(400);
    expect((await otroVideo.json()).error.campo).toBe("video_url");
    const sinVideo = await formacion.POST(peticion("POST", "/api/central/formacion", { cookie, cuerpo: { ...cuerpo, video_url: "" } }));
    expect(sinVideo.status).toBe(201);
  });
});

describe("POST /api/central/formacion/:id/vista", () => {
  it("marca como vista con id persona:lección; repetirlo no duplica", async () => {
    const cookie = await entrar(MATEO);
    for (let i = 0; i < 2; i++) {
      const r = await vista.POST(peticion("POST", "/api/central/formacion/L2/vista", { cookie }), params({ id: "L2" }));
      expect(r.status).toBe(200);
    }
    expect(doble.filas("leccion_vista").filter((f) => f.leccion_id === "L2")).toEqual([
      expect.objectContaining({ id: `${MATEO.id}:L2`, persona_id: MATEO.id, leccion_id: "L2" }),
    ]);
  });

  it("una lección que no ve (de otro cliente o inexistente): 404", async () => {
    const cookie = await entrar(MATEO);
    const r = await vista.POST(peticion("POST", "/api/central/formacion/L3/vista", { cookie }), params({ id: "L3" }));
    expect(r.status).toBe(404);
    expect(doble.filas("leccion_vista")).toHaveLength(1);
  });
});

describe("/api/central/formacion/onboarding", () => {
  it("sin progreso: Mac, nada hecho, y se enseña (rol que conecta cuentas)", async () => {
    const cookie = await entrar(MATEO);
    const r = await onboarding.GET(peticion("GET", "/api/central/formacion/onboarding", { cookie }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ progreso: { plataforma: "mac", hechos: [], pospuesto: false }, pasos: [...PASOS_ONBOARDING], mostrar: true });
  });

  it("PUT guarda el progreso en el central y GET lo devuelve; «Luego» deja de enseñarlo solo", async () => {
    const cookie = await entrar(MATEO);
    const p = await onboarding.PUT(peticion("PUT", "/api/central/formacion/onboarding", { cookie, cuerpo: { plataforma: "windows", hechos: ["claude", "ffmpeg", "claude"] } }));
    expect(p.status).toBe(200);
    expect(doble.filas("onboarding_progreso")).toEqual([expect.objectContaining({ id: MATEO.id, persona_id: MATEO.id, plataforma: "windows", hechos: ["ffmpeg", "claude"], pospuesto: false })]);
    await onboarding.PUT(peticion("PUT", "/api/central/formacion/onboarding", { cookie, cuerpo: { pospuesto: true } }));
    const d = await (await onboarding.GET(peticion("GET", "/api/central/formacion/onboarding", { cookie }))).json();
    expect(d.progreso).toEqual({ plataforma: "windows", hechos: ["ffmpeg", "claude"], pospuesto: true });
    expect(d.mostrar).toBe(false);
  });

  it("con los 6 pasos hechos ya no se enseña solo", async () => {
    const cookie = await entrar(MATEO);
    await onboarding.PUT(peticion("PUT", "/api/central/formacion/onboarding", { cookie, cuerpo: { hechos: [...PASOS_ONBOARDING] } }));
    const d = await (await onboarding.GET(peticion("GET", "/api/central/formacion/onboarding", { cookie }))).json();
    expect(d.mostrar).toBe(false);
  });

  it("pasos o plataforma inventados: 400", async () => {
    const cookie = await entrar(MATEO);
    expect((await onboarding.PUT(peticion("PUT", "/api/central/formacion/onboarding", { cookie, cuerpo: { hechos: ["hackear"] } }))).status).toBe(400);
    expect((await onboarding.PUT(peticion("PUT", "/api/central/formacion/onboarding", { cookie, cuerpo: { plataforma: "linux" } }))).status).toBe(400);
  });

  it("el usuario (rol de solo mirar) no recibe el onboarding solo", async () => {
    doble.membresia(MATEO.id, ID_HUGO, "usuario");
    const cookie = await entrar(MATEO);
    const d = await (await onboarding.GET(peticion("GET", "/api/central/formacion/onboarding", { cookie }))).json();
    expect(d.mostrar).toBe(false);
  });
});
