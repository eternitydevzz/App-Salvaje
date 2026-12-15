// F4b (V2-FR-025, publicar multi-red): descripciones por plataforma y publicar en TikTok, YouTube y Facebook por Zernio
// sin trialParams (los Trial Reels son solo de Instagram). Zernio con respuestas grabadas: nunca sale a internet.
import { describe, it, expect, beforeEach } from "vitest";
import type Database from "better-sqlite3";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import { crearVersion, type Ids } from "../central-fixtura";
import { nuevoId } from "@/lib/ulid";
import { guardarClave } from "@/lib/conexiones";
import { fetchFalso } from "@/integraciones/comun/fetch-falso";
import { crearClienteZernio } from "@/integraciones/zernio/cliente";
import presign from "@/integraciones/zernio/grabadas/presign.json";
import subida from "@/integraciones/zernio/grabadas/subida.json";
import crearPost from "@/integraciones/zernio/grabadas/crear-post.json";
import { prepararPublicacion, publicar } from "@/lib/publicaciones";
import { descripcionPorRed, motivoDescripcionRed, LIMITES_RED } from "@/lib/descripciones";
import { ErrorApiLocal } from "@/lib/api";

let db: Database.Database;
let datos: string;
let ids: Ids;

const GANCHO = "Así facturé diez mil en treinta días";
const HASHTAGS = "#ai #clips #negocio #reels #marketing";
const DESCRIPCION = `Te cuento cómo lo hice paso a paso. Comenta «AI» y te paso la guía.\n\n${HASHTAGS}`;

function cuentaDe(red: string): string {
  const id = nuevoId();
  const ahora = new Date().toISOString();
  db.prepare("INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, zernio_cuenta_id, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
    id, ids.marca_id, ids.persona_id, red, `hugo.${red}`, `zc-${red}`, ahora, ahora,
  );
  return id;
}

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  process.env.MCLIPS_SIMULAR = "1";
  await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })).then(cookieDe);
  ids = {
    marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id,
    persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id,
  };
});

describe("Descripciones por plataforma (V2-FR-025)", () => {
  it("Instagram: gancho de 4 a 9 palabras sin emojis y exactamente 5 hashtags", () => {
    expect(motivoDescripcionRed("instagram", { gancho: GANCHO, texto: DESCRIPCION })).toBeNull();
    expect(motivoDescripcionRed("instagram", { gancho: "Muy corto", texto: DESCRIPCION })).toMatch(/gancho de 2 palabras/);
    expect(motivoDescripcionRed("instagram", { gancho: "Así facturé diez mil 🔥 en un mes", texto: DESCRIPCION })).toMatch(/emojis/);
    expect(motivoDescripcionRed("instagram", { gancho: GANCHO, texto: "Texto #uno #dos" })).toMatch(/5 hashtags/);
    expect(motivoDescripcionRed("instagram", { gancho: GANCHO, texto: "x".repeat(2201) })).toMatch(/2200/);
  });

  it("TikTok, YouTube y Facebook: cada una con su límite de caracteres", () => {
    expect(LIMITES_RED).toMatchObject({ instagram: 2200, tiktok: 2200, youtube: 5000, facebook: 63206, youtube_titulo: 100 });
    expect(motivoDescripcionRed("tiktok", { gancho: null, texto: "x".repeat(2200) })).toBeNull();
    expect(motivoDescripcionRed("tiktok", { gancho: null, texto: "x".repeat(2201) })).toMatch(/2200/);
    expect(motivoDescripcionRed("youtube", { gancho: "t".repeat(101), texto: "x" })).toMatch(/100/);
    expect(motivoDescripcionRed("youtube", { gancho: GANCHO, texto: "x".repeat(5001) })).toMatch(/5000/);
    expect(motivoDescripcionRed("facebook", { gancho: null, texto: "x".repeat(63207) })).toMatch(/63206/);
  });

  it("descripcionPorRed adapta el texto: recorta sin perder los hashtags y da el título de YouTube", () => {
    expect(descripcionPorRed("instagram", { gancho: GANCHO, descripcion: DESCRIPCION })).toEqual({ texto: DESCRIPCION, titulo: null });
    const largo = `${"palabra ".repeat(400)}\n\n${HASHTAGS}`;
    const tt = descripcionPorRed("tiktok", { gancho: GANCHO, descripcion: largo });
    expect(tt.texto.length).toBeLessThanOrEqual(2200);
    expect(tt.texto.endsWith(HASHTAGS)).toBe(true);
    expect(tt.texto).toContain("…");
    const yt = descripcionPorRed("youtube", { gancho: GANCHO, descripcion: DESCRIPCION });
    expect(yt).toEqual({ texto: DESCRIPCION, titulo: GANCHO });
    expect(descripcionPorRed("youtube", { gancho: "t".repeat(150), descripcion: "x" }).titulo!.length).toBe(100);
    // Sin gancho, el título de YouTube sale de la primera línea del texto.
    expect(descripcionPorRed("youtube", { gancho: null, descripcion: "Primera línea\nresto" }).titulo).toBe("Primera línea");
  });
});

