// El token guardado (descifrado solo en memoria) y la referencia, o un 409 que pide pegarlo.
import { ErrorApiLocal } from "@/lib/api";
import { leerServidorGuardado } from "@/lib/central/config";
import { tokenGuardado } from "@/lib/central/servidor";

export function exigirToken(): { token: string; ref: string } {
  const ref = leerServidorGuardado()?.ref;
  const token = tokenGuardado();
  if (!token || !ref) {
    throw new ErrorApiLocal("servidor_sin_token", "Pega antes el token de Supabase y la referencia del proyecto.", 409, {
      mensaje_en: "Paste the Supabase token and the project reference first.",
    });
  }
  return { token, ref };
}
