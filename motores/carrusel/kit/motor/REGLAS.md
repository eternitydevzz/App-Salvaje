# Reglas de Carrusel Creator Pro

Único documento de reglas. Si una regla cambia, se cambia aquí.
Valen igual en Mac y en Windows. El prompt que recibe Codex está en `PROMPT_BASE.txt` (y `PROMPT_BASE_CLARO.txt` para fondo claro). Los datos de la marca, en `datos/perfiles/<cliente>/marca/marca.txt`.

## 1. Reparto de trabajo

| Quién | Qué hace |
|---|---|
| Codex | El slide, sin contador ni pie: nunca los dibuja. Siempre a través del motor (`generar`, `corregir`), nunca llamado a mano: así se respetan OCUPADO y el cupo |
| El código (`montar`, solo Mac) | Con `pie: si` en la ficha, el pie: línea · estrella · línea, el @ en el centro y «desliza →» a la derecha, en todos los slides menos el último. Sin la flecha azul redonda (decisión de Fernando, 03-12-2026). También la portada con `portada: codigo`, los vídeos del original y el CTA con `cta_plantilla: si` |
| Claude | Redacta la ficha y las descripciones, lanza el motor y revisa antes de enseñar (lista de control, apartado 4) |
| El usuario | Aprueba la ficha antes de generar y el carrusel antes de cerrar |

Agentes: solo si Fernando dice que sí, enseñándole antes el encargo (04-12-2026). Un carrusel cada vez. El siguiente no empieza hasta que el anterior está aprobado.

## 2. La ficha

Es lo único que se escribe por carrusel, en `datos/perfiles/<cliente>/fichas/<nombre>.md`. Casillas, no redacción. Ejemplo corto:

```
carrusel: repos_github
slides: 2
cta: REPO
viral: ninguno
bandera: no
cifras_confirmadas: todas (guion propio)

## 1
texto: Estos son los mejores repositorios de GitHub que puedes instalar y vender a empresas en USA

## 2
titular: "1. DOCUSEAL" / "FIRMA SIN PAGAR DOCUSIGN"
debajo: "19k estrellas en GitHub. Se instala con un comando."
personaje: no
```

Cabecera: `carrusel`, `slides`, `cta`, `viral` (carpeta con los slides originales), `bandera` (si/no).

Cada carrusel replica su propio estilo: lo que sirve para un diseño concreto va activado por ficha, nunca para todos (Fernando, 04-12-2026).

Opciones de la cabecera para `montar` (solo Mac, 0 imágenes; se lanza a mano después de `generar`):
- `pie: si` / `pie: no`: si el código pone el pie. Si las pastillas bajan de y=1168, la tarjeta del vídeo se acorta para dejarle sitio.
- `portada: codigo`: el slide 1 se monta sobre la imagen original con el `titular`, `azul` y `debajo` de la ficha (el contador del original se tapa en la zona fija del diseño de Sebastian).
- `interiores: codigo`: `montar` dibuja los interiores enteros (sin Codex): fondo liso con cuadrícula, pastilla azul, número grande con línea, etiqueta, titular condensado, texto, la tarjeta con la forma del vídeo o la imagen del original y pastillas pequeñas; la pastilla del CTA también va azul. Con portada por código y CTA por plantilla, no hace falta `generar`: basta `montar` (0 imágenes). Medidas del diseño de Sebastian (Fernando, 06-12-2026).
- `fondo: #EDF6FE`: `montar` lleva el fondo de los interiores y del CTA a ese color, aunque Codex lo haya hecho de otro (por ejemplo, beige como el original). No gasta imágenes (Fernando, 05-12-2026).
- `pie: original`: como en los de Sebastian, los interiores van sin pie y la portada por código lleva «@HANDLE» a la izquierda y «GUÁRDALO» a la derecha, en mayúsculas espaciadas (Fernando, 05-12-2026).
- `portada: video`: si la portada del original es un vídeo (`slide_01.mp4`, como en los de Sebastian), la portada es ese vídeo: se borra su contador, su texto se tapa con su misma franja oscura y encima va el `titular` de la ficha tal cual, centrado y apretado, con la parte de `azul` en el azul de la marca (05-12-2026).
- `cta_plantilla: si`: el CTA (último slide, con `personaje: si`) se escribe sobre `marca/cta_plantilla.png` (el CTA de TOON sin letras): la cara siempre es la misma y a Codex se le piden N−1 slides. Sin esta casilla, Codex dibuja el CTA con el estilo del carrusel.
- En los interiores, `tarjeta` (blanca, negra o un color: la caja vacía donde va el vídeo o la imagen del original) y `pastillas`. Un vídeo vertical va en un recuadro vertical, como en el original, sin franjas negras (04-12-2026).

