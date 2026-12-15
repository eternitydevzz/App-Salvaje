// Lectura automática de métricas: una al arrancar (recupera lo atrasado de cuando la app estaba cerrada) y una por hora
// mientras la app esté abierta. Antes de leer repasa las publicaciones dudosas (Q2-2: pendientes sin id de Zernio).
// Un fallo queda en Logs → Errores y no se reintenta: se vuelve a intentar a la hora siguiente.
import type Database from "better-sqlite3";
import { leerMetricasAhora } from "./metricas";
import { resolverDudosas } from "./publicaciones";
import { registrarActividad, registrarError } from "./registro";

export const INTERVALO_MS = 3_600_000;

export interface LectorHorario {
  parar(): void;
}

interface Opciones {
  db: () => Database.Database;
  leer?: typeof leerMetricasAhora;
  resolver?: (db: Database.Database, ids: { marca_id: string; persona_id: string }) => Promise<{ halladas: string[]; fallidas: string[] }>;
  intervaloMs?: number;
}

// En `next dev` los módulos se recargan: el estado vive en globalThis para que no nazca un segundo temporizador.
const CLAVE = Symbol.for("mclips.lectorHorario");
type Global = typeof globalThis & { [CLAVE]?: LectorHorario };

export function olvidarLector(): void {
  delete (globalThis as Global)[CLAVE];
}

export function iniciarLectorHorario(opciones: Opciones): LectorHorario {
  const g = globalThis as Global;
  if (g[CLAVE]) return g[CLAVE];
  const leer = opciones.leer ?? leerMetricasAhora;
  const resolver = opciones.resolver ?? ((db: Database.Database, ids: { marca_id: string; persona_id: string }) => resolverDudosas(db, ids));
  let leyendo = false;

  async function leerUnaVez(): Promise<void> {
    if (leyendo) return;
    leyendo = true;
    let ids: { marca_id: string; persona_id: string } | null = null;
    try {
      const db = opciones.db();
      const marca = db.prepare("SELECT id FROM marca WHERE eliminado_en IS NULL ORDER BY id LIMIT 1").get() as { id: string } | undefined;
      const persona = db.prepare("SELECT id FROM persona WHERE eliminado_en IS NULL ORDER BY id LIMIT 1").get() as { id: string } | undefined;
      if (!marca || !persona) return; // aún no hay cuenta
      ids = { marca_id: marca.id, persona_id: persona.id };
      // Q2-2: primero las dudosas (si aparece su id, la lectura de abajo ya la marca publicada). Si falla, se lee igual.
      let dudosas = { halladas: [] as string[], fallidas: [] as string[] };
      try {
        dudosas = await resolver(db, ids);
      } catch (e) {
        registrarError(db, { ...ids, sitio: "publicar.resolver_dudosas", texto: `No pude repasar las publicaciones dudosas: ${(e as Error).message}` });
      }
      const r = await leer(db, ids);
      // Regla 37: la lectura correcta queda en Logs → Actividad, hecha por el sistema (no por la persona).
      registrarActividad(db, {
        ...ids,
        quien: "sistema",
        tipo: "metricas.leer_horaria",
        donde: "lector horario",
        resultado: `ok: ${r.lecturas} lecturas, ${r.actualizadas} publicaciones actualizadas, ${r.sin_datos.length} sin datos${r.retiradas?.length ? `, ${r.retiradas.length} borradas en Instagram` : ""}${r.a_cero?.length ? `, ${r.a_cero.length} a 0 sin guardar` : ""}${dudosas.halladas.length ? `, ${dudosas.halladas.length} dudosas halladas en Zernio` : ""}${dudosas.fallidas.length ? `, ${dudosas.fallidas.length} dudosas pasadas a fallidas` : ""}`,
      });
    } catch (e) {
      try {
        if (ids) registrarError(opciones.db(), { ...ids, sitio: "metricas.lector_horario", texto: `No se pudieron leer las métricas: ${(e as Error).message}` });
      } catch {
        /* sin base no hay dónde anotarlo; se vuelve a intentar a la hora siguiente */
      }
    } finally {
      leyendo = false;
    }
  }

  const temporizador = setInterval(() => void leerUnaVez(), opciones.intervaloMs ?? INTERVALO_MS);
  temporizador.unref?.();
  void leerUnaVez();
  const lector: LectorHorario = {
    parar() {
      clearInterval(temporizador);
      if (g[CLAVE] === lector) delete g[CLAVE];
    },
  };
  g[CLAVE] = lector;
  return lector;
}
