// Seguridad de los scripts de mac/ (A8, noche 11→12 dic). Todo en carpetas temporales con programas falsos:
// nunca se toca la instalación real del dueño ni su llavero.
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';

const MAC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.join(MAC, '..');
const EMPAQUETAR = path.join(MAC, 'empaquetar.sh');

let base: string;
let raiz: string;
let falsos: string;

const ENTORNO_GIT = { PATH: '/usr/bin:/bin', GIT_AUTHOR_NAME: 'p', GIT_AUTHOR_EMAIL: 'p@e', GIT_COMMITTER_NAME: 'p', GIT_COMMITTER_EMAIL: 'p@e' };
const git = (cwd: string, args: string[], entrada?: string) => {
  const r = spawnSync('/usr/bin/git', args, { cwd, encoding: 'utf8', input: entrada, env: { ...ENTORNO_GIT, HOME: base } });
  expect(r.status, r.stderr).toBe(0);
  return r.stdout.trim();
};
/** ¿Existe el objeto en el repositorio? (sin fallar si no está) */
const tieneObjeto = (repo: string, sha: string) =>
  spawnSync('/usr/bin/git', ['cat-file', '-e', sha], { cwd: repo, env: { ...ENTORNO_GIT, HOME: base } }).status === 0;
function correr(script: string, args: string[], extra: Record<string, string> = {}) {
  return spawnSync('/bin/zsh', [script, ...args], { encoding: 'utf8', env: { PATH: `${falsos}:/usr/bin:/bin`, HOME: base, TMPDIR: base, MCLIPS_RAIZ: raiz, ...extra } });
}

beforeEach(() => {
  // Con espacio y apóstrofo, como «Maestria Content» y carpetas reales de clientes.
  base = mkdtempSync(path.join(tmpdir(), "mclips-a8 'seg' "));
  raiz = path.join(base, 'Maestria Clips');
  falsos = path.join(base, 'bin');
  mkdirSync(path.join(raiz, 'mac'), { recursive: true });
  mkdirSync(falsos);
  chmodSync(falsos, 0o755);
});

/** Repo con un commit en main, un secreto en otra rama y un objeto suelto (un `git add` de una clave que luego se deshizo). */
function repoConRestos() {
  copyFileSync(path.join(REPO, '.gitignore'), path.join(raiz, '.gitignore'));
  writeFileSync(path.join(raiz, 'mac', 'leeme.txt'), 'versión 1\n');
  // Lo interno que mac/entrega-excluir.txt quita tiene que existir: si no, empaquetar.sh se para (lista mal escrita).
  for (const d of ['docs', 'specs', '.specify', '.claude', 'mac/publico']) {
    mkdirSync(path.join(raiz, d), { recursive: true });
    writeFileSync(path.join(raiz, d, 'interno.md'), 'interno\n');
  }
  git(raiz, ['init', '-q', '-b', 'main']);
  git(raiz, ['add', '-A']);
  git(raiz, ['commit', '-qm', 'v1']);
  // Armada al vuelo para que cli/pruebas/sin-claves no la tome por una clave escrita en el repositorio.
  const suelto = git(raiz, ['hash-object', '-w', '--stdin'], 'ZERNIO' + '_API_KEY=clave-que-se-anadio-por-error\n');
  git(raiz, ['checkout', '-qb', 'pruebas-internas']);
  writeFileSync(path.join(raiz, 'notas-internas.txt'), 'esto no es para el cliente\n');
  git(raiz, ['add', 'notas-internas.txt']);
  git(raiz, ['commit', '-qm', 'interno']);
  const otraRama = git(raiz, ['rev-parse', 'HEAD']);
  git(raiz, ['checkout', '-q', 'main']);
  return { suelto, otraRama };
}

