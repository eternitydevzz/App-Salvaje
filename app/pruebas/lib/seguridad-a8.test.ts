// Seguridad (A8, noche 11→12 dic): lo que tapa Logs/Errores y otras comprobaciones transversales.
import { describe, it, expect } from "vitest";
import { limpiarSecretos } from "@/lib/registro";

describe("limpiarSecretos · claves con prefijo (access_token, client_secret…)", () => {
  // Los errores de OAuth (Instagram/Meta, Zernio) traen la clave pegada a un prefijo con «_»: «\b» no corta ahí.
  const casos: [string, string][] = [
    ["fallo: access_token=EAAGm0PX4ZCpsBA12 expiró", "EAAGm0PX4ZCpsBA12"],
    ["client_secret=abcd1234efgh5678", "abcd1234efgh5678"],
    ['{"refresh_token":"1//0abcDEF1234567"}', "1//0abcDEF1234567"],
    ["x_api_key: zk_live_9f8e7d6c5b", "zk_live_9f8e7d6c5b"],
  ];
  for (const [texto, valor] of casos) {
    it(`tapa el valor en «${texto}»`, () => {
      const limpio = limpiarSecretos(texto);
      expect(limpio).not.toContain(valor);
      expect(limpio).toContain("[oculto]");
    });
  }

  it("no tapa texto normal que solo menciona la palabra", () => {
    expect(limpiarSecretos("Falta el token de Zernio: configúralo")).toBe("Falta el token de Zernio: configúralo");
  });
});
