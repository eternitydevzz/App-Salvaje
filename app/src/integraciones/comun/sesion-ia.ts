// Estado de una herramienta de IA que usa la sesión del propio usuario (Claude, Codex). No gasta: solo
// pregunta la versión y si hay sesión. Interfaz pensada para POST /api/conexiones/:servicio/probar:
//   const e = await comprobarClaude();  →  e.conectado ? anotarPrueba(…, 'probada') : anotarPrueba(…, 'error') + e.mensaje
import { ejecutorReal, type Ejecutor, type ResultadoEjecucion } from './ejecutor';
import { simulandoPorEntorno } from './http';

export interface EstadoSesionIA {
  servicio: 'claude' | 'codex';
  instalado: boolean;
  conectado: boolean;
  version: string | null;
  /** Frase en español para la persona. */
  mensaje: string;
  /** Qué hacer para conectar (orden para la terminal; la app puede ofrecer un botón). */
  como_conectar: string;
  avisos: string[];
  simulado: boolean;
}

export interface OpcionesSesionIA {
  ejecutor?: Ejecutor;
  simular?: boolean;
  /** Programa a ejecutar (por si no está en el PATH del servidor). */
  programa?: string;
}

export interface DefinicionSesionIA {
  servicio: 'claude' | 'codex';
  nombre: string;
  programa: string;
  argsEstado: string[];
  como_conectar: string;
  versionProbada?: string;
  leerVersion: (salida: string) => string | null;
  leerConectado: (r: ResultadoEjecucion) => boolean;
  grabada: { version: ResultadoEjecucion; conectado: ResultadoEjecucion };
}

export async function comprobarSesionIA(d: DefinicionSesionIA, o: OpcionesSesionIA = {}): Promise<EstadoSesionIA> {
  const simular = o.simular ?? simulandoPorEntorno();
  const ejecutor: Ejecutor = simular
    ? async (_p, args) => (args.includes('--version') ? d.grabada.version : d.grabada.conectado)
    : (o.ejecutor ?? ejecutorReal);
  const programa = o.programa ?? d.programa;
  const base = { servicio: d.servicio, como_conectar: d.como_conectar, simulado: simular };

  const v = await ejecutor(programa, ['--version'], { timeoutMs: 10_000 });
  if (v.fallo === 'no_instalado') {
    return { ...base, instalado: false, conectado: false, version: null, avisos: [], mensaje: `${d.nombre} no está instalado en este equipo. Ejecuta el instalador (mac/instalar.sh).` };
  }
  const version = v.codigo === 0 ? d.leerVersion(v.salida) : null;
  const avisos: string[] = [];
  if (d.versionProbada && version && version !== d.versionProbada) {
    avisos.push(`${d.nombre} ${version}: la app está probada con ${d.versionProbada}. Si algo falla, instala esa versión.`);
  }

  const e = await ejecutor(programa, d.argsEstado, { timeoutMs: 15_000 });
  if (e.fallo === 'tiempo') {
    return { ...base, instalado: true, conectado: false, version, avisos, mensaje: `${d.nombre} no respondió a tiempo al comprobar la sesión. Prueba otra vez.` };
  }
  const conectado = !e.fallo && d.leerConectado(e);
  return {
    ...base,
    instalado: true,
    conectado,
    version,
    avisos,
    mensaje: conectado ? `${d.nombre} está conectado con tu cuenta.` : `${d.nombre} no tiene sesión iniciada. Conéctalo con: ${d.como_conectar}`,
  };
}
