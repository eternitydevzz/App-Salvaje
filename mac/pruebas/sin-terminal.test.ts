// Instalar y actualizar sin escribir en Terminal (docs/PROPUESTA-instalar-sin-terminal.md, A + B + C; sí del dueño el 2026-12-11).
// A: entregar en .zip y actualizar con un .bundle dejado en mac/ (sin GitHub ni credenciales).
// B: Homebrew se instala en la misma ventana, preguntando antes (la contraseña la pide su instalador oficial).
// C: si Claude Code no tiene sesión, se ofrece abrir `claude auth login`; entra siempre la persona.
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';

const MAC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.join(MAC, '..');
const INSTALAR = path.join(MAC, 'instalar.sh');
const ACTUALIZAR = path.join(MAC, 'actualizar.sh');
const EMPAQUETAR = path.join(MAC, 'empaquetar.sh');
const URL_BREW = 'https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh';

let base: string;
let raiz: string;
let falsos: string;
let registro: string;

function falso(nombre: string, cuerpo: string) {
  const f = path.join(falsos, nombre);
  writeFileSync(f, `#!/bin/sh\n${cuerpo}\n`);
  chmodSync(f, 0o755);
}
function correr(script: string, args: string[], entrada = '', extra: Record<string, string> = {}) {
  return spawnSync('/bin/zsh', [script, ...args], {
    encoding: 'utf8',
    input: entrada,
    env: { PATH: `${falsos}:/usr/bin:/bin`, HOME: base, TMPDIR: base, MCLIPS_RAIZ: raiz, ...extra },
  });
}
const git = (cwd: string, ...a: string[]) => {
  const r = spawnSync('/usr/bin/git', a, { cwd, encoding: 'utf8', env: { PATH: '/usr/bin:/bin', HOME: base, GIT_AUTHOR_NAME: 'p', GIT_AUTHOR_EMAIL: 'p@e', GIT_COMMITTER_NAME: 'p', GIT_COMMITTER_EMAIL: 'p@e' } });
  expect(r.status, r.stderr).toBe(0);
  return r.stdout.trim();
};

beforeEach(() => {
  base = mkdtempSync(path.join(tmpdir(), 'mclips-sin-terminal-'));
  raiz = path.join(base, 'Maestria Clips');
  falsos = path.join(base, 'bin');
  registro = path.join(base, 'registro.txt');
  mkdirSync(path.join(raiz, 'mac'), { recursive: true });
  mkdirSync(falsos);
  writeFileSync(registro, '');
});

// ---------------------------------------------------------------- A
/** Repo de verdad en `raiz` (con el .gitignore del proyecto) y un clon «del equipo» con un commit más, en un .bundle. */
function repoConBundle(nombre = 'maestria-2026-12-20.bundle') {
  copyFileSync(path.join(REPO, '.gitignore'), path.join(raiz, '.gitignore'));
  writeFileSync(path.join(raiz, 'mac', 'leeme.txt'), 'versión 1\n');
  // Lo interno que mac/entrega-excluir.txt quita tiene que existir: si no, empaquetar.sh se para (lista mal escrita).
  for (const d of ['docs', 'specs', '.specify', '.claude', 'mac/publico']) {
    mkdirSync(path.join(raiz, d), { recursive: true });
    writeFileSync(path.join(raiz, d, 'interno.md'), 'interno\n');
  }
  git(raiz, 'init', '-q', '-b', 'main');
  git(raiz, 'add', '-A');
  git(raiz, 'commit', '-qm', 'v1');
  const equipo = path.join(base, 'equipo');
  git(base, 'clone', '-q', raiz, equipo);
  writeFileSync(path.join(equipo, 'mac', 'leeme.txt'), 'versión 2\n');
  git(equipo, 'commit', '-qam', 'v2');
  const bundle = path.join(raiz, 'mac', nombre);
  git(equipo, 'bundle', 'create', bundle, 'main');
  for (const p of ['npm', 'npx', 'curl']) falso(p, `echo "${p} $*" >> "${registro}"\n[ "${p}" = curl ] && printf 000\nexit 0`);
  return { bundle, nueva: git(equipo, 'rev-parse', 'HEAD') };
}

