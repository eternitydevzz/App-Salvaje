// Cuenta local (email + contraseña) con clave de recuperación que se muestra una sola vez (FR-002).
import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import type Database from "better-sqlite3";
import { nuevoId } from "./ulid";
import { ahoraIso } from "./fechas";
import { obtenerBase } from "./base";
import { hayCentral } from "./central/config";

export interface PersonaPublica {
  id: string;
  email: string;
  idioma_interfaz: "es" | "en";
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function hashear(texto: string): string {
  const sal = randomBytes(16);
  const hash = scryptSync(texto, sal, 32);
  return `scrypt:${sal.toString("base64")}:${hash.toString("base64")}`;
}

export function comprobarHash(texto: string, guardado: string): boolean {
  const [tipo, sal, hash] = guardado.split(":");
  if (tipo !== "scrypt" || !sal || !hash) return false;
  const esperado = Buffer.from(hash, "base64");
  const calculado = scryptSync(texto, Buffer.from(sal, "base64"), esperado.length);
  return timingSafeEqual(esperado, calculado);
}

/** 24 caracteres base32 en 6 grupos de 4 (120 bits). */
export function nuevaClaveRecuperacion(): string {
  const bytes = randomBytes(24);
  const letras = Array.from(bytes, (b) => BASE32[b % 32]).join("");
  return letras.match(/.{4}/g)!.join("-");
}

function normalizarClave(clave: string): string {
  return clave.toUpperCase().replace(/[^A-Z2-7]/g, "").match(/.{1,4}/g)?.join("-") ?? "";
}

function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emailValido(email: unknown): email is string {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.length <= 254;
}

export function contrasenaValida(c: unknown): c is string {
  return typeof c === "string" && c.length >= 8 && c.length <= 200;
}

function aPublica(f: Record<string, unknown>): PersonaPublica {
  return { id: f.id as string, email: f.email as string, idioma_interfaz: f.idioma_interfaz as "es" | "en" };
}

export function hayCuenta(db: Database.Database): boolean {
  return !!db.prepare("SELECT 1 FROM persona WHERE eliminado_en IS NULL LIMIT 1").get();
}

/** Crea la persona y la marca por defecto «Maestria» (FR-006). Devuelve la clave de recuperación en claro solo aquí. */
export function crearCuenta(
  db: Database.Database,
  email: string,
  contrasena: string,
): { persona: PersonaPublica; marca: { id: string }; clave_recuperacion: string } {
  const ahora = ahoraIso();
  const personaId = nuevoId();
  const marcaId = nuevoId();
  const clave = nuevaClaveRecuperacion();
  db.transaction(() => {
    db.prepare(
      `INSERT INTO persona (id, email, hash_contrasena, hash_recuperacion, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(personaId, normalizarEmail(email), hashear(contrasena), hashear(clave), ahora, ahora);
    db.prepare(`INSERT INTO marca (id, nombre, creado_en, actualizado_en) VALUES (?, 'Maestria', ?, ?)`).run(marcaId, ahora, ahora);
  })();
  const persona = aPublica(db.prepare("SELECT * FROM persona WHERE id = ?").get(personaId) as Record<string, unknown>);
  return { persona, marca: { id: marcaId }, clave_recuperacion: clave };
}

/** Para GET /api/sesion: persona pública si hay sesión abierta. */
export function personaPublica(db: Database.Database, id: string): PersonaPublica | null {
  const f = db.prepare("SELECT * FROM persona WHERE id = ? AND eliminado_en IS NULL").get(id) as Record<string, unknown> | undefined;
  return f ? aPublica(f) : null;
}

function buscarPersona(db: Database.Database, email: string): Record<string, unknown> | undefined {
  return db.prepare("SELECT * FROM persona WHERE email = ? AND eliminado_en IS NULL").get(normalizarEmail(email)) as
    | Record<string, unknown>
    | undefined;
}

export function comprobarContrasena(db: Database.Database, email: string, contrasena: string): PersonaPublica | null {
  const f = buscarPersona(db, email);
  if (!f) {
    // Mismo trabajo aunque no exista, para no delatar qué emails hay.
    comprobarHash(contrasena, hashear("relleno"));
    return null;
  }
  return comprobarHash(contrasena, f.hash_contrasena as string) ? aPublica(f) : null;
}

/** Cambia la contraseña con la clave de recuperación y entrega una clave nueva (la vieja deja de valer). */
export function recuperarCuenta(
  db: Database.Database,
  email: string,
  claveRecuperacion: string,
  contrasenaNueva: string,
): { persona: PersonaPublica; clave_recuperacion: string } | null {
  const f = buscarPersona(db, email);
  if (!f || !comprobarHash(normalizarClave(claveRecuperacion), f.hash_recuperacion as string)) return null;
  const nueva = nuevaClaveRecuperacion();
  const ahora = ahoraIso();
  db.prepare("UPDATE persona SET hash_contrasena = ?, hash_recuperacion = ?, actualizado_en = ? WHERE id = ?").run(
    hashear(contrasenaNueva),
    hashear(nueva),
    ahora,
    f.id,
  );
  return { persona: aPublica(f), clave_recuperacion: nueva };
}

// Sesiones abiertas (regla 8, cambiada el 2026-12-12): en la tabla `sesion` (migración 0008), solo con la huella SHA-256
// del token. Así reiniciar o actualizar la app no obliga a volver a entrar.
const DURACION_MS = 30 * 24 * 60 * 60 * 1000;

export function huella(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function abrirSesion(persona_id: string): string {
  const db = obtenerBase();
  const token = randomBytes(32).toString("base64url");
  const ahora = ahoraIso();
  cerrarDonde(db, "caduca_en < ?", ahora);
  // La marca de la app (como marcaActual de api.ts, que importa este archivo).
  const marca = db.prepare("SELECT id FROM marca WHERE eliminado_en IS NULL ORDER BY id LIMIT 1").get() as { id: string };
  db.prepare("INSERT INTO sesion (id, marca_id, persona_id, huella, caduca_en, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    nuevoId(), marca.id, persona_id, huella(token), ahoraIso(new Date(Date.now() + DURACION_MS)), ahora, ahora,
  );
  return token;
}

export function leerSesion(token: string | null | undefined): string | null {
  if (!token) return null;
  const db = obtenerBase();
  // Modo central (v2, B2): la sesión está en sesion_central (lib/central/sesion-central.ts). Su caducidad la marca el
  // refresh del central, no esta tabla.
  if (hayCentral()) {
    const c = db.prepare("SELECT persona_id FROM sesion_central WHERE token_local_hash = ?").get(huella(token)) as { persona_id: string } | undefined;
    return c?.persona_id ?? null;
  }
  const s = db.prepare("SELECT persona_id, caduca_en FROM sesion WHERE huella = ? AND eliminado_en IS NULL").get(huella(token)) as { persona_id: string; caduca_en: string } | undefined;
  if (!s) return null;
  if (s.caduca_en < ahoraIso()) {
    cerrarDonde(db, "huella = ?", huella(token));
    return null;
  }
  return s.persona_id;
}

export function cerrarSesion(token: string | null | undefined): void {
  if (token) cerrarDonde(obtenerBase(), "huella = ?", huella(token));
}

/** Cierra todas las sesiones abiertas de una persona (regla 40: al recuperar la cuenta). */
export function cerrarSesionesDe(persona_id: string): void {
  cerrarDonde(obtenerBase(), "persona_id = ?", persona_id);
}

/** Cierra (marca como borradas) las sesiones abiertas que cumplen `donde`. */
function cerrarDonde(db: Database.Database, donde: string, valor: string): void {
  const ahora = ahoraIso();
  db.prepare(`UPDATE sesion SET eliminado_en = ?, actualizado_en = ? WHERE eliminado_en IS NULL AND ${donde}`).run(ahora, ahora, valor);
}

/** Solo para pruebas: cada prueba usa su base nueva, así que no queda nada que olvidar. */
export function olvidarSesiones(): void {}

export const NOMBRE_COOKIE = "mclips_sesion";

export function cookieSesion(token: string): string {
  return `${NOMBRE_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DURACION_MS / 1000}`;
}

export function cookieBorrada(): string {
  return `${NOMBRE_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
}

export function tokenDe(req: Request): string | null {
  const cabecera = req.headers.get("cookie") ?? "";
  for (const parte of cabecera.split(";")) {
    const [nombre, ...resto] = parte.trim().split("=");
    if (nombre === NOMBRE_COOKIE) return resto.join("=") || null;
  }
  return null;
}
