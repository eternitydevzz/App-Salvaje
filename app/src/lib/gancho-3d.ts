// Objeto 3D de Blender en el gancho (docs/superpowers/specs/2026-12-14-gancho-3d-design.md). Antes del render de reelkit
// (trabajos.ts, junto a gráficos y B-roll): si el spec pide `hook.objeto`, se hace con Blender (motor objeto3d, con su
// caché), se copia junto al spec como 3d/obj3d_99.webm y va al motor en la entrada `obj3d_99` (ejecutar.py lo deja en
// assets/3d). El spec guarda `hook.archivo` y `hook.origen` para que las ediciones hijas lo reutilicen sin Blender.
// Si Blender no está o falla, el gancho sale sin objeto y hay aviso: el trabajo nunca falla por esto.
import fs from "node:fs";
import path from "node:path";
import { carpetaDatos } from "./base";
import { hayBlender, objeto3d } from "./blender";
import { simulando } from "./conexiones";
import { ARCHIVO_GANCHO_3D, OBJETOS_3D } from "./graficos-reglas";

export { ARCHIVO_GANCHO_3D };
const ENTRADA = "obj3d_99";
const HEX = /^#[0-9a-fA-F]{6}$/;
type Obj = Record<string, unknown>;
const objeto = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

export async function prepararObjetoGancho(rutaSpec: string, ids: { trabajo_id: string; marca_id: string }): Promise<{ aviso: string | null; entradas: Record<string, string> }> {
  try {
    return await preparar(rutaSpec, ids);
  } catch {
    return { aviso: "El gancho sale sin el objeto 3D: no se pudo preparar.", entradas: {} };
  }
}

async function preparar(rutaSpec: string, ids: { trabajo_id: string; marca_id: string }): Promise<{ aviso: string | null; entradas: Record<string, string> }> {
  const nada = { aviso: null, entradas: {} };
  let spec: Obj;
  try {
    spec = JSON.parse(fs.readFileSync(rutaSpec, "utf8")) as Obj;
  } catch {
    return nada;
  }
  const h = objeto(spec.hook) ? spec.hook : null;
  if (!h || !(OBJETOS_3D as readonly unknown[]).includes(h.objeto)) return nada;
  const guardar = () => fs.writeFileSync(rutaSpec, JSON.stringify(spec, null, 2));

  // Ya hecho (edición hija): el mismo vídeo, si sigue en la carpeta de datos.
  const raiz = path.resolve(carpetaDatos()) + path.sep;
  if (h.archivo === ARCHIVO_GANCHO_3D && typeof h.origen === "string") {
    const origen = path.resolve(h.origen);
    if (origen.startsWith(raiz) && fs.existsSync(origen)) return { aviso: null, entradas: { [ENTRADA]: origen } };
  }
  delete h.archivo;
  delete h.origen;

  const sinObjeto = (motivo: string) => {
    guardar();
    return { aviso: `El gancho sale sin el objeto 3D: ${motivo}`, entradas: {} };
  };
  if (simulando()) return sinObjeto("en simulación no se usa Blender.");
  if (!hayBlender()) return sinObjeto("no está instalado Blender (blender.org).");
  const b = objeto(spec.brand) ? spec.brand : {};
  const color = (k: string, d: string) => (typeof b[k] === "string" && HEX.test(b[k] as string) ? (b[k] as string) : d);
  try {
    const hecho = await objeto3d(String(h.objeto), { accent: color("accent", "#1F7AF5"), good: color("good", "#16A34A"), bad: color("bad", "#E5322D") }, ids);
    if (!hecho) return sinObjeto("Blender no pudo hacerlo.");
    const destino = path.join(path.dirname(rutaSpec), "3d", "obj3d_99.webm");
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.copyFileSync(hecho, destino);
    h.archivo = ARCHIVO_GANCHO_3D;
    h.origen = destino;
    guardar();
    return { aviso: null, entradas: { [ENTRADA]: destino } };
  } catch {
    return sinObjeto("Blender no pudo hacerlo.");
  }
}
