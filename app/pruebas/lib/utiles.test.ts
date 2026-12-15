import { describe, it, expect } from "vitest";
import { randomBytes } from "node:crypto";
import { nuevoId } from "@/lib/ulid";
import { ahoraIso, mesLocal, fechaHoraLocal } from "@/lib/fechas";
import { cifrar, descifrar } from "@/lib/cifrado";
import { limpiarSecretos } from "@/lib/registro";

describe("identificadores y fechas", () => {
  it("nuevoId da ULID de 26 caracteres en Crockford base32 y ordenables", async () => {
    const a = nuevoId();
    await new Promise((r) => setTimeout(r, 2));
    const b = nuevoId();
    expect(a).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(a < b).toBe(true);
  });

  it("ahoraIso da UTC sin milisegundos", () => {
    expect(ahoraIso()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  });

  it("el mes de créditos cambia a medianoche de Mazatlán, no a las 17:00 (informe 17, punto 3)", () => {
    // 31-dic 23:30 en Mazatlán = 1-ene 06:30 UTC: sigue siendo diciembre.
    expect(mesLocal(new Date("2027-01-01T06:30:00Z"))).toBe("2026-12");
    // 31-dic 17:30 en Mazatlán = 1-ene 00:30 UTC: antes ya contaba como enero.
    expect(mesLocal(new Date("2027-01-01T00:30:00Z"))).toBe("2026-12");
    expect(mesLocal(new Date("2027-01-01T07:00:00Z"))).toBe("2027-01");
  });

  it("fechaHoraLocal enseña la hora de Mazatlán en español e inglés", () => {
    expect(fechaHoraLocal(new Date("2031-05-04T18:30:00Z"))).toBe("2031-05-04 11:30 (hora de Mazatlán)");
    expect(fechaHoraLocal(new Date("2031-05-04T18:30:00Z"), "en")).toBe("2031-05-04 11:30 (Mazatlán time)");
  });
});

describe("cifrado AES-256-GCM", () => {
  const clave = randomBytes(32);

  it("cifra y descifra sin dejar el texto en claro", () => {
    const secreto = "clave-de-prueba-1234567890";
    const cifrado = cifrar(secreto, clave);
    expect(cifrado).not.toContain(secreto);
    expect(cifrado.startsWith("v1:")).toBe(true);
    expect(descifrar(cifrado, clave)).toBe(secreto);
  });

  it("dos cifrados del mismo texto son distintos", () => {
    expect(cifrar("abc", clave)).not.toBe(cifrar("abc", clave));
  });

  it("falla con otra clave maestra o si se manipula", () => {
    const cifrado = cifrar("abc", clave);
    expect(() => descifrar(cifrado, randomBytes(32))).toThrow();
    const partes = cifrado.split(":");
    partes[3] = Buffer.from("zzz").toString("base64");
    expect(() => descifrar(partes.join(":"), clave)).toThrow();
  });
});

describe("limpiarSecretos", () => {
  it("tapa cosas con pinta de clave en textos de error", () => {
    const texto = "fallo con sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUV y " + "Bear" + "er abcdefghijklmnopqrstuvwxyz123456";
    const limpio = limpiarSecretos(texto);
    expect(limpio).not.toContain("ABCDEFGHIJKLMNOPQRSTUV");
    expect(limpio).not.toContain("abcdefghijklmnopqrstuvwxyz123456");
    expect(limpio).toContain("[oculto]");
  });

  it("no toca textos normales", () => {
    expect(limpiarSecretos("No se pudo leer el archivo")).toBe("No se pudo leer el archivo");
  });
});
