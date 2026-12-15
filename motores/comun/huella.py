"""Huella dHash de un vídeo (adaptado de maestrials/fase2/ganadores.py).

Huella = dHash de 64 bits de los fotogramas de los segundos 3 y 8. Dos vídeos son «el mismo»
si la distancia media (bits distintos, 0-64) es <= 8. La portada y el pie no sirven (medido
en maestrials el 9-nov-2026). La forma de calcular los bits es idéntica a la original para que
las huellas sean comparables.
"""
from __future__ import annotations

import subprocess
from pathlib import Path
from typing import Sequence

from comun.motor import exigir_programa, fallo_externo

SEGUNDOS = (3, 8)
UMBRAL = 8


def dhash_de_gris(crudo: bytes) -> int:
    """64 bits a partir de 9x8 píxeles grises: bit = el píxel es más claro que el de su derecha."""
    if len(crudo) != 72:
        raise ValueError(f"se esperaban 72 bytes (9x8), llegaron {len(crudo)}")
    return sum(1 << i for i in range(64) if crudo[(i // 8) * 9 + i % 8] > crudo[(i // 8) * 9 + i % 8 + 1])


def dhash_fotograma(video: Path | str, segundo: float) -> int:
    exigir_programa("ffmpeg")
    proc = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", str(segundo), "-i", str(video), "-frames:v", "1",
         "-vf", "scale=9:8,format=gray", "-f", "rawvideo", "-"],
        capture_output=True, check=False)
    if len(proc.stdout) != 72:
        raise fallo_externo("video_ilegible", "No se pudo leer un fotograma del vídeo para calcular su huella.",
                            f"segundo {segundo}: ffmpeg salió con {proc.returncode}, {len(proc.stdout)} bytes; "
                            f"{proc.stderr.decode('utf-8', 'replace').strip()[-1000:]}", proc.stderr)
    return dhash_de_gris(proc.stdout)


def huella_video(video: Path | str, segundos: Sequence[float] = SEGUNDOS) -> list[str]:
    return [f"{dhash_fotograma(video, s):016x}" for s in segundos]


def _entero(h: int | str) -> int:
    return int(h, 16) if isinstance(h, str) else h


def distancia(a: Sequence[int | str], b: Sequence[int | str]) -> float:
    if len(a) != len(b) or not a:
        raise ValueError("las huellas deben tener el mismo número de partes")
    return sum(bin(_entero(x) ^ _entero(y)).count("1") for x, y in zip(a, b)) / len(a)


def es_lisa(parte: int | str) -> bool:
    """Fotograma liso (negro, blanco, fundido): todos los bits iguales; no distingue vídeos."""
    return _entero(parte) in (0, (1 << 64) - 1)


def mismo_video(a: Sequence[int | str], b: Sequence[int | str], umbral: float = UMBRAL) -> bool:
    return distancia(a, b) <= umbral
