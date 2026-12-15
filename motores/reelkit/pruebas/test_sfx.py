"""Efectos de sonido propios (2026-12-14): se generan con ffmpeg, sin archivos de terceros (P5)."""
from __future__ import annotations

import re
import subprocess

from conftest import hace_falta
from reelkit import sfx


def _medir(archivo):
    proc = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(archivo), "-af", "volumedetect", "-f", "null", "-"],
                          capture_output=True, text=True)
    pico = float(re.search(r"max_volume: (-?[\d.]+) dB", proc.stderr).group(1))
    dur = re.search(r"Duration: (\d+):(\d+):([\d.]+)", proc.stderr)
    return pico, int(dur.group(2)) * 60 + float(dur.group(3))


def test_genera_todos_los_efectos_con_su_pico(tmp_path):
    hace_falta("ffmpeg")
    hechos = sfx.generar(tmp_path)
    assert sorted(hechos) == sorted(sfx.EFECTOS)
    for nombre, (archivo, pico_s, _vol) in sfx.EFECTOS.items():
        ruta = tmp_path / archivo
        assert ruta.is_file(), nombre
        pico, dur = _medir(ruta)
        assert -14 <= pico <= -0.5, (nombre, pico)
        assert 0.05 <= dur <= 2.5, (nombre, dur)
        assert 0 <= pico_s < dur, nombre


def test_es_determinista_y_no_rehace(tmp_path):
    hace_falta("ffmpeg")
    sfx.generar(tmp_path)
    antes = {p.name: p.read_bytes() for p in tmp_path.iterdir()}
    marca = {p.name: p.stat().st_mtime_ns for p in tmp_path.iterdir()}
    assert sfx.generar(tmp_path) == []  # ya estaban
    assert {p.name: p.stat().st_mtime_ns for p in tmp_path.iterdir()} == marca
    otra = tmp_path / "otra"
    sfx.generar(otra)
    assert {p.name: p.read_bytes() for p in otra.iterdir()} == antes


def test_ejecutar_prepara_los_efectos_solo_si_el_spec_los_pide(tmp_path):
    hace_falta("ffmpeg")
    from reelkit import ejecutar
    ejecutar.preparar_efectos({"audio": {"sfx_gain": 0.7}}, tmp_path)
    assert not (tmp_path / "assets" / "sfx").exists()
    ejecutar.preparar_efectos({"audio": {"sfx": "propios"}}, tmp_path)
    assert sorted(p.name for p in (tmp_path / "assets" / "sfx").iterdir()) == sorted(a for a, *_ in sfx.EFECTOS.values())
