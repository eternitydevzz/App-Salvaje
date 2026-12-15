# Instalación de ReelKit (una vez por computadora)

Probado en macOS. En Windows usa WSL2 (Ubuntu) y los mismos comandos.

## 1. Programas
| Programa | Para qué | Instalar (macOS con Homebrew) |
|---|---|---|
| Node.js 18+ | HyperFrames (render) | `brew install node` |
| ffmpeg | cortar silencios, audio, QA | `brew install ffmpeg` |
| Python 3.9+ | el motor | viene con macOS / `brew install python` |
| Pillow (opcional) | cuadrícula de coordenadas en capturas | `pip3 install pillow` |
| Claude Code | el agente que usa la skill | https://claude.com/claude-code |

HyperFrames no se instala: se usa con `npx --yes hyperframes@0.10.10 ...` (la primera vez descarga Chromium, tarda unos minutos).

## 2. Transcripción (elige una)
- **Por defecto:** no hagas nada; `prep` usa `npx hyperframes transcribe` (modelo large-v3).
- **Más rápido en Mac:** `brew install whisper-cpp`, descarga `ggml-large-v3-turbo.bin`
  (https://huggingface.co/ggerganov/whisper.cpp) y define
  `export WHISPER_MODEL=/ruta/a/ggml-large-v3-turbo.bin` en `~/.zshrc`.

## 3. Copiar el kit y la skill
```bash
unzip reelkit.zip -d ~
```
```bash
echo 'export REELKIT="$HOME/reelkit"' >> ~/.zshrc && source ~/.zshrc
```
```bash
mkdir -p ~/.claude/skills && cp -R ~/reelkit/skill/reel-maestria ~/.claude/skills/
```
Abre Claude Code de nuevo: la skill **reel-maestria** aparece sola cuando pides un reel en este estilo.

## 4. Prueba rápida
```bash
python3 $REELKIT/reelkit.py init ~/reels/prueba
```
Si termina con "Proyecto listo", la instalación funciona. Prueba completa (renderiza el reel APInex, unos minutos):
```bash
python3 $REELKIT/reelkit.py example ~/reels/apinex && cd ~/reels/apinex && python3 $REELKIT/reelkit.py render apinex
```

## Opcional
- **Blender 4+** solo para crear objetos 3D nuevos (`blender/key_render.py`). La llave 3D ya viene renderizada.
- MCPs de búsqueda (ScrapeCreators, Exa, Firecrawl) ayudan a encontrar páginas oficiales; Claude Code también puede usar su búsqueda web normal.
- Inicia sesión en HyperFrames (`npx hyperframes auth login`) si quieres el catálogo de música/SFX de HeyGen. Cada persona escribe su propia contraseña.
