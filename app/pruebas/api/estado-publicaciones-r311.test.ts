// R3-11 (12-dic), hallazgos 1–3 del ensayo real:
// 1. Un Reel borrado en Instagram seguía «publicada» y se le leían métricas a 0. Zernio lo marca con
//    platforms[].removedFromPlatformAt (el estado sigue «published»): la app guarda publicacion.retirada_en y deja de leerlo.
// 2. Lo que Zernio deja «publishing» quedaba pendiente hasta la lectura horaria: ahora se sigue a los pocos segundos.
// 3. publicada_en guardaba la hora de la lectura: ahora la publishedAt real de Instagram.
import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as cuentas from "@/app/api/cuentas/route";
import * as lista from "@/app/api/publicaciones/route";
import { nuevoId } from "@/lib/ulid";
import { guardarClave } from "@/lib/conexiones";
import { leerMetricasAhora } from "@/lib/metricas";
import { seguirPublicacion } from "@/lib/estado-publicacion";
import { prepararPublicacion, publicar } from "@/lib/publicaciones";
import { fetchFalso } from "@/integraciones/comun/fetch-falso";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let cuenta: string;
const CLAVE = "zk_clave_de_prueba_r311";
const g = (status: number, cuerpo: unknown) => ({ _origen: "prueba", status, cuerpo });
const sinEspera = { esperas: [0, 0, 0, 0], dormir: async () => {} };

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  const r = await cuentas.POST(peticion("POST", "/api/cuentas", { cookie, cuerpo: { red: "instagram", usuario: "estudiodemo", zernio_cuenta_id: "Z1" } }));
  cuenta = (await r.json()).cuenta.id;
  guardarClave(db, ids, "zernio", CLAVE);
});

function version(): string {
  const t = new Date().toISOString();
  const bruto = nuevoId(), clip = nuevoId(), v = nuevoId();
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?)").run(bruto, ids.marca_id, ids.persona_id, t, t);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 0, 30, ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, t, t);
  fs.mkdirSync(path.join(datos, "versiones"), { recursive: true });
  fs.writeFileSync(path.join(datos, "versiones", `${v}.mp4`), "video");
  db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, descripcion, huella_dhash, ruta, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'base', 'x', ?, ?, 1, ?, ?)").run(v, ids.marca_id, ids.persona_id, clip, `h-${v}`, `versiones/${v}.mp4`, t, t);
  return v;
}

function pub(o: { estado: "publicada" | "pendiente"; zernio: string; publicada_en?: string | null }): string {
  const id = nuevoId();
  const t = "2026-12-12T20:00:00Z";
  db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, zernio_post_id, publicada_en, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'normal', ?, ?, ?, ?, ?)").run(
    id, ids.marca_id, ids.persona_id, version(), cuenta, o.estado, o.zernio, o.publicada_en === undefined ? t : o.publicada_en, t, t,
  );
  return id;
}

const fila = (id: string) => db.prepare("SELECT estado, publicada_en, retirada_en, error_id FROM publicacion WHERE id = ?").get(id) as { estado: string; publicada_en: string | null; retirada_en: string | null; error_id: string | null };

/** Zernio falso: GET /v1/posts/{id} responde con `posts[id]`; analíticas con vistas para todos los ids. */
function zernio(posts: Record<string, unknown>, analiticas: string[] = []) {
  return fetchFalso((metodo, url) => {
    const m = url.pathname.match(/^\/api\/v1\/posts\/([^/]+)$/);
    if (metodo === "GET" && m) {
      const p = posts[decodeURIComponent(m[1])];
      return p ? g(200, { post: p }) : g(404, { error: "Post not found" });
    }
    if (url.pathname === "/api/v1/analytics") return g(200, { posts: analiticas.map((id) => ({ _id: id, platform: "instagram", analytics: { views: 10, likes: 1, comments: 0, shares: 0, saves: 0 } })), pagination: { page: 1, limit: 50, total: analiticas.length, pages: 1 } });
    return g(404, { error: "no previsto" });
  });
}

