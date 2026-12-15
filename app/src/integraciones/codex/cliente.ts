// Codex CLI: ¿instalado y con sesión? Solo `codex --version` y `codex login status`. No llama al modelo.
import { comprobarSesionIA, type EstadoSesionIA, type OpcionesSesionIA } from '../comun/sesion-ia';
import grabada from './grabadas/estado.json';

/** Versión con la que está probado el motor de Carrusel Creator Pro (mac/instalar.sh de la referencia). */
export const CODEX_PROBADO = '0.158.0';

export function comprobarCodex(o: OpcionesSesionIA = {}): Promise<EstadoSesionIA> {
  return comprobarSesionIA(
    {
      servicio: 'codex',
      nombre: 'Codex',
      programa: 'codex',
      argsEstado: ['login', 'status'],
      como_conectar: 'codex login',
      versionProbada: CODEX_PROBADO,
      leerVersion: (s) => s.match(/(\d+\.\d+\.\d+)/)?.[1] ?? null,
      // Igual que codexConectado de la referencia: «logged in» y no «not logged in».
      leerConectado: (r) => /logged in/i.test(r.salida) && !/not logged in/i.test(r.salida),
      grabada,
    },
    o,
  );
}
