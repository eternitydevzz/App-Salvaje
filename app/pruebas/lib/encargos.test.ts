// B5 · trabajador de encargos: la app de la persona que ejecuta atiende lo que le piden desde el central (V2-FR-052).
// Doble del central y Zernio simulado (MCLIPS_SIMULAR=1); el motor de versiones, sustituido por uno de mentira.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { prepararApp } from "../ayuda";
import { DobleCentral, MATEO, ID_HUGO, activarModoCentral, desactivarModoCentral, jwtDePrueba } from "../doble-central";
import { crearCuenta, crearVersion, entrarComo, type Ids } from "../central-fixtura";
import { atenderEncargos } from "@/lib/central/encargos";
import { tokenCentralDe } from "@/lib/central/sesion-central";
import { colaDeLaApp } from "@/lib/trabajos";
import { nuevoId } from "@/lib/ulid";

let db: Database.Database;
let datos: string;
let doble: DobleCentral;
let ids: Ids;
let token: string;
let cuenta: string;

const NAVARRO = "6b1d2a3c-0000-4000-8000-00000000000d";

function encargo(tipo: "publicar" | "crear_versiones", d: Record<string, unknown>, ejecuta = MATEO.id): string {
  const id = nuevoId();
  doble.poner("encargo", { id, cliente_id: ID_HUGO, pedido_por: NAVARRO, ejecuta, tipo, datos: d, estado: "pendiente", resultado: null, actualizado_en: new Date().toISOString() });
  return id;
}
const enCentral = (id: string) => doble.tabla("encargo").get(id)!;

/** Anota el nombre de cada `rpc` al central (el doble solo lleva la cuenta total). */
function contarRpcs(): string[] {
  const nombres: string[] = [];
  const original = doble.clienteCon.bind(doble);
  doble.clienteCon = (t) => {
    const c = original(t) as unknown as { rpc: (n: string, ...r: unknown[]) => Promise<unknown> };
    const rpc = c.rpc;
    c.rpc = (n, ...r) => {
      nombres.push(n);
      return rpc(n, ...r);
    };
    return c as unknown as ReturnType<typeof original>;
  };
  return nombres;
}

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  activarModoCentral();
  doble = new DobleCentral().instalar();
  doble.usuario(MATEO);
  doble.cliente(ID_HUGO, "Hugo · Digital Guidance");
  doble.membresia(MATEO.id, ID_HUGO, "clipper");
  const { tokenLocal } = await entrarComo(MATEO);
  token = (await tokenCentralDe(tokenLocal))!;
  ids = { marca_id: ID_HUGO, persona_id: MATEO.id };
  cuenta = crearCuenta(db, ids);
});

afterEach(() => {
  doble.quitar();
  desactivarModoCentral();
});

describe("atenderEncargos · publicar", () => {
  it("una versión que no está en este equipo acaba fallido con «Esta versión no está en este equipo»", async () => {
    const id = encargo("publicar", { version_id: "01JNOEXISTE000000000000000", cuenta_social_id: cuenta, tipo: "trial" });
    expect(await atenderEncargos(db, token)).toBe(1);
    expect(enCentral(id).estado).toBe("fallido");
    expect((enCentral(id).resultado as { motivo: string }).motivo).toBe("Esta versión no está en este equipo.");
  });

  it("uno válido publica (Zernio simulado) y queda hecho con el zernio_post_id", async () => {
    const { version } = crearVersion(db, datos, ids);
    const id = encargo("publicar", { version_id: version, cuenta_social_id: cuenta, tipo: "trial" });
    expect(await atenderEncargos(db, token)).toBe(1);
    const e = enCentral(id);
    expect(e.estado).toBe("hecho");
    const r = e.resultado as { publicacion_id: string; zernio_post_id: string };
    expect(r.zernio_post_id).toBeTruthy();
    const local = db.prepare("SELECT persona_id, marca_id, zernio_post_id, version_id FROM publicacion WHERE id = ?").get(r.publicacion_id);
    expect(local).toEqual({ persona_id: MATEO.id, marca_id: ID_HUGO, zernio_post_id: r.zernio_post_id, version_id: version });
  });

  it("uno que rompe la regla de 4 días queda fallido con el texto de la regla", async () => {
    const { version } = crearVersion(db, datos, ids);
    const hace1dia = new Date(Date.now() - 24 * 3600_000).toISOString();
    db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'trial', 'publicada', ?, ?)").run(
      nuevoId(), ID_HUGO, MATEO.id, version, cuenta, hace1dia, hace1dia,
    );
    const id = encargo("publicar", { version_id: version, cuenta_social_id: cuenta, tipo: "trial" });
    await atenderEncargos(db, token);
    expect(enCentral(id).estado).toBe("fallido");
    const r = enCentral(id).resultado as { motivo: string; codigo: string };
    expect(r.codigo).toBe("regla_4_dias");
    expect(r.motivo).toMatch(/^Este vídeo ya se usó en @prueba_maestria/);
  });

  it("no atiende los encargos de otra persona", async () => {
    const { version } = crearVersion(db, datos, ids);
    const id = encargo("publicar", { version_id: version, cuenta_social_id: cuenta }, "otra-persona");
    expect(await atenderEncargos(db, token)).toBe(0);
    expect(enCentral(id).estado).toBe("pendiente");
  });

  it("nunca se atienden dos a la vez: la segunda llamada mientras corre la primera no toma nada", async () => {
    const { version } = crearVersion(db, datos, ids);
    encargo("publicar", { version_id: version, cuenta_social_id: cuenta, tipo: "trial" });
    // Solo cuentan las tomas: publicar() también llama a `publicaciones_de_cuenta` (A5) y eso no es tomar encargos.
    const rpcs = contarRpcs();
    const [a, b] = await Promise.all([atenderEncargos(db, token), atenderEncargos(db, token)]);
    expect([a, b].sort()).toEqual([0, 1]);
    expect(rpcs.filter((n) => n === "tomar_encargos")).toHaveLength(1);
    expect(rpcs).toContain("publicaciones_de_cuenta");
  });

  it("con el central caído no toma nada y no lanza", async () => {
    doble.caido = true;
    expect(await atenderEncargos(db, token)).toBe(0);
  });

  it("un token de otra persona no sirve para los de esta (el central decide por el JWT)", async () => {
    encargo("publicar", { version_id: "x", cuenta_social_id: cuenta });
    expect(await atenderEncargos(db, jwtDePrueba("otra", Math.floor(Date.now() / 1000) + 3600))).toBe(0);
  });
});

