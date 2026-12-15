// Capturas de páginas oficiales de un estilo: las imágenes de <carpeta del estilo>/capturas/ viajan al motor reelkit como
// «captura_<nombre>» y acaban en assets/shots/<nombre>.<ext> del proyecto. Solo vale el nombre que el motor admite (a-z y _).
import fs from "node:fs";
import path from "node:path";

const IMAGEN = /^([a-z_]+)\.(jpe?g|png|webp)$/;

export function capturasDeEstilo(carpetaEstilo: string | null): Record<string, string> {
  if (!carpetaEstilo) return {};
  const dir = path.join(carpetaEstilo, "capturas");
  if (!fs.existsSync(dir)) return {};
  const r: Record<string, string> = {};
  for (const f of fs.readdirSync(dir).sort()) {
    const m = IMAGEN.exec(f);
    if (m) r[`captura_${m[1]}`] = path.join(dir, f);
  }
  return r;
}

/** FR-043 (regla 46): los huecos de captura de un spec, es decir, los `img` de sus capas `window`, sin repetir y en orden.
 *  Solo vale el nombre que el motor admite (a-z y _). */
export function huecosDeSpec(spec: unknown): string[] {
  const escenas = (spec as { scenes?: unknown } | null)?.scenes;
  if (!Array.isArray(escenas)) return [];
  const huecos: string[] = [];
  for (const e of escenas) {
    const capas = (e as { layers?: unknown } | null)?.layers;
    if (!Array.isArray(capas)) continue;
    for (const c of capas as { type?: unknown; img?: unknown }[]) {
      if (c?.type === "window" && typeof c.img === "string" && /^[a-z_]+$/.test(c.img) && !huecos.includes(c.img)) huecos.push(c.img);
    }
  }
  return huecos;
}

/** Los huecos del spec.json de la carpeta de un estilo; [] si no hay spec o no se lee. */
export function huecosDeEstilo(carpetaEstilo: string | null): string[] {
  if (!carpetaEstilo) return [];
  try {
    return huecosDeSpec(JSON.parse(fs.readFileSync(path.join(carpetaEstilo, "spec.json"), "utf8")));
  } catch {
    return [];
  }
}