describe('A · actualizar con un .bundle (sin GitHub)', () => {
  it('de verdad: con un .bundle en mac/, actualiza desde él sin credenciales y sin tocar datos/', () => {
    const { nueva } = repoConBundle();
    mkdirSync(path.join(raiz, 'datos'));
    writeFileSync(path.join(raiz, 'datos', 'nota.txt'), 'mío');
    const r = correr(ACTUALIZAR, []);
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toContain('maestria-2026-12-20.bundle');
    expect(git(raiz, 'rev-parse', 'HEAD')).toBe(nueva);
    expect(readFileSync(path.join(raiz, 'mac', 'leeme.txt'), 'utf8')).toBe('versión 2\n');
    expect(readFileSync(path.join(raiz, 'datos', 'nota.txt'), 'utf8')).toBe('mío');
    // El .bundle no cuenta como «cambio local» y no se borra.
    expect(git(raiz, 'status', '--porcelain')).toBe('');
    expect(existsSync(path.join(raiz, 'mac', 'maestria-2026-12-20.bundle'))).toBe(true);
  });

  it('con varios .bundle usa el más nuevo', () => {
    const { bundle } = repoConBundle();
    const viejo = path.join(raiz, 'mac', 'maestria-2026-12-01.bundle');
    copyFileSync(bundle, viejo);
    const hace = new Date(Date.now() - 86_400_000);
    utimesSync(viejo, hace, hace);
    const r = correr(ACTUALIZAR, ['--simular']);
    expect(r.status, r.stdout).toBe(0);
    expect(r.stdout).toMatch(/haría: git -C .* pull --ff-only .*maestria-2026-12-20\.bundle main/);
    expect(r.stdout).not.toMatch(/pull --ff-only .*2026-12-01/);
  });

  it('un .bundle roto no se usa: se para sin cambiar nada', () => {
    repoConBundle();
    const antes = git(raiz, 'rev-parse', 'HEAD');
    writeFileSync(path.join(raiz, 'mac', 'maestria-2026-12-21.bundle'), 'esto no es un bundle');
    const r = correr(ACTUALIZAR, []);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/no es una actualización válida/);
    expect(git(raiz, 'rev-parse', 'HEAD')).toBe(antes);
  });

  it('sin .bundle y sin repositorio remoto, explica que hay que dejar el archivo en mac/', () => {
    repoConBundle();
    spawnSync('/bin/rm', [path.join(raiz, 'mac', 'maestria-2026-12-20.bundle')]);
    const r = correr(ACTUALIZAR, []);
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/\.bundle/);
    expect(r.stdout).toMatch(/carpeta mac/);
  });
});

describe('A · mac/empaquetar.sh (lo usa el equipo, no el cliente)', () => {
  it('crea el .zip (copia limpia con su historia, sin datos ni remoto) y el .bundle', () => {
    repoConBundle();
    mkdirSync(path.join(raiz, 'datos'));
    writeFileSync(path.join(raiz, 'datos', 'secreto.txt'), 'no va');
    const salida = path.join(base, 'entrega');
    const r = correr(EMPAQUETAR, [salida]);
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const archivos = readdirSync(salida).sort();
    expect(archivos.some((f) => /^Maestria-Clips-\d{4}-\d{2}-\d{2}\.zip$/.test(f))).toBe(true);
    expect(archivos.some((f) => /^maestria-\d{4}-\d{2}-\d{2}\.bundle$/.test(f))).toBe(true);
    const zip = path.join(salida, archivos.find((f) => f.endsWith('.zip'))!);
    const fuera = path.join(base, 'cliente');
    mkdirSync(fuera);
    expect(spawnSync('/usr/bin/ditto', ['-x', '-k', zip, fuera]).status).toBe(0);
    const carpeta = path.join(fuera, 'Maestria Clips');
    expect(existsSync(path.join(carpeta, '.git'))).toBe(true);
    expect(existsSync(path.join(carpeta, 'datos'))).toBe(false);
    expect(git(carpeta, 'remote')).toBe('');
    expect(readFileSync(path.join(carpeta, 'mac', 'leeme.txt'), 'utf8')).toBe('versión 1\n');
    const bundle = path.join(salida, archivos.find((f) => f.endsWith('.bundle'))!);
    git(carpeta, 'bundle', 'verify', bundle);
  });

  it('--simular no crea nada', () => {
    repoConBundle();
    const salida = path.join(base, 'entrega');
    const r = correr(EMPAQUETAR, ['--simular', salida]);
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(r.stdout).toMatch(/simulación/i);
    expect(existsSync(salida)).toBe(false);
  });
});