describe("pasada de fondo (cada 30 s con sesión abierta)", () => {
  it("atiende los encargos de la persona de la sesión abierta", async () => {
    const { pasadaEncargos } = await import("@/lib/central/fondo");
    const id = encargo("publicar", { version_id: "01JNOEXISTE000000000000000", cuenta_social_id: cuenta });
    expect(await pasadaEncargos(db)).toBe(1);
    expect(enCentral(id).estado).toBe("fallido");
  });

  it("en modo local no hace nada", async () => {
    desactivarModoCentral();
    const { pasadaEncargos } = await import("@/lib/central/fondo");
    encargo("publicar", { version_id: "x", cuenta_social_id: cuenta });
    expect(await pasadaEncargos(db)).toBeNull();
    expect(doble.llamadas.rpc).toBe(0);
  });

  it("los tipos de actividad de los encargos tienen texto en español e inglés", async () => {
    const { textoActividad } = await import("@/lib/actividad-textos");
    for (const t of ["encargo.publicar", "encargo.crear_versiones"]) {
      expect(textoActividad(t, "es")).not.toBe(t);
      expect(textoActividad(t, "en")).not.toBe(textoActividad(t, "es"));
    }
  });
});

describe("atenderEncargos · crear_versiones", () => {
  it("encola el motor de versiones del clip y marca hecho al terminar", async () => {
    const { clip } = crearVersion(db, datos, ids);
    fs.mkdirSync(path.join(datos, "clips"), { recursive: true });
    fs.writeFileSync(path.join(datos, "clips", "c.mp4"), "video");
    db.prepare("UPDATE clip SET ruta = 'clips/c.mp4' WHERE id = ?").run(clip);
    const cola = colaDeLaApp(db);
    const vistos: unknown[] = [];
    cola.registrar("versiones", { pesado: true }, async (entrada) => {
      vistos.push(entrada);
      return { datos: { ok: true } };
    });
    const id = encargo("crear_versiones", { clip_id: clip });
    expect(await atenderEncargos(db, token)).toBe(1);
    expect(vistos).toHaveLength(1);
    expect((vistos[0] as { dominio: { clip_id: string } }).dominio.clip_id).toBe(clip);
    expect(enCentral(id).estado).toBe("hecho");
    const t = db.prepare("SELECT persona_id, marca_id, estado FROM trabajo WHERE id = ?").get((enCentral(id).resultado as { trabajo_id: string }).trabajo_id);
    expect(t).toEqual({ persona_id: MATEO.id, marca_id: ID_HUGO, estado: "hecho" });
  });

  it("si el motor falla, el encargo queda fallido con el motivo", async () => {
    const { clip } = crearVersion(db, datos, ids);
    fs.mkdirSync(path.join(datos, "clips"), { recursive: true });
    fs.writeFileSync(path.join(datos, "clips", "c.mp4"), "video");
    db.prepare("UPDATE clip SET ruta = 'clips/c.mp4' WHERE id = ?").run(clip);
    colaDeLaApp(db).registrar("versiones", { pesado: true }, async () => {
      throw new Error("el motor se rompió");
    });
    const id = encargo("crear_versiones", { clip_id: clip });
    await atenderEncargos(db, token);
    expect(enCentral(id).estado).toBe("fallido");
    expect((enCentral(id).resultado as { motivo: string }).motivo).toMatch(/el motor se rompió/);
  });

  it("un clip que no está en este equipo acaba fallido", async () => {
    const id = encargo("crear_versiones", { clip_id: "01JNOEXISTE000000000000000" });
    await atenderEncargos(db, token);
    expect(enCentral(id).estado).toBe("fallido");
    expect((enCentral(id).resultado as { motivo: string }).motivo).toBe("Este clip no está en este equipo.");
  });
});
