// Diseño 2026-12-14 fase 4: Blender dentro de la app.
// - Objetos 3D para los gráficos: el motor objeto3d (Blender sin ventana) los hace con el color de la marca; caché en
//   datos/3d/<objeto>_<acento>_<bueno>_<malo>.webm (el mismo objeto con los mismos colores no se vuelve a hacer).
// - Conexión MCP (Ajustes → Conexiones → Blender): el servidor del complemento «MCP for Blender» en el puerto 9876, que
//   se comprueba con {"type":"ping"} → {"status":"success","result":{"pong":true}}. No hace falta tener Blender abierto:
//   si no contesta, la app arranca Blender en segundo plano, sin ventana, con motores/objeto3d/servidor_mcp.py.
import fs from "node:fs";
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { carpetaDatos } from "./base";
import { ejecutarMotor, raizProyecto } from "./motores";

const BLENDER_MAC = "/Applications/Blender.app/Contents/MacOS/Blender";
export const PUERTO_MCP_BLENDER = 9876;

export function rutaBlender(): string {
  return process.env.MCLIPS_BLENDER || BLENDER_MAC;
}

export function hayBlender(): boolean {
  return fs.existsSync(rutaBlender());
}

/** ¿Contesta el servidor MCP de Blender? Solo en este equipo (127.0.0.1) y con un tiempo máximo corto. */
export function puertoMcpBlender(): number {
  return Number(process.env.MCLIPS_BLENDER_PUERTO) || PUERTO_MCP_BLENDER;
}

export function pingBlender(puerto = puertoMcpBlender(), tiempoMs = 3000): Promise<boolean> {
  return new Promise((ok) => {
    let recibido = "";
    let hecho = false;
    const fin = (v: boolean) => {
      if (hecho) return;
      hecho = true;
      s.destroy();
      ok(v);
    };
    const s = net.createConnection({ host: "127.0.0.1", port: puerto }, () => s.write(JSON.stringify({ type: "ping", params: {} })));
    s.setTimeout(tiempoMs, () => fin(false));
    s.on("error", () => fin(false));
    s.on("data", (d) => {
      recibido += d.toString();
      try {
        const r = JSON.parse(recibido) as { status?: string; result?: { pong?: boolean } };
        fin(r.status === "success" && r.result?.pong === true);
      } catch {
        // aún no ha llegado entero
      }
    });
    s.on("end", () => fin(false));
  });
}

export interface ColoresMarca {
  accent: string;
  good: string;
  bad: string;
}

/** El objeto 3D animado (WebM con alfa) con los colores de la marca: de la caché o hecho ahora con el motor objeto3d. */
export async function objeto3d(objeto: string, c: ColoresMarca, ids: { trabajo_id: string; marca_id: string }): Promise<string | null> {
  const nombre = `${objeto}_${[c.accent, c.good, c.bad].map((x) => x.replace("#", "").toLowerCase()).join("_")}.webm`;
  if (!/^[a-z]+_[0-9a-f]{6}_[0-9a-f]{6}_[0-9a-f]{6}\.webm$/.test(nombre)) return null;
  const cache = path.join(carpetaDatos(), "3d");
  const archivo = path.join(cache, nombre);
  if (fs.existsSync(archivo)) return archivo;
  const r = await ejecutarMotor({ motor: "objeto3d", trabajo_id: ids.trabajo_id, marca_id: ids.marca_id, entradas: {}, opciones: { objeto, acento: c.accent, bueno: c.good, malo: c.bad }, subcarpeta: `objeto3d_${objeto}` });
  const hecho = r.archivos.find((a) => a.ruta.endsWith(".webm"));
  if (!hecho) return null;
  fs.mkdirSync(cache, { recursive: true });
  fs.copyFileSync(hecho.ruta_absoluta, archivo);
  return archivo;
}

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Deja vivo el servidor MCP de Blender: si ya contesta (Blender abierto con el complemento, o uno sin ventana de antes),
 * no hace nada; si no, arranca Blender en segundo plano, sin ventana, con servidor_mcp.py, y espera a que conteste.
 * Sigue vivo aunque se cierre la app (proceso aparte); el registro va a <datos>/blender-mcp.log.
 */
export async function asegurarServidorMcp(esperaMs = 25_000): Promise<boolean> {
  const puerto = puertoMcpBlender();
  if (await pingBlender(puerto, 1500)) return true;
  if (!hayBlender()) return false;
  const script = path.join(raizProyecto(), "motores", "objeto3d", "servidor_mcp.py");
  let salio = false;
  try {
    fs.mkdirSync(carpetaDatos(), { recursive: true });
    const log = fs.openSync(path.join(carpetaDatos(), "blender-mcp.log"), "a");
    const hijo = spawn(rutaBlender(), ["-b", "--factory-startup", "--python", script, "--", String(puerto)], { detached: true, stdio: ["ignore", log, log] });
    hijo.on("error", () => (salio = true));
    hijo.on("exit", () => (salio = true));
    hijo.unref();
    fs.closeSync(log);
  } catch {
    return false;
  }
  const hasta = Date.now() + esperaMs;
  while (Date.now() < hasta && !salio) {
    if (await pingBlender(puerto, 1000)) return true;
    await esperar(400);
  }
  return pingBlender(puerto, 1000);
}
