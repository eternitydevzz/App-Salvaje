// Claude Code: ¿instalado y con sesión? Solo `claude --version` y `claude auth status --json`. No llama al modelo.
import { comprobarSesionIA, type EstadoSesionIA, type OpcionesSesionIA } from '../comun/sesion-ia';
import grabada from './grabadas/estado.json';

export function comprobarClaude(o: OpcionesSesionIA = {}): Promise<EstadoSesionIA> {
  return comprobarSesionIA(
    {
      servicio: 'claude',
      nombre: 'Claude',
      programa: 'claude',
      argsEstado: ['auth', 'status', '--json'],
      como_conectar: 'claude auth login --claudeai',
      leerVersion: (s) => s.match(/(\d+\.\d+\.\d+)/)?.[1] ?? null,
      // Solo se fía de un JSON con loggedIn === true (como Carrusel Creator Pro).
      leerConectado: (r) => {
        try {
          return (JSON.parse(r.salida) as { loggedIn?: unknown }).loggedIn === true;
        } catch {
          return false;
        }
      },
      grabada,
    },
    o,
  );
}