describe("hallazgo 1: Reel borrado en Instagram", () => {
  it("la lectura marca retirada_en, no guarda métricas de ese Reel y sí de los demás", async () => {
    const borrado = pub({ estado: "publicada", zernio: "PB" });
    const vivo = pub({ estado: "publicada", zernio: "PV" });
    const f = zernio(
      {
        PB: { _id: "PB", status: "published", platforms: [{ platform: "instagram", status: "published", removedFromPlatformAt: "2026-12-12T20:45:00Z" }] },
        PV: { _id: "PV", status: "published", platforms: [{ platform: "instagram", status: "published" }] },
      },
      ["PB", "PV"],
    );
    const r = await leerMetricasAhora(db, ids, { fetch: f.fetch, simular: false });
    expect(r.retiradas).toEqual([borrado]);
    expect(fila(borrado)).toMatchObject({ estado: "publicada", retirada_en: "2026-12-12T20:45:00Z" });
    expect(fila(vivo).retirada_en).toBeNull();
    const conMetrica = db.prepare("SELECT publicacion_id FROM metrica").all().map((x) => (x as { publicacion_id: string }).publicacion_id);
    expect(conMetrica).toEqual([vivo]);
  });

  it("una ya retirada no se vuelve a consultar ni a leer", async () => {
    const borrado = pub({ estado: "publicada", zernio: "PB" });
    db.prepare("UPDATE publicacion SET retirada_en = '2026-12-12T20:45:00Z' WHERE id = ?").run(borrado);
    const f = zernio({}, ["PB"]);
    const r = await leerMetricasAhora(db, ids, { fetch: f.fetch, simular: false });
    expect(r).toMatchObject({ lecturas: 0, retiradas: [] });
    expect(f.llamadas.some((l) => l.url.pathname.startsWith("/api/v1/posts/"))).toBe(false);
  });

  it("si Zernio no responde al comprobar, se leen las métricas igual y el fallo queda en Logs", async () => {
    const vivo = pub({ estado: "publicada", zernio: "PV" });
    const f = fetchFalso((metodo, url) =>
      url.pathname.startsWith("/api/v1/posts/") ? g(500, { error: "caído" }) : g(200, { posts: [{ _id: "PV", platform: "instagram", analytics: { views: 3 } }], pagination: { page: 1, limit: 50, total: 1, pages: 1 } }),
    );
    const r = await leerMetricasAhora(db, ids, { fetch: f.fetch, simular: false });
    expect(r.lecturas).toBe(1);
    expect(fila(vivo).retirada_en).toBeNull();
    expect((db.prepare("SELECT COUNT(*) n FROM error_app WHERE sitio = 'metricas.retiradas'").get() as { n: number }).n).toBe(1);
  });

  it("GET /api/publicaciones enseña retirada_en", async () => {
    const borrado = pub({ estado: "publicada", zernio: "PB" });
    db.prepare("UPDATE publicacion SET retirada_en = '2026-12-12T20:45:00Z' WHERE id = ?").run(borrado);
    const j = await (await lista.GET(peticion("GET", "/api/publicaciones", { cookie }))).json();
    expect(j.publicaciones.find((p: { id: string }) => p.id === borrado).retirada_en).toBe("2026-12-12T20:45:00Z");
  });
});