// ---------------------------------------------------------------- B y C
/** Todo presente salvo lo que pruebe cada caso (Homebrew en un prefijo propio, programas, modelos, .venv). */
function todoLoDemas(conBrew = true) {
  const prefijo = path.join(base, 'homebrew');
  mkdirSync(path.join(prefijo, 'bin'), { recursive: true });
  writeFileSync(path.join(prefijo, 'bin', 'python3'), '#!/bin/sh\nexit 0\n');
  chmodSync(path.join(prefijo, 'bin', 'python3'), 0o755);
  if (conBrew) {
    writeFileSync(path.join(prefijo, 'bin', 'brew'), `#!/bin/sh\necho "brew $*" >> "${registro}"\n[ "$1" = "--prefix" ] && echo "${prefijo}"\nexit 0\n`);
    chmodSync(path.join(prefijo, 'bin', 'brew'), 0o755);
  }
  for (const p of ['ffmpeg', 'whisper-cli', 'yt-dlp', 'exiftool', 'npx', 'npm']) falso(p, `echo "${p} $*" >> "${registro}"\nexit 0`);
  falso('node', 'echo v22.20.0');
  mkdirSync(path.join(raiz, 'datos', 'modelos'), { recursive: true });
  for (const m of ['ggml-small.bin', 'face_detection_yunet_2023mar.onnx']) writeFileSync(path.join(raiz, 'datos', 'modelos', m), 'x');
  mkdirSync(path.join(raiz, '.venv', 'bin'), { recursive: true });
  writeFileSync(path.join(raiz, '.venv', 'bin', 'python3'), '#!/bin/sh\nexit 0\n');
  chmodSync(path.join(raiz, '.venv', 'bin', 'python3'), 0o755);
  return { MCLIPS_PREFIJOS_BREW: prefijo };
}
/** claude instalado; `auth login` deja la sesión abierta (como si la persona entrara en el navegador). */
function claudeSinSesion() {
  const sesion = path.join(base, 'sesion');
  falso('claude', `echo "claude $*" >> "${registro}"\ncase "$*" in\n  --version) echo "2.1.400 (Claude Code)" ;;\n  "auth status --json") if [ -f "${sesion}" ]; then echo '{"loggedIn":true}'; else echo '{"loggedIn":false}'; fi ;;\n  "auth login") touch "${sesion}" ;;\nesac\nexit 0`);
}

