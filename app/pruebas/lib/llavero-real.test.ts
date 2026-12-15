// Llavero REAL de macOS con un nombre de servicio de prueba que la propia prueba borra al terminar.
// Nunca toca el elemento «maestria-clips» del dueño. Se salta fuera de macOS.
import { describe, expect, it, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { claveDelLlaveroMac, cifrar, descifrar } from "../../src/lib/cifrado";

const servicio = `maestria-clips-prueba-${randomBytes(6).toString("hex")}`;
const enMac = process.platform === "darwin";

const existe = () => {
  try {
    execFileSync("security", ["find-generic-password", "-s", servicio, "-a", "clave-maestra"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

afterAll(() => {
  if (!enMac) return;
  try {
    execFileSync("security", ["delete-generic-password", "-s", servicio, "-a", "clave-maestra"], { stdio: "ignore" });
  } catch {
    /* ya no estaba */
  }
});

describe.skipIf(!enMac)("llavero real de macOS (servicio de prueba)", () => {
  it("crea la clave la primera vez, la devuelve igual después (sobrevive a «reiniciar») y cifra de verdad", () => {
    expect(existe()).toBe(false);
    const primera = claveDelLlaveroMac(undefined, servicio);
    expect(primera.length).toBe(32);
    expect(existe()).toBe(true);
    // Otro «arranque»: se lee la misma clave, no se crea otra.
    const segunda = claveDelLlaveroMac(undefined, servicio);
    expect(segunda.equals(primera)).toBe(true);
    expect(descifrar(cifrar("secreto de prueba", primera), segunda)).toBe("secreto de prueba");
  });

  it("al borrar el elemento de prueba no queda nada en el llavero", () => {
    execFileSync("security", ["delete-generic-password", "-s", servicio, "-a", "clave-maestra"], { stdio: "ignore" });
    expect(existe()).toBe(false);
  });
});