describe("hallazgo 2: seguir una publicación que Zernio aún no ha terminado", () => {
  it("consulta hasta que sale publicada y guarda la hora real", async () => {
    const p = pub({ estado: "pendiente", zernio: "PP", publicada_en: null });
    let n = 0;
    const f = fetchFalso(() => {
      n++;
      return n < 3
        ? g(200, { post: { _id: "PP", status: "publishing", platforms: [{ platform: "instagram", status: "processing" }] } })
        : g(200, { post: { _id: "PP", status: "published", platforms: [{ platform: "instagram", status: "published", publishedAt: "2026-12-12T20:35:44Z" }] } });
    });
    const estado = await seguirPublicacion(db, ids, p, { fetch: f.fetch, simular: false, ...sinEspera });
    expect(estado).toBe("publicada");
    expect(fila(p)).toMatchObject({ estado: "publicada", publicada_en: "2026-12-12T20:35:44Z" });
    expect(f.llamadas).toHaveLength(3);
    expect(f.llamadas[0].url.pathname).toBe("/api/v1/posts/PP");
  });

  it("si Instagram la rechaza, queda fallida con su motivo en Logs", async () => {
    const p = pub({ estado: "pendiente", zernio: "PF", publicada_en: null });
    const f = zernio({ PF: { _id: "PF", status: "failed", platforms: [{ platform: "instagram", status: "failed", errorMessage: "Trial Reels require 200+ followers" }] } });
    expect(await seguirPublicacion(db, ids, p, { fetch: f.fetch, simular: false, ...sinEspera })).toBe("fallida");
    const r = fila(p);
    expect(r.estado).toBe("fallida");
    expect((db.prepare("SELECT texto FROM error_app WHERE id = ?").get(r.error_id) as { texto: string }).texto).toContain("200+ followers");
  });

  it("un fallo de red no lanza: sigue pendiente (la lectura horaria lo recoge)", async () => {
    const p = pub({ estado: "pendiente", zernio: "PR", publicada_en: null });
    const f = fetchFalso(() => g(503, { error: "x" }));
    expect(await seguirPublicacion(db, ids, p, { fetch: f.fetch, simular: false, ...sinEspera })).toBe("pendiente");
    expect(fila(p).estado).toBe("pendiente");
  });

  it("si otra cosa ya la cambió, deja de consultar", async () => {
    const p = pub({ estado: "publicada", zernio: "PX" });
    const f = zernio({});
    expect(await seguirPublicacion(db, ids, p, { fetch: f.fetch, simular: false, ...sinEspera })).toBe("publicada");
    expect(f.llamadas).toHaveLength(0);
  });

  it("publicar lanza el seguimiento solo si queda pendiente y no está programada", async () => {
    const respuesta = (post: unknown) =>
      fetchFalso((metodo, url) => {
        if (url.pathname === "/api/v1/media/presign") return g(200, { uploadUrl: "https://almacen.invalid/s", publicUrl: "https://media.zernio.com/temp/v.mp4", expiresIn: 3600 });
        if (metodo === "PUT") return g(200, null);
        return g(201, { post });
      });
    const seguir = vi.fn();
    const enCurso = await publicar(db, ids, prepararPublicacion(db, ids.marca_id, { version_id: version(), cuenta_social_id: cuenta, tipo: "normal" }), {
      fetch: respuesta({ _id: "Q1", status: "publishing", platforms: [{ platform: "instagram", status: "processing" }] }).fetch,
      simular: false,
      seguir,
    });
    expect(enCurso.estado).toBe("pendiente");
    expect(seguir).toHaveBeenCalledWith(enCurso.id);
    seguir.mockClear();
    db.prepare("UPDATE publicacion SET creado_en = '2026-01-01T00:00:00Z', publicada_en = '2026-01-01T00:00:00Z'").run(); // fuera de la regla de 30 min
    const hecha = await publicar(db, ids, prepararPublicacion(db, ids.marca_id, { version_id: version(), cuenta_social_id: cuenta, tipo: "normal" }), {
      fetch: respuesta({ _id: "Q2", status: "published", platforms: [{ platform: "instagram", status: "published", publishedAt: "2026-12-12T20:35:44Z" }] }).fetch,
      simular: false,
      seguir,
    });
    expect(hecha).toMatchObject({ estado: "publicada", publicada_en: "2026-12-12T20:35:44Z" });
    expect(seguir).not.toHaveBeenCalled();
  });
});

describe("hallazgo 3: la hora real de publicación", () => {
  it("al pasar de pendiente a publicada en la lectura, guarda la publishedAt de Instagram", async () => {
    const p = pub({ estado: "pendiente", zernio: "65f1c0a9e2b5af0012ab34cd", publicada_en: null });
    const f = fetchFalso((metodo, url) => {
      if (url.pathname === "/api/v1/posts" && metodo === "GET")
        return g(200, { posts: [{ _id: "65f1c0a9e2b5af0012ab34cd", status: "published", platforms: [{ platform: "instagram", status: "published", publishedAt: "2026-12-12T20:35:44Z" }] }], pagination: { page: 1, limit: 50, total: 1, pages: 1 } });
      if (url.pathname.startsWith("/api/v1/posts/")) return g(200, { post: { _id: "65f1c0a9e2b5af0012ab34cd", status: "published", platforms: [{ platform: "instagram", status: "published" }] } });
      return g(200, { posts: [], pagination: { page: 1, limit: 50, total: 0, pages: 1 } });
    });
    const r = await leerMetricasAhora(db, ids, { fetch: f.fetch, simular: false });
    expect(r.actualizadas).toBe(1);
    expect(fila(p)).toMatchObject({ estado: "publicada", publicada_en: "2026-12-12T20:35:44Z" });
  });
});