describe('mac/empaquetar.sh · el .zip solo lleva la rama que se entrega', () => {
  it('no lleva objetos sueltos (claves añadidas y deshechas) ni commits de otras ramas', () => {
    const { suelto, otraRama } = repoConRestos();
    const salida = path.join(base, 'entrega');
    const r = correr(EMPAQUETAR, [salida]);
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const zip = path.join(salida, readdirSync(salida).find((f) => f.endsWith('.zip'))!);
    const fuera = path.join(base, 'cliente');
    mkdirSync(fuera);
    expect(spawnSync('/usr/bin/ditto', ['-x', '-k', zip, fuera]).status).toBe(0);
    const copia = path.join(fuera, 'Maestria Clips');
    // Va la entrega (rama «entrega», ver entrega-sin-docs.test.ts): el mismo árbol de main, sin nada interno que quitar aquí.
    // El cliente recibe la rama entrega (el árbol de main sin lo interno), como main.
    expect(git(copia, ['rev-parse', 'main^{tree}'])).toBe(git(raiz, ['rev-parse', 'entrega^{tree}']));
    expect(git(copia, ['ls-tree', '--name-only', 'main']).split('\n')).not.toContain('specs');
    expect(tieneObjeto(copia, suelto), 'el objeto suelto viajó en el .zip').toBe(false);
    expect(tieneObjeto(copia, otraRama), 'un commit de otra rama viajó en el .zip').toBe(false);
    expect(git(copia, ['branch', '-a', '--format=%(refname)'])).toBe('refs/heads/main');
  });
});

const ACTUALIZAR = path.join(MAC, 'actualizar.sh');
const MOVER = path.join(MAC, 'mover-datos.sh');

function falso(nombre: string, cuerpo: string) {
  const f = path.join(falsos, nombre);
  writeFileSync(f, `#!/bin/sh\n${cuerpo}\n`);
  chmodSync(f, 0o755);
}

describe('mac/actualizar.sh · si falla npm install, se para', () => {
  it('no recompila ni dice «Actualizado» con las dependencias a medias', () => {
    copyFileSync(path.join(REPO, '.gitignore'), path.join(raiz, '.gitignore'));
    mkdirSync(path.join(raiz, 'app'));
    writeFileSync(path.join(raiz, 'app', 'package.json'), '{}');
    git(raiz, ['init', '-q', '-b', 'main']);
    git(raiz, ['add', '-A']);
    git(raiz, ['commit', '-qm', 'v1']);
    const equipo = path.join(base, 'equipo');
    git(base, ['clone', '-q', raiz, equipo]);
    writeFileSync(path.join(equipo, 'app', 'package.json'), '{"v":2}');
    git(equipo, ['commit', '-qam', 'v2']);
    git(equipo, ['bundle', 'create', path.join(raiz, 'mac', 'maestria-2026-12-20.bundle'), 'main']);
    const registro = path.join(base, 'registro.txt');
    writeFileSync(registro, '');
    falso('curl', 'printf 000');
    falso('npm', `echo "npm $*" >> "${registro}"\necho "npm ERR! network" >&2\nexit 1`);
    falso('npx', `echo "npx $*" >> "${registro}"\nexit 0`);
    const r = correr(ACTUALIZAR, []);
    expect(r.status, r.stdout).toBe(1);
    expect(r.stdout).not.toMatch(/^Actualizado/m);
    expect(r.stdout).toMatch(/dependencias/);
    expect(readFileSync(registro, 'utf8')).not.toMatch(/next build/);
  });
});

