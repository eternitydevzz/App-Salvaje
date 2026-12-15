// Semilla de simulación (MCLIPS_SIMULAR=1 y MCLIPS_SEMILLA=1): al crear la cuenta, una cuenta social y una versión mínimas con ids fijos,
// para probar vista previa + token + publicar (Zernio simulado) sin preparar nada. Nunca se ejecuta sin MCLIPS_SIMULAR=1.
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { carpetaDatos } from "./base";
import { ahoraIso } from "./fechas";

export const IDS_SIMULACION = {
  cuenta_social_id: "CUENTA_SIMULADA",
  bruto_id: "BRUTO_SIMULADO",
  clip_id: "CLIP_SIMULADO",
  version_id: "VERSION_SIMULADA",
} as const;

export function sembrarSimulacion(db: Database.Database, ids: { marca_id: string; persona_id: string }): void {
  const ahora = ahoraIso();
  const ruta = "simulacion/version-simulada.mp4";
  const abs = path.join(carpetaDatos(), ruta);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  if (!fs.existsSync(abs)) fs.writeFileSync(abs, "vídeo simulado: no es un mp4 real");
  const { marca_id: m, persona_id: p } = ids;
  const I = IDS_SIMULACION;
  db.transaction(() => {
    db.prepare(
      "INSERT OR IGNORE INTO cuenta_social (id, marca_id, persona_id, red, usuario, zernio_cuenta_id, creado_en, actualizado_en) VALUES (?,?,?,'instagram','cuenta_simulada','zr_simulada',?,?)",
    ).run(I.cuenta_social_id, m, p, ahora, ahora);
    db.prepare("INSERT OR IGNORE INTO bruto (id, marca_id, persona_id, origen, ruta, creado_en, actualizado_en) VALUES (?,?,?,'archivo',?,?,?)").run(I.bruto_id, m, p, ruta, ahora, ahora);
    db.prepare("INSERT OR IGNORE INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES (?,?,?,?,0,30,?,?,?)").run(I.clip_id, m, p, I.bruto_id, ruta, ahora, ahora);
    db.prepare(
      "INSERT OR IGNORE INTO version (id, marca_id, persona_id, clip_id, formato, ruta, limpio, creado_en, actualizado_en) VALUES (?,?,?,?,'vertical_completo',?,1,?,?)",
    ).run(I.version_id, m, p, I.clip_id, ruta, ahora, ahora);
  })();
}