// Mejora 2 del informe de R3-11 (docs/INFORME-R3-11.md §4): Zernio tarda horas en ver un Reel borrado (≥ 3 h 43 min en el
// ensayo) y mientras tanto las lecturas daban 0. Si un Reel ya tenía vistas y la lectura da 0 vistas, no se guarda esa
// fila: es señal de borrado. Se avisa en Errores (un solo aviso por publicación, aunque se repita cada hora).
describe("mejora 2: lectura a 0 de un Reel que ya tenía vistas", () => {
  const analiticas = (vistas: Record<string, number>) =>
    fetchFalso((metodo, url) => {
      const m = url.pathname.match(/^\/api\/v1\/posts\/([^/]+)$/);
      if (metodo === "GET" && m) return g(200, { post: { _id: decodeURIComponent(m[1]), status: "published", platforms: [{ platform: "instagram", status: "published" }] } });
      if (url.pathname === "/api/v1/analytics")
        return g(200, { posts: Object.entries(vistas).map(([id, v]) => ({ _id: id, platform: "instagram", analytics: { views: v, likes: 0, comments: 0, shares: 0, saves: 0 } })), pagination: { page: 1, limit: 50, total: 1, pages: 1 } });
      return g(404, { error: "no previsto" });
    });
  const lecturas = (id: string) => (db.prepare("SELECT vistas FROM metrica WHERE publicacion_id = ? ORDER BY leida_en, rowid").all(id) as { vistas: number }[]).map((x) => x.vistas);
  const previa = (id: string, vistas: number) =>
    db.prepare("INSERT INTO metrica (id, marca_id, persona_id, publicacion_id, leida_en, vistas, likes, comentarios, compartidos, guardados, retencion, creado_en, actualizado_en) VALUES (?, ?, ?, ?, '2026-12-12T21:00:00Z', ?, 0, 0, 0, 0, NULL, '2026-12-12T21:00:00Z', '2026-12-12T21:00:00Z')").run(nuevoId(), ids.marca_id, ids.persona_id, id, vistas);
  const avisos = () => db.prepare("SELECT texto, veces FROM error_app WHERE sitio = 'metricas.a_cero'").all() as { texto: string; veces: number }[];

  it("tenía 120 vistas y la lectura da 0: no guarda la fila, la devuelve en a_cero y avisa una vez", async () => {
    const p = pub({ estado: "publicada", zernio: "PX" });
    previa(p, 120);
    const r = await leerMetricasAhora(db, ids, { fetch: analiticas({ PX: 0 }).fetch, simular: false });
    expect(r).toMatchObject({ lecturas: 0, a_cero: [p] });
    expect(lecturas(p)).toEqual([120]);
    await leerMetricasAhora(db, ids, { fetch: analiticas({ PX: 0 }).fetch, simular: false });
    expect(lecturas(p)).toEqual([120]);
    const a = avisos();
    expect(a).toHaveLength(1);
    expect(a[0].veces).toBe(2);
    expect(a[0].texto).toMatch(/@estudiodemo/);
    expect(a[0].texto).toMatch(/120 vistas/);
    expect(a[0].texto).toMatch(/Marcar como borrada/);
  });

  it("la primera lectura a 0, una que sigue subiendo o una que nunca tuvo vistas se guardan como siempre", async () => {
    const nueva = pub({ estado: "publicada", zernio: "PN" });
    const sube = pub({ estado: "publicada", zernio: "PS" });
    const nunca = pub({ estado: "publicada", zernio: "P0" });
    previa(sube, 120);
    previa(nunca, 0);
    const r = await leerMetricasAhora(db, ids, { fetch: analiticas({ PN: 0, PS: 130, P0: 0 }).fetch, simular: false });
    expect(r).toMatchObject({ lecturas: 3, a_cero: [] });
    expect(lecturas(nueva)).toEqual([0]);
    expect(lecturas(sube)).toEqual([120, 130]);
    expect(lecturas(nunca)).toEqual([0, 0]);
    expect(avisos()).toEqual([]);
  });
});
