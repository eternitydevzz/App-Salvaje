"""Q7: «más rápido» desde la app manda opciones.velocidad entre 1,0 y 1,25. El motor ya la acepta: esta prueba lo
confirma con un vídeo sintético (kit falso: el reel es el clip ya cortado y acelerado)."""
from __future__ import annotations

import json

import pytest

from conftest import ejecutar_motor, hace_falta
from test_cortes import archivos, duracion, kit  # noqa: F401 - fixtures


@pytest.mark.parametrize("velocidad", [1.0, 1.1, 1.25])
def test_velocidad_de_la_app(crear_trabajo, archivos, kit, velocidad):  # noqa: F811
    hace_falta("ffmpeg", "ffprobe")
    entrada = crear_trabajo("reelkit", archivos, {"velocidad": velocidad})
    proc, res = ejecutar_motor("reelkit", entrada, {"MCLIPS_REELKIT": str(kit)})
    assert res["estado"] == "ok", (proc.stderr, res)
    assert res["datos"]["velocidad"] == velocidad
    proyecto = entrada.parent / "salida" / "proyecto"
    assert json.loads((proyecto / "segments.json").read_text())["speed"] == velocidad
    # tramos [[0, 4], [5, 9]]: 8 s de voz
    assert abs(duracion(entrada.parent / "salida" / "reel.mp4") - 8.0 / velocidad) < 0.25
