// Arreglos de la revisión independiente: tiempos máximos, procesos colgados, carreras.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { crearTransporte } from "@/integraciones/comun/http";
import { ejecutarMotor, ErrorMotorApp } from "@/lib/motores";
import { claveDelLlaveroMac } from "@/lib/cifrado";
import { nuevoId } from "@/lib/ulid";

describe("tiempo máximo de red", () => {
  it("una petición que no responde se corta y se dice que no se sabe si llegó", async () => {
    const peticion = crearTransporte({
      servicio: "x", nombre: "Servicio", base: "https://x.invalid", autenticar: () => ({}), clave: () => "clave-larga-1234", grabadas: {}, simular: false,
      tiempoMaximoMs: 50,
      fetch: (_url, init) => new Promise((_ok, rechazar) => init?.signal?.addEventListener("abort", () => rechazar(Object.assign(new Error("abortado"), { name: "TimeoutError" })))),
      traducirError: () => ({ codigo: "x", mensaje: "x" }),
    });
    const e = await peticion({ metodo: "POST", ruta: "/v1/posts", json: {} }).catch((x) => x);
    expect(e.codigo).toBe("sin_respuesta");
    expect(e.status).toBeNull();
    expect(e.message).toMatch(/no sé si recibió/i);
  });
});

describe("motor colgado", () => {
  let raiz: string;
  let datos: string;
  let entrada: string;
  beforeEach(() => {
    raiz = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-raiz-"));
    datos = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-datos-"));
    process.env.MCLIPS_DATOS = datos;
    process.env.MCLIPS_RAIZ = raiz;
    fs.mkdirSync(path.join(raiz, "motores", "huella"), { recursive: true });
    entrada = path.join(raiz, "v.mp4");
    fs.writeFileSync(entrada, "x");
  });

  it("pasado el tiempo máximo se mata el motor Y lo que haya lanzado, y el trabajo falla con un mensaje claro", async () => {
    const marca = path.join(raiz, "hijo.pid");
    fs.writeFileSync(
      path.join(raiz, "motores", "huella", "ejecutar.py"),
      `import subprocess, sys, time\nh = subprocess.Popen(["sleep", "300"])\nopen(${JSON.stringify(marca)}, "w").write(str(h.pid))\ntime.sleep(300)\n`,
    );
    const t0 = Date.now();
    const e = await ejecutarMotor({ motor: "huella", trabajo_id: nuevoId(), marca_id: nuevoId(), entradas: { video: entrada }, tiempoMaximoMs: 800 }).catch((x) => x);
    expect(e).toBeInstanceOf(ErrorMotorApp);
    expect(e.codigo).toBe("motor_colgado");
    expect(Date.now() - t0).toBeLessThan(10_000);
    const hijo = Number(fs.readFileSync(marca, "utf8"));
    await new Promise((r) => setTimeout(r, 300));
    expect(() => process.kill(hijo, 0)).toThrow(); // el proceso hijo ya no existe
  });

  it("la subcarpeta deja el trabajo auxiliar dentro de la carpeta del trabajo principal", async () => {
    fs.writeFileSync(path.join(raiz, "motores", "huella", "ejecutar.py"), "import os\nos._exit(3)\n");
    const id = nuevoId();
    await ejecutarMotor({ motor: "huella", trabajo_id: id, marca_id: nuevoId(), entradas: { video: entrada }, subcarpeta: "limpiar_1" }).catch(() => null);
    expect(fs.existsSync(path.join(datos, "trabajos", id, "limpiar_1", "entrada.json"))).toBe(true);
    const e = await ejecutarMotor({ motor: "huella", trabajo_id: id, marca_id: nuevoId(), entradas: {}, subcarpeta: "../fuera" }).catch((x) => x);
    expect(e.codigo).toBe("entrada_invalida");
  });
});

describe("llavero: carrera al crear la clave", () => {
  it("si otro proceso la creó justo antes (código 45), se usa la que ganó y no la nuestra", () => {
    const ganadora = "cd".repeat(32);
    let busquedas = 0;
    const clave = claveDelLlaveroMac((_p, args) => {
      if (args[0] === "find-generic-password") {
        if (busquedas++ === 0) throw Object.assign(new Error("no existe"), { status: 44 });
        return ganadora + "\n";
      }
      throw Object.assign(new Error("ya existe"), { status: 45 });
    });
    expect(clave.toString("hex")).toBe(ganadora);
  });
});