// P3-5: si fallan las dependencias o la compilación DESPUÉS de traer el código nuevo, la copia no puede quedarse con
// código nuevo y dependencias/compilación viejas (no abriría): vuelve entera a la versión de antes.
describe('mac/actualizar.sh · si falla, vuelve a la versión de antes', () => {
  /** Instalación «vieja» con dependencias y compilación de la v1, datos del cliente y un .bundle con la v2. */
  function instalacionVieja() {
    copyFileSync(path.join(REPO, '.gitignore'), path.join(raiz, '.gitignore'));
    for (const d of ['app', 'cli']) {
      mkdirSync(path.join(raiz, d));
      writeFileSync(path.join(raiz, d, 'package.json'), '{"v":1}');
    }
    writeFileSync(path.join(raiz, 'app', 'pagina.txt'), 'código v1\n');
    git(raiz, ['init', '-q', '-b', 'main']);
    git(raiz, ['add', '-A']);
    git(raiz, ['commit', '-qm', 'v1']);
    const v1 = git(raiz, ['rev-parse', 'HEAD']);
    const equipo = path.join(base, 'equipo');
    git(base, ['clone', '-q', raiz, equipo]);
    writeFileSync(path.join(equipo, 'app', 'package.json'), '{"v":2}');
    writeFileSync(path.join(equipo, 'app', 'pagina.txt'), 'código v2\n');
    git(equipo, ['commit', '-qam', 'v2']);
    git(equipo, ['bundle', 'create', path.join(raiz, 'mac', 'maestria-2026-12-20.bundle'), 'main']);
    // Lo instalado (no está en git): dependencias y compilación de la v1, y los datos del cliente.
    for (const d of ['app', 'cli']) {
      mkdirSync(path.join(raiz, d, 'node_modules'));
      writeFileSync(path.join(raiz, d, 'node_modules', 'marca.txt'), 'dependencias v1');
    }
    mkdirSync(path.join(raiz, 'app', '.next'));
    writeFileSync(path.join(raiz, 'app', '.next', 'BUILD_ID'), 'compilación v1');
    mkdirSync(path.join(raiz, 'datos'));
    writeFileSync(path.join(raiz, 'datos', 'nota.txt'), 'mío');
    const registro = path.join(base, 'registro.txt');
    writeFileSync(registro, '');
    falso('curl', 'printf 000');
    return { v1, registro };
  }
  /** npm que, como el de verdad, empieza a tocar node_modules y luego falla (sin internet). */
  const NPM_QUE_FALLA = `echo "npm $*" >> "$REG"\necho "dependencias a medias" > node_modules/marca.txt\necho "npm ERR! network" >&2\nexit 1`;
  /** next build que, como el de verdad, borra .next al empezar y luego falla. */
  const NPX_QUE_FALLA = `echo "npx $*" >> "$REG"\nrm -rf .next\necho "Failed to compile" >&2\nexit 1`;

  function comprobarQueVolvio(v1: string, r: ReturnType<typeof correr>) {
    expect(r.status, r.stdout).toBe(1);
    expect(r.stdout).not.toMatch(/^Actualizado/m);
    expect(git(raiz, ['rev-parse', 'HEAD'])).toBe(v1);
    expect(readFileSync(path.join(raiz, 'app', 'pagina.txt'), 'utf8')).toBe('código v1\n');
    expect(readFileSync(path.join(raiz, 'app', 'node_modules', 'marca.txt'), 'utf8')).toBe('dependencias v1');
    expect(readFileSync(path.join(raiz, 'cli', 'node_modules', 'marca.txt'), 'utf8')).toBe('dependencias v1');
    expect(readFileSync(path.join(raiz, 'app', '.next', 'BUILD_ID'), 'utf8')).toBe('compilación v1');
    expect(readFileSync(path.join(raiz, 'datos', 'nota.txt'), 'utf8')).toBe('mío');
    expect(git(raiz, ['status', '--porcelain'])).toBe('');
    // El mensaje dice qué pasó, que la app sigue como antes y qué hacer.
    expect(r.stdout).toMatch(/versión de antes/);
    expect(r.stdout).toMatch(/vuelve a actualizar/i);
    // Ha vuelto atrás sin fallos: el respaldo ya no hace falta y se borra (32 §6).
    expect(respaldosQueQuedan()).toEqual([]);
  }
  /** Carpetas de respaldo que quedan junto a la app (.git/) o en la carpeta temporal (TMPDIR = base en las pruebas). */
  const respaldosQueQuedan = () => [
    ...readdirSync(path.join(raiz, '.git')).filter((f) => f.startsWith('mclips-respaldo')),
    ...readdirSync(base).filter((f) => f.startsWith('mclips-respaldo')),
  ];

  it('falla npm install: vuelve al código, las dependencias y la compilación de antes', () => {
    const { v1, registro } = instalacionVieja();
    falso('npm', `REG="${registro}"\n${NPM_QUE_FALLA}`);
    falso('npx', `echo "npx $*" >> "${registro}"\nexit 0`);
    const r = correr(ACTUALIZAR, []);
    comprobarQueVolvio(v1, r);
    expect(r.stdout).toMatch(/dependencias/);
    expect(readFileSync(registro, 'utf8')).not.toMatch(/next build/);
  });

  it('falla next build: vuelve también (la compilación vieja sigue sirviendo y es más nueva que el código)', () => {
    const { v1, registro } = instalacionVieja();
    falso('npm', `echo "npm $*" >> "${registro}"\necho "dependencias v2" > node_modules/marca.txt\nexit 0`);
    falso('npx', `REG="${registro}"\n${NPX_QUE_FALLA}`);
    const r = correr(ACTUALIZAR, []);
    comprobarQueVolvio(v1, r);
    expect(r.stdout).toMatch(/preparar la app nueva|compilar/i);
    // lanzar.sh recompila si el código es más nuevo que .next/BUILD_ID: tras volver no debe hacerlo.
    const buildId = path.join(raiz, 'app', '.next', 'BUILD_ID');
    const masNuevo = spawnSync('/usr/bin/find', [path.join(raiz, 'app'), '-path', path.join(raiz, 'app', 'node_modules'), '-prune', '-o', '-type', 'f', '-newer', buildId, '-print'], { encoding: 'utf8' }).stdout.trim();
    expect(masNuevo).toBe('');
  });

  it('si todo va bien, queda la versión nueva y no queda ningún respaldo en la carpeta', () => {
    const { registro } = instalacionVieja();
    falso('npm', `echo "npm $*" >> "${registro}"\necho "dependencias v2" > node_modules/marca.txt\nexit 0`);
    falso('npx', `echo "npx $*" >> "${registro}"\nmkdir -p .next\necho "compilación v2" > .next/BUILD_ID\nexit 0`);
    const r = correr(ACTUALIZAR, []);
    expect(r.status, r.stdout).toBe(0);
    expect(readFileSync(path.join(raiz, 'app', 'pagina.txt'), 'utf8')).toBe('código v2\n');
    expect(readFileSync(path.join(raiz, 'app', '.next', 'BUILD_ID'), 'utf8')).toBe('compilación v2\n');
    expect(git(raiz, ['status', '--porcelain'])).toBe('');
    // 32 §6 (sí del dueño, 14-dic): el respaldo ya no hace falta y se borra; ni junto a la app ni en la carpeta temporal.
    expect(respaldosQueQuedan()).toEqual([]);
  });

  // 32 §6: el borrado solo toca la carpeta que el script creó (.git/mclips-respaldo.XXXXXX). Con otra ruta no se borra nada.
  for (const [caso, ruta] of [
    ['fuera de .git', () => path.join(base, 'importante')],
    ['la propia carpeta de la app', () => raiz],
    ['con el prefijo bueno pero que sale con ..', () => path.join(raiz, '.git', 'mclips-respaldo.abc123', '..', '..')],
  ] as const) {
    it(`si la ruta del respaldo es sospechosa (${caso}), no se borra nada`, () => {
      const { registro } = instalacionVieja();
      mkdirSync(path.join(raiz, '.git', 'mclips-respaldo.abc123'), { recursive: true });
      const sospechosa = ruta();
      // El testigo va en datos/ (fuera de git): en la carpeta de la app, otro archivo contaría como «cambios locales».
      mkdirSync(path.join(sospechosa, 'datos'), { recursive: true });
      const testigo = path.join(sospechosa, 'datos', 'testigo.txt');
      writeFileSync(testigo, 'no me borres');
      // mktemp falso: devuelve la ruta sospechosa en vez de crear la carpeta del respaldo.
      falso('mktemp', `echo "${sospechosa}"`);
      falso('npm', `echo "npm $*" >> "${registro}"\nexit 0`);
      falso('npx', `echo "npx $*" >> "${registro}"\nexit 0`);
      const r = correr(ACTUALIZAR, []);
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(readFileSync(testigo, 'utf8')).toBe('no me borres');
      expect(readFileSync(path.join(raiz, 'datos', 'nota.txt'), 'utf8')).toBe('mío');
    });
  }

  // Revisión A9 (1): npm cambia el lockfile (está en git) y luego falla. `reset --keep` se negaba (salía con 128).
  it('npm cambia el lockfile y falla: vuelve igual, guarda esos cambios en un stash con nombre y la siguiente actualización no se para', () => {
    const { v1, registro } = instalacionVieja();
    // El lockfile está en git (como app/package-lock.json) y cambia con la v2.
    writeFileSync(path.join(raiz, 'app', 'package-lock.json'), '{"lock":1}');
    git(raiz, ['add', 'app/package-lock.json']);
    git(raiz, ['commit', '-qm', 'v1 con lockfile']);
    const v1b = git(raiz, ['rev-parse', 'HEAD']);
    expect(v1b).not.toBe(v1);
    const equipo = path.join(base, 'equipo2');
    git(base, ['clone', '-q', raiz, equipo]);
    writeFileSync(path.join(equipo, 'app', 'pagina.txt'), 'código v2\n');
    writeFileSync(path.join(equipo, 'app', 'package-lock.json'), '{"lock":2}');
    git(equipo, ['commit', '-qam', 'v2']);
    git(equipo, ['bundle', 'create', path.join(raiz, 'mac', 'maestria-2026-12-20.bundle'), 'main']);
    falso('npm', `REG="${registro}"\necho '{"lock":"a medias"}' > package-lock.json\necho "creado por npm" > npm-nuevo.txt\n${NPM_QUE_FALLA}`);
    falso('npx', `echo "npx $*" >> "${registro}"\nexit 0`);
    const r = correr(ACTUALIZAR, []);
    expect(r.status, r.stdout + r.stderr).toBe(1);
    expect(git(raiz, ['rev-parse', 'HEAD'])).toBe(v1b);
    expect(readFileSync(path.join(raiz, 'app', 'pagina.txt'), 'utf8')).toBe('código v1\n');
    expect(readFileSync(path.join(raiz, 'app', 'package-lock.json'), 'utf8')).toBe('{"lock":1}');
    expect(readFileSync(path.join(raiz, 'app', 'node_modules', 'marca.txt'), 'utf8')).toBe('dependencias v1');
    expect(git(raiz, ['status', '--porcelain'])).toBe('');
    expect(r.stdout).toMatch(/abre como siempre/);
    // Los cambios de npm no se borran: quedan en un stash con nombre.
    expect(git(raiz, ['stash', 'list', '--format=%gs'])).toMatch(/maestria-actualizar .*npm/);
    // La siguiente actualización (ya con internet) no se para en «Hay cambios locales».
    falso('npm', `echo "npm $*" >> "${registro}"\nexit 0`);
    const otra = correr(ACTUALIZAR, []);
    expect(otra.stdout).not.toMatch(/cambios locales/);
    expect(otra.status, otra.stdout).toBe(0);
    expect(readFileSync(path.join(raiz, 'app', 'pagina.txt'), 'utf8')).toBe('código v2\n');
  });

  // Revisión A9 (2): si no se puede devolver lo instalado, no se dice «abre como siempre»: se da la ruta del respaldo.
  it('si falla un mv de vuelta, avisa de escribirnos y da la ruta del respaldo (que sigue ahí)', () => {
    const { registro } = instalacionVieja();
    falso('npm', `REG="${registro}"\n${NPM_QUE_FALLA}`);
    falso('npx', `echo "npx $*" >> "${registro}"\nexit 0`);
    falso('mv', 'case "$*" in *antes/app/node_modules*) echo "mv: sin permiso" >&2; exit 1 ;; esac\nexec /bin/mv "$@"');
    const r = correr(ACTUALIZAR, []);
    expect(r.status).toBe(1);
    expect(r.stdout).not.toMatch(/abre como siempre/);
    expect(r.stdout).toMatch(/escríbenos/);
    const ruta = /«([^»]*mclips-respaldo[^»]*)»/.exec(r.stdout)?.[1];
    expect(ruta, r.stdout).toBeTruthy();
    expect(readFileSync(path.join(ruta!, 'antes', 'app', 'node_modules', 'marca.txt'), 'utf8')).toBe('dependencias v1');
    // Con el mensaje de recuperación a mano, el respaldo NO se borra (32 §6).
    expect(r.stdout).toMatch(/para recuperarla a mano/);
    expect(existsSync(ruta!)).toBe(true);
  });

  // Revisión A9 (3): si el clon APFS falla a medias, la copia normal no puede quedar anidada (node_modules/node_modules).
  it('si el clon falla y se copia normal, el respaldo no queda anidado', () => {
    const { v1, registro } = instalacionVieja();
    falso('cp', 'if [ "$1" = "-cR" ]; then mkdir -p "$3"; exit 1; fi\nexec /bin/cp "$@"');
    falso('npm', `REG="${registro}"\n${NPM_QUE_FALLA}`);
    falso('npx', `echo "npx $*" >> "${registro}"\nexit 0`);
    const r = correr(ACTUALIZAR, []);
    comprobarQueVolvio(v1, r);
    expect(existsSync(path.join(raiz, 'app', 'node_modules', 'node_modules'))).toBe(false);
  });
});

