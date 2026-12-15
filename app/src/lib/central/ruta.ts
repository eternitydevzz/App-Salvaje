// Rutas de /api/central: necesitan sesión central pero NO un cliente activo (elegirlo es justo lo que hacen algunas).
// Por eso no usan conSesion (que responde 409 sin_cliente). Mismas defensas: petición local (A8) y sesión válida.
import type Database from "better-sqlite3";
import { obtenerBase } from "../base";
import { exigirPeticionLocal, fallo, ErrorApiLocal } from "../api";
import { tokenDe, leerSesion } from "../sesion";
import { registrarError } from "../registro";
import { hayCentral } from "./config";
import { tokenCentralDe } from "./sesion-central";
import { clienteActivoDe } from "./clientes";

export interface SesionRuta {
  db: Database.Database;
  tokenLocal: string;
  persona_id: string;
  /** El access token del central (refrescado si hacía falta). */
  access: string;
  cliente_activo: string | null;
}

export function conSesionCentral(manejador: (req: Request, s: SesionRuta) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    const noLocal = exigirPeticionLocal(req);
    if (noLocal) return noLocal;
    const db = obtenerBase();
    const tokenLocal = tokenDe(req);
    const persona_id = tokenLocal ? leerSesion(tokenLocal) : null;
    // Sin sesión, 401 como todas las rutas (también en modo local); con sesión local de la v1, la ruta no aplica.
    if (!persona_id) return fallo("sin_sesion", "Entra con tu email y contraseña para continuar.", 401);
    if (!hayCentral()) return fallo("sin_central", "Esta app no está conectada a un servidor central.", 404, {}, { mensaje_en: "This app is not connected to a central server." });
    const access = tokenLocal && persona_id ? await tokenCentralDe(tokenLocal) : null;
    if (!tokenLocal || !persona_id || !access) {
      // Con la sesión local abierta pero sin token del central (sin red), lo dice así; si no, hay que entrar.
      if (tokenLocal && leerSesion(tokenLocal)) {
        return fallo("sin_conexion", "No puedo hablar con el servidor central. Comprueba la conexión y vuelve a intentarlo.", 503, {}, { mensaje_en: "I can't reach the central server. Check the connection and try again." });
      }
      return fallo("sin_sesion", "Entra con tu email y contraseña para continuar.", 401);
    }
    const cliente_activo = clienteActivoDe(db, tokenLocal)?.cliente_activo ?? null;
    try {
      return await manejador(req, { db, tokenLocal, persona_id, access, cliente_activo });
    } catch (e) {
      if (e instanceof ErrorApiLocal) return fallo(e.codigo, e.message, e.estado, {}, { mensaje_en: e.mensaje_en, campo: e.campo });
      const donde = `${req.method} ${new URL(req.url).pathname}`;
      if (cliente_activo) registrarError(db, { marca_id: cliente_activo, persona_id, sitio: donde, texto: (e as Error)?.message || String(e) });
      else console.error(`[mclips] ${donde}:`, e);
      return fallo("error_interno", "Algo salió mal. Lo hemos anotado en Logs → Errores.", 500);
    }
  };
}
