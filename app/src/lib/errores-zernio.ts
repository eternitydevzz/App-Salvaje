// Motivos con los que Zernio (o Instagram, a través de Zernio) rechaza una publicación. Llegan en inglés y se guardan
// tal cual en Logs; al enseñarlos se traducen los que conocemos (ensayo real R3-11, hallazgo 4 del informe 32 §10).
// Lo que no está aquí se enseña como llega.

/** `definitivo`: reintentar el mismo pedido fallaría igual (p. ej. la cuenta no tiene los seguidores), así que no se ofrece. */
const CONOCIDOS: { patron: RegExp; es: string; en: string; definitivo: boolean }[] = [
  {
    // Texto real visto el 12-dic: «instagram: Trial Reels require an Instagram account with 200+ followers. Publish as a regular Reel instead.»
    patron: /Trial Reels require an Instagram account with 200\+ followers/i,
    es: "Instagram solo permite Trial Reels en cuentas con 200 seguidores o más. Publícalo como Reel normal.",
    en: "Instagram only allows Trial Reels on accounts with 200 or more followers. Publish it as a Regular Reel.",
    definitivo: true,
  },
];

/** La traducción de un motivo conocido de Zernio (aunque venga dentro de otro mensaje), o null. */
export function traducirErrorZernio(texto: string | null | undefined): { es: string; en: string; definitivo: boolean } | null {
  if (!texto) return null;
  const c = CONOCIDOS.find((x) => x.patron.test(texto));
  return c ? { es: c.es, en: c.en, definitivo: c.definitivo } : null;
}