describe('B · Homebrew en la misma ventana', () => {
  /** El instalador oficial (falso): curl lo da y /bin/bash lo ejecuta; deja brew en el prefijo. */
  function instaladorBrewFalso(prefijo: string) {
    falso('curl', `echo "curl $*" >> "${registro}"\nprintf '%s\\n' 'mkdir -p "${prefijo}/bin"; printf "#!/bin/sh\\\\necho brew \\\\$* >> ${registro}\\\\n[ \\\\"\\\\$1\\\\" = --prefix ] && echo ${prefijo}\\\\nexit 0\\\\n" > "${prefijo}/bin/brew"; chmod 755 "${prefijo}/bin/brew"; echo homebrew-instalado >> "${registro}"'`);
  }

  it('de verdad, con Intro: ejecuta el instalador oficial aquí mismo y sigue con lo demás', () => {
    const extra = todoLoDemas(false);
    instaladorBrewFalso(extra.MCLIPS_PREFIJOS_BREW);
    claudeSinSesion();
    const r = correr(INSTALAR, [], '\n', extra);
    const llamado = readFileSync(registro, 'utf8');
    expect(r.stdout).toMatch(/¿Instalo Homebrew[^\n]*contraseña[^\n]*\(S\/n\)/);
    expect(llamado).toContain(`curl -fsSL ${URL_BREW}`);
    expect(llamado).toContain('homebrew-instalado');
    expect(r.status, r.stdout).not.toBe(3);
    expect(r.stdout).toContain('✓ Homebrew');
    expect(llamado).not.toMatch(/^pbcopy/m);
  });

  it('con «n»: no lo instala y deja la línea en el portapapeles, como antes (sale con 3)', () => {
    const extra = todoLoDemas(false);
    instaladorBrewFalso(extra.MCLIPS_PREFIJOS_BREW);
    falso('pbcopy', `echo "pbcopy <$(cat)>" >> "${registro}"`);
    const r = correr(INSTALAR, [], 'n\n', extra);
    expect(r.status).toBe(3);
    expect(readFileSync(registro, 'utf8')).not.toContain('homebrew-instalado');
    expect(readFileSync(registro, 'utf8')).toMatch(/^pbcopy/m);
  });

  it('--simular: diría que pregunta, sin ejecutar nada', () => {
    const extra = todoLoDemas(false);
    instaladorBrewFalso(extra.MCLIPS_PREFIJOS_BREW);
    const r = correr(INSTALAR, ['--simular'], '', extra);
    expect(r.stdout).toMatch(/preguntaría: ¿instalo Homebrew/);
    expect(readFileSync(registro, 'utf8')).not.toMatch(/^curl|homebrew-instalado/m);
  });
});

describe('C · abrir el inicio de sesión de Claude', () => {
  it('de verdad, con Intro: abre claude auth login y, al volver con la sesión, lo da por bueno', () => {
    const extra = todoLoDemas();
    claudeSinSesion();
    const r = correr(INSTALAR, [], '\n', extra);
    expect(r.stdout).toMatch(/¿Abro el inicio de sesión de Claude\?[^\n]*\(S\/n\)/);
    expect(r.stdout).toMatch(/entras tú con tu cuenta/);
    expect(readFileSync(registro, 'utf8')).toMatch(/^claude auth login$/m);
    expect(r.stdout).toMatch(/Claude Code 2\.1\.400 \(con tu sesión\)/);
  });

  it('con «n», --sin-preguntas o sin nadie que responda: no lo abre y recuerda la orden', () => {
    for (const [args, entrada] of [[[], 'n\n'], [['--sin-preguntas'], '\n'], [[], '']] as const) {
      writeFileSync(registro, '');
      const extra = todoLoDemas();
      claudeSinSesion();
      const r = correr(INSTALAR, [...args], entrada, extra);
      expect(readFileSync(registro, 'utf8')).not.toMatch(/auth login/);
      expect(r.stdout).toContain('claude auth login');
    }
  });

  it('--simular: diría que lo ofrece, sin abrirlo; y con sesión ya abierta no pregunta', () => {
    const extra = todoLoDemas();
    claudeSinSesion();
    const s = correr(INSTALAR, ['--simular'], '', extra);
    expect(s.stdout).toMatch(/preguntaría: ¿abro el inicio de sesión de Claude/);
    expect(readFileSync(registro, 'utf8')).not.toMatch(/auth login/);
    writeFileSync(path.join(base, 'sesion'), '');
    const c = correr(INSTALAR, [], '', extra);
    expect(c.stdout).not.toMatch(/inicio de sesión de Claude/);
  });
});
