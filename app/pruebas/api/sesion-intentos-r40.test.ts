// Regla 40 (informe 17, punto 6): recuperar la cuenta cierra las sesiones anteriores y
// POST /api/sesion y POST /api/sesion/recuperar limitan los fallos (5 en 15 minutos por email y por ruta).
import { describe, it, expect, beforeEach } from "vitest";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as recuperar from "@/app/api/sesion/recuperar/route";
import * as marca from "@/app/api/marca/route";
import { fijarRelojIntentos, reiniciarIntentos } from "@/lib/intentos";

let ahora = 1_800_000_000_000;
beforeEach(() => {
  prepararApp();
  reiniciarIntentos();
  ahora = 1_800_000_000_000;
  fijarRelojIntentos(() => ahora);
});

const datos = { email: "ana@ejemplo.com", contrasena: "contrasena-larga" };
const MIN = 60_000;

async function crearCuenta(): Promise<{ cookie: string; clave: string }> {
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: datos }));
  expect(r.status).toBe(201);
  return { cookie: cookieDe(r), clave: (await r.json()).clave_recuperacion };
}

const entrar = (cuerpo: Record<string, unknown>) => sesion.POST(peticion("POST", "/api/sesion", { cuerpo }));
const recuperarCon = (cuerpo: Record<string, unknown>) => recuperar.POST(peticion("POST", "/api/sesion/recuperar", { cuerpo }));
const malo = { ...datos, contrasena: "otra-cosa-larga" };
const claveMala = { email: datos.email, clave_recuperacion: "AAAA-AAAA-AAAA-AAAA-AAAA-AAAA", contrasena_nueva: "nueva-contrasena" };
const estadoMarca = async (cookie: string) => (await marca.GET(peticion("GET", "/api/marca", { cookie }))).status;

describe("recuperar cierra todas las sesiones anteriores", () => {
  it("las cookies viejas dejan de valer y la sesión nueva sigue abierta", async () => {
    const { cookie: c1, clave } = await crearCuenta();
    const c2 = cookieDe(await entrar(datos));
    expect(await estadoMarca(c1)).toBe(200);
    expect(await estadoMarca(c2)).toBe(200);
    const rec = await recuperarCon({ email: datos.email, clave_recuperacion: clave, contrasena_nueva: "nueva-contrasena" });
    expect(rec.status).toBe(200);
    const nueva = cookieDe(rec);
    expect(await estadoMarca(c1)).toBe(401);
    expect(await estadoMarca(c2)).toBe(401);
    expect(await estadoMarca(nueva)).toBe(200);
  });
});

describe("límite de intentos en POST /api/sesion", () => {
  it("el sexto intento fallido da 429 demasiados_intentos sin comprobar la contraseña", async () => {
    await crearCuenta();
    for (let i = 0; i < 5; i++) expect((await entrar(malo)).status).toBe(401);
    const r = await entrar(datos); // aun con la contraseña buena: no se comprueba
    expect(r.status).toBe(429);
    const { error } = await r.json();
    expect(error.codigo).toBe("demasiados_intentos");
    expect(error.mensaje).toMatch(/intentos/);
    expect(error.mensaje_en).toMatch(/attempts/i);
    expect(error.mensaje_en).not.toMatch(/[áéíóúñ¿¡]/i);
    expect(error.reintentar_en_s).toBe(15 * 60);
    expect(r.headers.get("set-cookie")).toBeNull();
  });

  it("cuenta por email en minúsculas", async () => {
    await crearCuenta();
    for (let i = 0; i < 5; i++) await entrar({ ...malo, email: i % 2 ? "ANA@Ejemplo.com" : "ana@ejemplo.com" });
    expect((await entrar({ ...datos, email: "Ana@EJEMPLO.com" })).status).toBe(429);
    // otro email no está bloqueado
    expect((await entrar({ ...malo, email: "otro@ejemplo.com" })).status).toBe(401);
  });

  it("un acierto pone el contador a cero", async () => {
    await crearCuenta();
    for (let i = 0; i < 4; i++) await entrar(malo);
    expect((await entrar(datos)).status).toBe(200);
    for (let i = 0; i < 4; i++) expect((await entrar(malo)).status).toBe(401);
    expect((await entrar(datos)).status).toBe(200);
  });

  it("al acabar la ventana de 15 minutos se puede volver a intentar", async () => {
    await crearCuenta();
    for (let i = 0; i < 5; i++) await entrar(malo);
    ahora += 10 * MIN;
    const r = await entrar(datos);
    expect(r.status).toBe(429);
    expect((await r.json()).error.reintentar_en_s).toBe(5 * 60);
    ahora += 5 * MIN;
    expect((await entrar(datos)).status).toBe(200);
  });

  it("cuenta por ruta: los fallos al entrar no bloquean recuperar", async () => {
    const { clave } = await crearCuenta();
    for (let i = 0; i < 5; i++) await entrar(malo);
    expect((await entrar(datos)).status).toBe(429);
    const rec = await recuperarCon({ email: datos.email, clave_recuperacion: clave, contrasena_nueva: "nueva-contrasena" });
    expect(rec.status).toBe(200);
  });
});

describe("límite de intentos en POST /api/sesion/recuperar", () => {
  it("el sexto intento da 429 aunque la clave sea buena; vuelve a valer al acabar la ventana", async () => {
    const { clave } = await crearCuenta();
    for (let i = 0; i < 5; i++) expect((await recuperarCon(claveMala)).status).toBe(401);
    const buena = { email: "ANA@ejemplo.com", clave_recuperacion: clave, contrasena_nueva: "nueva-contrasena" };
    const r = await recuperarCon(buena);
    expect(r.status).toBe(429);
    const { error } = await r.json();
    expect(error.codigo).toBe("demasiados_intentos");
    expect(error.mensaje_en).toMatch(/attempts/i);
    expect(error.reintentar_en_s).toBe(15 * 60);
    // no se cambió nada: la clave sigue valiendo cuando acaba la ventana
    ahora += 15 * MIN;
    expect((await recuperarCon(buena)).status).toBe(200);
  });

  it("un acierto pone el contador a cero", async () => {
    const { clave } = await crearCuenta();
    for (let i = 0; i < 4; i++) await recuperarCon(claveMala);
    const r = await recuperarCon({ email: datos.email, clave_recuperacion: clave, contrasena_nueva: "nueva-contrasena" });
    expect(r.status).toBe(200);
    const nuevaClave = (await r.json()).clave_recuperacion;
    for (let i = 0; i < 4; i++) expect((await recuperarCon(claveMala)).status).toBe(401);
    expect((await recuperarCon({ email: datos.email, clave_recuperacion: nuevaClave, contrasena_nueva: "otra-contrasena" })).status).toBe(200);
  });
});
