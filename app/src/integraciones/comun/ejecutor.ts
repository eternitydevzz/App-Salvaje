// Ejecuta un programa local (claude, codex…) sin shell, con tiempo máximo. Inyectable en las pruebas.
// En Windows (Fase 9) habrá que buscar los .cmd de npm como hace Carrusel Creator Pro: aún no está hecho.
import { execFile } from 'node:child_process';

export interface ResultadoEjecucion {
  /** Código de salida; null si no llegó a terminar. */
  codigo: number | null;
  /** stdout + stderr, recortados. */
  salida: string;
  /** Solo stdout, recortado (los ejecutores falsos de las pruebas pueden no darlo: entonces vale `salida`). */
  stdout?: string;
  /** Solo stderr, recortado. */
  stderr?: string;
  fallo?: 'no_instalado' | 'tiempo' | 'otro';
}

/** `maxBuffer`: bytes de salida como máximo (1 MB si no se dice); el DOM de una página web puede pasar de eso. */
export type Ejecutor = (programa: string, args: string[], opciones?: { timeoutMs?: number; maxBuffer?: number }) => Promise<ResultadoEjecucion>;

export const ejecutorReal: Ejecutor = (programa, args, opciones = {}) =>
  new Promise((resolve) => {
    // stdin se cierra al momento: sin eso, `claude -p` espera 3 s a una entrada que nunca llega («no stdin data received in 3s»).
    const hijo = execFile(
      programa,
      args,
      { timeout: opciones.timeoutMs ?? 15_000, maxBuffer: opciones.maxBuffer ?? 1024 * 1024, windowsHide: true, shell: false },
      (err, stdout, stderr) => {
        const out = `${stdout ?? ''}`.trim();
        const errTexto = `${stderr ?? ''}`.trim();
        const salida = `${stdout ?? ''}${stderr ?? ''}`.trim();
        const partes = { salida, stdout: out, stderr: errTexto };
        if (!err) return resolve({ codigo: 0, ...partes });
        const e = err as NodeJS.ErrnoException & { killed?: boolean; signal?: string | null; code?: number | string };
        if (e.code === 'ENOENT') return resolve({ codigo: null, salida: '', stdout: '', stderr: '', fallo: 'no_instalado' });
        if (e.killed || e.signal === 'SIGTERM') return resolve({ codigo: null, ...partes, fallo: 'tiempo' });
        if (typeof e.code === 'number') return resolve({ codigo: e.code, ...partes });
        resolve({ codigo: null, ...partes, fallo: 'otro' });
      },
    );
    hijo.stdin?.end();
  });
