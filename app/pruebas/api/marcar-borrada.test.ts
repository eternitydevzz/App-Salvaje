// R3-11, hallazgo 4 (12-dic): Zernio no deja despublicar en Instagram, así que la app no puede borrar un Reel.
// Tras borrarlo a mano en Instagram, «Marcar como borrada» pone publicacion.retirada_en sin esperar a que Zernio
// lo detecte (tarda horas). Desde entonces la app enseña «Borrada en Instagram» y deja de leer sus métricas.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as cuentas from "@/app/api/cuentas/route";
import * as lista from "@/app/api/publicaciones/route";
import * as borrada from "@/app/api/publicaciones/[id]/borrada/route";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let cuenta: string;

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  const r = await cuentas.POST(peticion("POST", "/api/cuentas", { cookie, cuerpo: { red: "instagram", usuario: "estudiodemo", zernio_cuenta_id: "Z1" } }));
  cuenta = (await r.json()).cuenta.id;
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

function pub(estado: "publicada" | "pendiente" | "fallida", retirada_en: string | null = null): string {
  const id = nuevoId();
  const t = "2026-12-12T20:00:00Z";
  db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, zernio_post_id, publicada_en, retirada_en, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'normal', ?, ?, ?, ?, ?, ?)").run(
    id, ids.marca_id, ids.persona_id, version(), cuenta, estado, estado === "fallida" ? null : `z-${id}`, estado === "publicada" ? t : null, retirada_en, t, t,
  );
  return id;
}

const retirada = (id: string) => (db.prepare("SELECT retirada_en FROM publicacion WHERE id = ?").get(id) as { retirada_en: string | null }).retirada_en;
const marcar = (id: string) => borrada.POST(peticion("POST", `/api/publicaciones/${id}/borrada`, { cookie }), params({ id }));

describe("POST /api/publicaciones/:id/borrada", () => {
  it("marca una publicada como borrada, lo enseña en la lista y deja rastro en Logs", async () => {
    const id = pub("publicada");
    const r = await marcar(id);
    expect(r.status).toBe(200);
    const cuando = retirada(id);
    expect(cuando).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    expect((await r.json()).publicacion).toMatchObject({ id, estado: "publicada", retirada_en: cuando });
    const l = await (await lista.GET(peticion("GET", "/api/publicaciones", { cookie }))).json();
    expect(l.publicaciones.find((p: { id: string }) => p.id === id).retirada_en).toBe(cuando);
    const tipos = (db.prepare("SELECT tipo FROM actividad").all() as { tipo: string }[]).map((a) => a.tipo);
    expect(tipos).toContain("publicacion.marcar_borrada");
  });

  it("si Zernio ya la había marcado, no cambia la hora que puso Zernio", async () => {
    const id = pub("publicada", "2026-12-12T22:10:00Z");
    const r = await marcar(id);
    expect(r.status).toBe(200);
    expect(retirada(id)).toBe("2026-12-12T22:10:00Z");
  });

  it("una pendiente o fallida no se puede marcar: 409 con mensaje en español y en inglés", async () => {
    for (const estado of ["pendiente", "fallida"] as const) {
      const id = pub(estado);
      const r = await marcar(id);
      expect(r.status).toBe(409);
      const e = (await r.json()).error;
      expect(e.codigo).toBe("no_publicada");
      expect(e.mensaje).toMatch(/publicadas/);
      expect(e.mensaje_en).toMatch(/published/);
      expect(retirada(id)).toBeNull();
    }
  });

  it("un id que no existe da 404", async () => {
    const r = await marcar("NOEXISTE");
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe("no_encontrado");
  });
});
