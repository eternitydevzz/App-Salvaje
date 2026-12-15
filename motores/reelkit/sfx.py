"""Efectos de sonido propios de Maestria Clips (2026-12-14).

Los efectos del kit original no tenían derechos y no se copiaron (P5). Estos se sintetizan con ffmpeg (`aevalsrc`):
son nuestros, salen iguales en cualquier equipo y no hace falta red ni dependencias nuevas.

    generar(carpeta) -> lista de los archivos que ha creado (los que ya estaban no se rehacen)

EFECTOS: nombre -> (archivo, segundo del golpe dentro del archivo, volumen base). `build_audio` coloca cada efecto para
que su golpe caiga en el instante del corte, la palabra o la transición.
"""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

FRECUENCIA = 44100
PICO_DB = -3.0
N = "(random(0)*2-1)"


def _campana(centro: float, ancho: float) -> str:
    return f"exp(-pow((t-{centro})/{ancho},2))"


# nombre: (archivo, golpe_s, volumen, duración_s, expresión, filtros)
_RECETAS = {
    "whoosh_1": ("whoosh_1.wav", 0.30, 0.6, 0.70, f"{N}*{_campana(0.30, 0.10)}", "highpass=f=300,lowpass=f=4000"),
    "whoosh_2": ("whoosh_2.wav", 0.25, 0.6, 0.55, f"{N}*{_campana(0.25, 0.07)}", "highpass=f=500,lowpass=f=6000"),
    "whoosh_3": ("whoosh_3.wav", 0.35, 0.6, 0.80, f"{N}*{_campana(0.35, 0.14)}", "highpass=f=200,lowpass=f=2500"),
    "whoosh_suave": ("whoosh_suave.wav", 0.28, 0.45, 0.65, f"{N}*{_campana(0.28, 0.12)}",
                     "highpass=f=400,lowpass=f=2200"),
    "pop": ("pop.wav", 0.01, 0.5, 0.15, "sin(2*PI*(700*t-1500*t*t))*exp(-t/0.04)*min(1,t/0.002)", None),
    "click": ("click.wav", 0.003, 0.7, 0.06, f"{N}*exp(-t/0.004)", "highpass=f=2000"),
    "ding": ("ding.wav", 0.01, 0.6, 1.40,
             "(sin(2*PI*1318*t)+0.4*sin(2*PI*2637*t)+0.2*sin(2*PI*3955*t))*exp(-t/0.35)*min(1,t/0.003)", None),
    "impact": ("impact.wav", 0.02, 0.7, 1.00,
               f"sin(2*PI*(90*t-30*t*t))*exp(-t/0.25)+0.6*{N}*exp(-t/0.03)", "lowpass=f=3000"),
    "riser": ("riser.wav", 1.18, 0.45, 1.25,
              f"(0.5*{N}+sin(2*PI*(200*t+400*t*t)))*pow(t/1.2,2)*lt(t,1.2)", "lowpass=f=5000"),
    "glitch": ("glitch.wav", 0.02, 0.4, 0.35,
               f"(0.6*sgn(sin(2*PI*220*t))*lt(mod(t,0.06),0.03)+{N}*lt(mod(t,0.045),0.012))*exp(-t/0.2)", None),
    "sparkle": ("sparkle.wav", 0.15, 0.4, 0.70,
                "sin(2*PI*2093*t)*exp(-t/0.15)+gte(t,0.07)*sin(2*PI*2637*(t-0.07))*exp(-(t-0.07)/0.15)"
                "+gte(t,0.14)*sin(2*PI*3136*(t-0.14))*exp(-(t-0.14)/0.2)", None),
    "typing": ("typing.wav", 0.003, 0.3, 0.50, f"{N}*exp(-mod(t,0.085)/0.005)", "highpass=f=1500"),
}

EFECTOS = {nombre: (archivo, golpe, vol) for nombre, (archivo, golpe, vol, *_resto) in _RECETAS.items()}

_EXACTO = ["-fflags", "+bitexact", "-flags:a", "+bitexact", "-map_metadata", "-1"]


def _ffmpeg(args: list[str]) -> str:
    proc = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *args], capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg falló al generar un efecto: {proc.stderr.strip()[-800:]}")
    return proc.stderr


def _crear(destino: Path, duracion: float, expresion: str, filtros: str | None) -> None:
    crudo = destino.with_suffix(".crudo.wav")
    fuente = f"aevalsrc='{expresion}':s={FRECUENCIA}:d={duracion}"
    cadena = ["-af", filtros] if filtros else []
    _ffmpeg(["-f", "lavfi", "-i", fuente, *cadena, "-ac", "1", "-c:a", "pcm_s16le", *_EXACTO, str(crudo)])
    try:
        medido = _ffmpeg(["-i", str(crudo), "-af", "volumedetect", "-f", "null", "-"])
        pico = float(re.search(r"max_volume: (-?[\d.]+) dB", medido).group(1))
        _ffmpeg(["-i", str(crudo), "-af", f"volume={PICO_DB - pico:.2f}dB", "-c:a", "pcm_s16le", *_EXACTO,
                 str(destino)])
    finally:
        crudo.unlink(missing_ok=True)


def generar(carpeta: Path) -> list[str]:
    carpeta = Path(carpeta)
    carpeta.mkdir(parents=True, exist_ok=True)
    hechos = []
    for nombre, (archivo, _golpe, _vol, duracion, expresion, filtros) in _RECETAS.items():
        destino = carpeta / archivo
        if destino.is_file():
            continue
        _crear(destino, duracion, expresion, filtros)
        hechos.append(nombre)
    return hechos