// P3-6: el navegador se abre siempre en 127.0.0.1 (la API da 403 con otro Host, como el nombre del Mac en .local).
describe('mac/lanzar.sh · abre 127.0.0.1', () => {
  it('con la app ya en marcha abre http://127.0.0.1:<puerto> y nada más', () => {
    mkdirSync(path.join(raiz, 'app', 'node_modules'), { recursive: true });
    writeFileSync(path.join(raiz, 'app', 'package.json'), '{}');
    const registro = path.join(base, 'registro.txt');
    writeFileSync(registro, '');
    falso('node', 'echo v22.20.0');
    falso('curl', 'printf 200');
    falso('open', `echo "open $*" >> "${registro}"`);
    const r = correr(path.join(MAC, 'lanzar.sh'), [], { MCLIPS_PUERTO: '4455' });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    expect(readFileSync(registro, 'utf8')).toBe('open http://127.0.0.1:4455\n');
  });

  it('ningún script ni .command de mac/ abre otra dirección (ni el nombre del Mac en .local)', () => {
    for (const f of readdirSync(MAC).filter((n) => /\.(sh|command)$/.test(n))) {
      const texto = readFileSync(path.join(MAC, f), 'utf8');
      expect(texto, f).not.toMatch(/https?:\/\/[^"'\s]*\.local|scutil|\$\(hostname|HOSTNAME|LocalHostName/);
      for (const linea of texto.split('\n').filter((l) => /\bopen\s/.test(l) && !/^\s*#/.test(l))) {
        expect(linea, `${f}: ${linea}`).toMatch(/open\s+"\$URL"|open -a Terminal/);
      }
    }
    expect(readFileSync(path.join(MAC, 'lanzar.sh'), 'utf8')).toMatch(/^URL="http:\/\/127\.0\.0\.1:\$PUERTO"$/m);
  });
});

describe('mac/mover-datos.sh · app ocupada', () => {
  it('si algo escucha en el puerto aunque no conteste (renderizando), se niega como actualizar.sh', () => {
    const datos = path.join(raiz, 'datos');
    mkdirSync(datos);
    writeFileSync(path.join(datos, 'nota.txt'), 'x');
    const registro = path.join(base, 'registro.txt');
    writeFileSync(registro, '');
    falso('curl', 'printf 000');
    falso('lsof', `echo "lsof $*" >> "${registro}"\necho 4242`);
    const destino = path.join(base, 'Disco externo', 'datos');
    const r = correr(MOVER, [destino]);
    expect(r.status, r.stdout).toBe(1);
    expect(r.stdout).toMatch(/está encendida/);
    expect(readFileSync(registro, 'utf8')).toMatch(/^lsof .*4317/m);
    expect(existsSync(destino)).toBe(false);
  });
});
