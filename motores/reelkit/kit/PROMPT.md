# Prompt para el equipo

Abre Claude Code en una carpeta vacía (p. ej. `~/reels`), pega esto y cambia lo que está entre [corchetes]:

---

Usa la skill **reel-maestria** (ReelKit, en `$REELKIT`) para hacer un reel de venta vertical 1080x1920 en el estilo Maestría.

- Video: `[ruta/al/video.mp4]`
- Producto o tema: `[nombre y web oficial, ej. APInex — https://apinex.bond]`
- Palabra del CTA: `[PALABRA]` → "Comenta [PALABRA] y te mando el link por DM"
- Música (opcional): `[ruta/a/musica.mp3]`. Si no hay, sin música.
- Nombre del proyecto: `[nombre-carpeta]`

Sigue el flujo de la skill completo, en orden: init → prep → words → investigar y capturar las páginas OFICIALES de todo lo que se menciona → spec.json → build → check → qa → render.

Reglas obligatorias:
1. Nunca recortes ni cortes el cuadro del presentador: sin quitar fondo y sin cabeza saliendo del marco.
2. Solo páginas reales y oficiales. Si algo dicho en el video contradice la página, avísame antes del render; el texto en pantalla sigue a la página.
3. Nada encima de y=300 (interfaz de Instagram), sin vacíos grandes, cortes a pantalla completa en 2–4 momentos.
4. SFX suaves, **ding** en el CTA, pastilla del DM **azul con letras blancas**.
5. Música por debajo de la voz (la mezcla del motor), sin que se rompa el audio hablado.

Al final dame: la ruta del MP4, una lista de nombres que corregiste en los subtítulos y las afirmaciones que no pudiste verificar.

---

## Cambios rápidos (pégalos después)
- "Mueve el zoom de la escena X a [lo que se debe ver]"
- "Cambia el texto del encabezado de la ventana X por …"
- "Pon este momento a pantalla completa"
- "Baja la música / baja los efectos un 20 %"
- "Haz el gancho con estos costos: …"