Modo corto (`prompt: corto`): ya no genera, ni en Mac ni en Windows (decisión del 03-12-2026, tras perder 30 imágenes). `montar` sigue sirviendo para los carruseles ya hechos con él.

Fotos para Codex: van las de la cara, las referencias de estilo y la hoja del original (03-12-2026; sustituye a «solo caras» del 23-10). `solo_caras: si` sigue existiendo, pero solo se usa si Fernando lo pide.

Opcionales: `estilo: claro` (fondo claro como el original, con `PROMPT_BASE_CLARO.txt`) y, solo con fondo claro, `sello: si` (la pastilla con el @ del cliente, el `handle` de `marca.txt`, arriba a la izquierda en todos los slides). Sin `sello: si`, ningún @.

Por slide hay dos formas. La corta es la más rápida: solo `texto`. La larga controla más.

| Casilla | Qué va | Obligatoria |
|---|---|---|
| `texto` | El texto del slide tal cual, como en el guion del usuario. El generador saca el titular de ahí | Sí, si no hay `titular` |
| `titular` | Las líneas entre comillas, separadas por ` / `. El generador lo escribe tal cual | Sí, si no hay `texto` |
| `azul` | La parte del titular que va en azul | No |
| `arriba` | Texto pequeño encima del titular | No |
| `debajo` | Texto secundario, entre comillas | No |
| `cta_grande` | Texto grande en azul abajo (llamada a la acción) | No |
| `idea` | Qué enseña el slide original y qué cuenta | No |
| `texto_escena` | Textos que aparecen dentro de la escena, entre comillas | No |
| `personaje` | `si` (por defecto), `no` u `original`. Con `no`, no sale ninguna persona y `manos`/`expresion` van vacías. Con `original`, no sale el cliente pero sí la persona real del slide original (por ejemplo, un famoso), y las correcciones no adjuntan las fotos del cliente | No |
| `manos` | La única acción de las manos. Si falta, el script asigna una rotando una lista fija | No |
| `ropa` | Solo para una excepción. Por defecto, la ropa de `marca.txt`: traje azul marino y camisa blanca en todos los slides | No |
| `expresion` | Gesto y mirada | No |
| `subrayado` | La parte del titular o del texto secundario que lleva un subrayado a mano en azul (se permite en todos los carruseles) | No |
| `caja` | La palabra que lleva detrás una caja de color tipo rotulador, en azul. La palabra va en BLANCO encima de la caja, nunca en negro | No |

Cabecera opcional: `cifras_confirmadas:` con las cifras que no están en el original pero el usuario da por buenas, o `todas` si el guion lo escribió él.

