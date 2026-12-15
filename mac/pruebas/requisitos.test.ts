// motores/requirements.txt: cada paquete de fuera que importan los motores está, y con su versión acotada (~= o ==).
// Solo lee archivos y le pregunta a python3 cuáles son sus módulos propios: no instala nada.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MOTORES = path.join(RAIZ, 'motores');
const REQUISITOS = path.join(MOTORES, 'requirements.txt');

// Nombre con el que se importa → nombre del paquete en pip.
const PAQUETE: Record<string, string> = { cv2: 'opencv-python-headless', numpy: 'numpy', jsonschema: 'jsonschema', PIL: 'pillow' };

// Módulos que trae Blender, no pip: solo los importan los scripts que se ejecutan DENTRO de Blender (motor objeto3d,
// 2026-12-14). Solo valen en esos archivos; en cualquier otro motor siguen contando como paquetes de fuera.
const DE_BLENDER = new Set(['bpy', 'bmesh', 'addon_utils', 'blender_mcp']);
const SCRIPTS_BLENDER = new Set([path.join('objeto3d', 'objetos.py'), path.join('objeto3d', 'servidor_mcp.py')]);

function archivosPy(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.py') && !f.includes('__pycache__') && !f.includes('node_modules'))
    .map((f) => path.join(dir, f));
}

function importsDeFuera(): Set<string> {
  const py = spawnSync('python3', ['-c', 'import sys, json; print(json.dumps(sorted(sys.stdlib_module_names)))'], { encoding: 'utf8' });
  const estandar = new Set<string>(JSON.parse(py.stdout));
  const todos = archivosPy(MOTORES);
  // Módulos propios: cualquier .py o carpeta que esté dentro de motores/.
  const propios = new Set<string>();
  for (const f of todos) {
    propios.add(path.basename(f, '.py'));
    for (const parte of path.relative(MOTORES, path.dirname(f)).split(path.sep)) if (parte) propios.add(parte);
  }
  const fuera = new Set<string>();
  for (const f of todos) {
    const rel = path.relative(MOTORES, f);
    if (rel.split(path.sep).includes('pruebas') || path.basename(f) === 'conftest.py') continue; // pytest solo hace falta para las pruebas
    for (const m of readFileSync(f, 'utf8').matchAll(/^\s*(?:import|from)\s+([A-Za-z_]\w*)/gm)) {
      const nombre = m[1];
      if (DE_BLENDER.has(nombre) && SCRIPTS_BLENDER.has(rel)) continue;
      if (!estandar.has(nombre) && !propios.has(nombre)) fuera.add(nombre);
    }
  }
  return fuera;
}

// nombre → «operador versión» (p. ej. «~= 2.5» o «== 4.26.0»); «» si la línea no lleva ninguno de los dos.
function requisitos(): Map<string, { op: string; version: string }> {
  const lineas = readFileSync(REQUISITOS, 'utf8').split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);
  return new Map(lineas.map((l) => {
    const m = l.match(/^([A-Za-z0-9_.-]+)\s*(~=|==)\s*(\S+)$/);
    if (!m) return [l.split(/[<>=~!\s]/)[0].toLowerCase(), { op: '', version: '' }];
    return [m[1].toLowerCase(), { op: m[2], version: m[3] }];
  }));
}

describe('motores/requirements.txt', () => {
  it('existe', () => {
    expect(existsSync(REQUISITOS)).toBe(true);
  });

  it('lleva cada paquete de fuera que importan los motores (como mínimo jsonschema, numpy y opencv-python-headless)', () => {
    const fuera = importsDeFuera();
    for (const m of ['cv2', 'numpy', 'jsonschema']) expect(fuera.has(m), m).toBe(true);
    const req = requisitos();
    for (const m of fuera) {
      expect(PAQUETE[m], `import ${m}: falta decir qué paquete de pip lo trae`).toBeDefined();
      expect(req.has(PAQUETE[m]), `${PAQUETE[m]} (import ${m}) no está en requirements.txt`).toBe(true);
    }
  });

  it('cada versión va acotada con ~= (versión compatible) o ==', () => {
    for (const [nombre, { op, version }] of requisitos()) {
      expect(op, nombre).toMatch(/^(~=|==)$/);
      expect(version, nombre).toMatch(/^\d+(\.\d+)+$/);
    }
  });

  it('los paquetes de los motores usan ~= mayor.menor: sirven las versiones nuevas con ruedas para otro Python (3.14 o 3.15)', () => {
    const req = requisitos();
    for (const p of ['jsonschema', 'numpy', 'opencv-python-headless', 'pillow']) {
      expect(req.get(p)?.op, p).toBe('~=');
      expect(req.get(p)?.version, p).toMatch(/^\d+\.\d+$/);
    }
  });
});
