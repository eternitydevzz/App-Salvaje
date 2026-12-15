# ReelKit · estilo "Maestría"

Motor + skill de Claude Code + prompt para convertir **un video de cara a cámara (MP4)** en un reel de venta
1080x1920 con el estilo del reel APInex:
- fondo de papel milimetrado que se mueve;
- presentador en un recuadro azul;
- páginas oficiales reales con zoom y selección estilo Figma;
- cortes a pantalla completa;
- subtítulos palabra por palabra con palabras clave en cajas azules o verdes;
- efectos de sonido suaves, música por debajo de la voz y CTA "Comenta X".

## Qué hay dentro
| Carpeta | Qué es |
|---|---|
| `reelkit.py` | La herramienta de línea de comandos: `init`, `prep`, `words`, `shot`, `build`, `qa`, `render` |
| `engine/` | El motor. Lee `spec.json` y escribe el proyecto HyperFrames (escenas, subtítulos, audio) |
| `skill/reel-maestria/` | La skill de Claude Code, con la biblia de estilo y la referencia de `spec.json` |
| `examples/apinex/` | El reel APInex completo: `spec.json`, capturas oficiales, transcripción, cortes, video ya recortado y `reel_apinex_final.mp4` (el resultado esperado) |
| `examples/spec.template.json` | Plantilla mínima |
| `assets/` | Efectos de sonido y la llave 3D |
| `blender/` | Script para renderizar objetos 3D nuevos |
| `PROMPT.md` | El prompt que pega cada persona en Claude Code |
| `INSTALL.md` | La instalación |

## Uso con Claude Code (recomendado)
1. Instala una vez siguiendo `INSTALL.md`.
2. Abre Claude Code y pega el prompt de `PROMPT.md` con tu video.

## Probar que todo funciona (ejemplo APInex)
```bash
python3 $REELKIT/reelkit.py example ~/reels/apinex
```
```bash
cd ~/reels/apinex && python3 $REELKIT/reelkit.py render apinex
```
Compara `renders/apinex.mp4` con `examples/apinex/reel_apinex_final.mp4`. Sale sin música porque no viene incluida (ver Notas); si pones un mp3 en `assets/music.mp3` se mezcla solo.

## Uso manual
```bash
python3 $REELKIT/reelkit.py init mi-reel && cd mi-reel
```
```bash
python3 $REELKIT/reelkit.py prep ~/Downloads/video.mp4
```
```bash
python3 $REELKIT/reelkit.py words
```
```bash
python3 $REELKIT/reelkit.py shot producto https://producto.com
```
Edita `spec.json`: los tiempos son los segundos que imprime `words`. Copia `music.mp3` a `assets/` si quieres música.
```bash
python3 $REELKIT/reelkit.py qa
```
```bash
python3 $REELKIT/reelkit.py render mi-reel
```
El resultado queda en `renders/mi-reel.mp4`.

## Notas
- La música no viene incluida. Las canciones comerciales (p. ej. Radiohead) pueden hacer que Instagram silencie el reel; para anuncios usen música con licencia.
- Los efectos de sonido vienen del catálogo de HyperFrames/HeyGen.
- Para cambiar colores de marca, edita `brand` en `spec.json`.