describe("Zernio · publicar en TikTok, YouTube y Facebook", () => {
  const pedido = { cuentaId: "zc", texto: "Hola", videoUrl: presign.cuerpo.publicUrl, trial: null, claveIdempotencia: "clave-1" };

  for (const red of ["tiktok", "youtube", "facebook"] as const) {
    it(`${red}: platform ${red} y sin trialParams`, async () => {
      const f = fetchFalso(() => crearPost);
      const z = crearClienteZernio({ fetch: f.fetch, simular: false, clave: () => "clave-falsa" });
      await z.crearPublicacion({ ...pedido, plataforma: red, titulo: red === "youtube" ? "Título" : undefined });
      const cuerpo = f.llamadas[0].cuerpo as { platforms: { platform: string; platformSpecificData?: Record<string, unknown> }[] };
      expect(cuerpo.platforms[0].platform).toBe(red);
      expect(JSON.stringify(cuerpo)).not.toContain("trialParams");
      if (red === "youtube") expect(cuerpo.platforms[0].platformSpecificData).toEqual({ title: "Título" });
      else expect(cuerpo.platforms[0].platformSpecificData).toBeUndefined();
    });
  }

  it("un Trial fuera de Instagram no se manda", async () => {
    const f = fetchFalso(() => crearPost);
    const z = crearClienteZernio({ fetch: f.fetch, simular: false, clave: () => "clave-falsa" });
    await expect(z.crearPublicacion({ ...pedido, plataforma: "tiktok", trial: "MANUAL" })).rejects.toMatchObject({ codigo: "trial_solo_instagram" });
    expect(f.llamadas).toHaveLength(0);
  });

  it("en simulación, cada red tiene su respuesta grabada (publicada)", async () => {
    const z = crearClienteZernio({ simular: true });
    for (const red of ["tiktok", "youtube", "facebook"] as const) {
      const r = await z.crearPublicacion({ ...pedido, plataforma: red });
      expect(r.estado).toBe("publicada");
      expect(r.url).toMatch(red === "tiktok" ? /tiktok\.com/ : red === "youtube" ? /youtube\.com/ : /facebook\.com/);
    }
  });
});

describe("publicar() en una cuenta de TikTok, YouTube o Facebook", () => {
  it("por defecto no es Trial; un Trial explícito da 400 trial_solo_instagram", () => {
    const { version } = crearVersion(db, datos, ids);
    const tt = cuentaDe("tiktok");
    expect(prepararPublicacion(db, ids.marca_id, { version_id: version, cuenta_social_id: tt }).pedido.tipo).toBe("normal");
    try {
      prepararPublicacion(db, ids.marca_id, { version_id: version, cuenta_social_id: tt, tipo: "trial" });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ErrorApiLocal);
      expect(e).toMatchObject({ codigo: "trial_solo_instagram", estado: 400 });
    }
  });

  for (const red of ["tiktok", "youtube", "facebook"] as const) {
    it(`${red}: envía a Zernio con su plataforma, sin trialParams y con el texto adaptado`, async () => {
      guardarClave(db, ids, "zernio", "zk_clave_de_prueba_0000");
      const { version } = crearVersion(db, datos, ids);
      db.prepare("UPDATE version SET gancho = ?, descripcion = ? WHERE id = ?").run(GANCHO, DESCRIPCION, version);
      const p = prepararPublicacion(db, ids.marca_id, { version_id: version, cuenta_social_id: cuentaDe(red) });
      const f = fetchFalso((metodo, url) => (metodo === "PUT" ? subida : url.pathname.endsWith("/presign") ? presign : crearPost));
      const hecha = await publicar(db, ids, p, { fetch: f.fetch, simular: false, seguir: () => {} });
      expect(hecha.estado).toBe("publicada");
      const envio = f.llamadas.find((l) => l.url.pathname.endsWith("/v1/posts"))!.cuerpo as { content: string; platforms: { platform: string; platformSpecificData?: Record<string, unknown> }[] };
      expect(envio.platforms[0].platform).toBe(red);
      expect(JSON.stringify(envio)).not.toContain("trialParams");
      expect(envio.content).toBe(DESCRIPCION);
      if (red === "youtube") expect(envio.platforms[0].platformSpecificData).toEqual({ title: GANCHO });
    });
  }
});