Reglas del copy:
- Portada y cierre: titular de 5 a 10 palabras, en 2 o 3 líneas.
- Texto secundario (`debajo`): 95 caracteres como máximo, dos líneas. Con tres líneas llega al borde de abajo (pasó en el #11, slides 3 y 4). Lo comprueba el script.
- Interiores: número y nombre de la herramienta tal cual ("2. OLLAMA").
- El copy lleva el ángulo de `marca.txt`.
- Ninguna cifra que no esté en el carrusel original. Las que no vengan de ahí se quitan o se le piden al usuario.
- Bandera de EEUU solo si el tema es dinero, negocio o EEUU.
- El personaje no sale a la fuerza. Si el slide original no lleva a su persona (mascota, objeto, icono, solo texto) y la escena funciona sin ella, ese slide va con `personaje: no`. Pasa sobre todo en portadas virales.

## 3. Palabras prohibidas en la ficha

Cada una causó un fallo real. La orden `comprobar` del motor se para si aparece alguna.

| Palabra | Qué provocó |
|---|---|
| `IA` | El público dice "AI" |
| `etiqueta` | El generador dibujó una caja de color |
| `panel` | Bordes desenfocados en un slide y no en los demás |
| `solo el icono` | Desapareció el @ del pie |
| `sugerencia` | El generador la ignoró: manos dobles |
| `si lo muestras` | Texto inventado dentro de la captura |
| `contador` / `pie` | No van en el texto de la ficha: Codex no dibuja ni contador ni pie. La casilla `pie: si` / `pie: no` de la cabecera sí vale |

## 4. Lista de control

Antes de lanzar `generar` (cada «no» para el lanzamiento):
1. ¿Un solo carrusel y el anterior aprobado?
2. ¿Ficha aprobada por Fernando en esta sesión?
3. ¿`comprobar` sin fallos y sin `AVISO_CTA` sin hablar?
4. ¿Prompt enviado leído entero, buscando choques entre reglas y qué fotos van?
5. ¿Por el motor y sin FORZAR (salvo que Fernando lo diga)?
6. ¿Dicho cuántas imágenes gasta y cuántas van hoy (`cupo`)?
7. ¿El carrusel no está cerrado? (`generar` ya se niega solo)

Antes de enseñar:
8. ¿Hoja entera primero (estilo y orden) y luego cada slide a tamaño completo, al lado del original?
9. ¿Cara del CTA comparada con `rostro_azul.jpg`?
10. ¿Pie sin tapar nada y vídeos reproducidos, no solo un fotograma?
11. ¿Cada «está bien» con su prueba? Si no, «no lo he comprobado».
12. ¿Mensaje corto, lo malo primero y una sola pregunta? Si solo preguntó, solo responder.

Por slide, a tamaño completo:
- [ ] Texto exacto al de la ficha, con tildes.
- [ ] Nada en inglés salvo herramientas y marcas.
- [ ] Ningún rótulo, cifra, cartel o logo fuera de la ficha.
- [ ] Ningún @, logo de cuenta ni pie dibujado por Codex. Con `sello: si`, solo la pastilla con el @ del cliente arriba a la izquierda, en todos los slides.
- [ ] Ningún contador ni número de slide.
- [ ] Azul plano. Sin contorno. Subrayados y cajas solo donde la ficha los pide.
- [ ] La cara es la de las fotos. Ropa elegante.
- [ ] Una sola acción con las manos.

Por carrusel:
- [ ] Cara, pose y ropa distintas entre slides seguidos.
- [ ] Mismo estilo de principio a fin.

Correcciones: una ronda, solo lo que falle en la lista, con la orden `corregir`. Cada corrección adjunta las fotos del personaje: si no, la cara pierde calidad con cada edición (se vio en pruebas reales).

## 5. Lo que se mide

Por carrusel: slides publicables sin corrección / total (objetivo 9 de 10) e imágenes gastadas por slide publicable (objetivo menos de 1,3). Se apunta en `datos/perfiles/<cliente>/ESTADO.md`.

## 6. Cupo

Codex bloquea la generación de imágenes en torno a las 60 al día por cuenta (medido: 62 nosotros, 97 otro usuario; no está publicado). `CUPO.csv` lleva la cuenta y el motor no lanza si no caben las imágenes que pide (tope en `tope_imagenes_dia` de `marca.txt`). `FORZAR=1` salta el tope solo con el OK de Fernando y deja `AVISO_FORZAR` en la salida.

## 7. Cierre

Solo tras el ok del usuario: JPG a 1080×1350 sin metadatos (solo la ubicación del cliente) y vídeos limpios. Los archivos de trabajo (`_sin_pie`, `_versiones`, `_logs`, la hoja y los originales) van a `datos/_papelera/<carrusel>_<fecha>/`, no se borran (04-12-2026); las copias de Codex de su carpeta sí se borran. Se apunta el resultado en `ESTADO.md`. Un carrusel cerrado ya no se puede volver a generar.

## 8. Estilo de los resaltados

Decisiones de estilo válidas para todos los carruseles:

| Resaltado | Cómo va |
|---|---|
| Subrayado a mano | Trazo de rotulador azul de la marca, irregular, debajo de la parte que indica la casilla `subrayado`. Solo ahí |
| Caja de color | Mancha de rotulador azul de la marca, con bordes irregulares, detrás de la palabra de la casilla `caja`. **La palabra encima va en blanco, nunca en negro** |
| Notas a mano | Letra manuscrita gris oscuro; pueden llevar un trazo corto azul debajo |
