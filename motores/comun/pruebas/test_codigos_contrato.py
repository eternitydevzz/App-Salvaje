"""Los códigos de error de los motores y la tabla de contracts/motores.md no se desincronizan.

Se leen del código (sin ejecutarlo) todos los códigos que un motor puede escribir en resultado.json:
- primer argumento de ErrorMotor(...) y fallo_externo(...);
- argumento `codigo` de correr(...) (2.º) y correr_kit(...) (4.º);
- {"codigo": "..."} literales (fallo_interno, sin_espacio, cierre_inesperado, tiempo_agotado…).
Cada uno debe tener su fila en la tabla «Códigos de error» del contrato, y la tabla no debe tener códigos que ya no da
ningún motor.
"""
from __future__ import annotations

import ast
import re
from pathlib import Path

from conftest import MOTORES

CONTRATO = MOTORES.parent / "specs" / "001-maestria-clips-v1" / "contracts" / "motores.md"
POSICION = {"ErrorMotor": 0, "fallo_externo": 0, "correr": 1, "correr_kit": 3}


def _nombre(func: ast.expr) -> str | None:
    if isinstance(func, ast.Name):
        return func.id
    if isinstance(func, ast.Attribute):
        return func.attr
    return None


def codigos_del_codigo() -> dict[str, set[str]]:
    """{código: {motores que lo dan}} (los de comun/ cuentan como «comun»)."""
    encontrados: dict[str, set[str]] = {}
    for ruta in sorted(MOTORES.rglob("*.py")):
        partes = ruta.relative_to(MOTORES).parts
        if "pruebas" in partes or "kit" in partes or len(partes) < 2:
            continue
        arbol = ast.parse(ruta.read_text(encoding="utf-8"))
        for nodo in ast.walk(arbol):
            codigo = None
            if isinstance(nodo, ast.Call) and _nombre(nodo.func) in POSICION:
                i = POSICION[_nombre(nodo.func)]
                arg = nodo.args[i] if len(nodo.args) > i else next(
                    (k.value for k in nodo.keywords if k.arg == "codigo"), None)
                if isinstance(arg, ast.Constant) and isinstance(arg.value, str):
                    codigo = arg.value
            elif isinstance(nodo, ast.Dict):
                for k, v in zip(nodo.keys, nodo.values):
                    if isinstance(k, ast.Constant) and k.value == "codigo" and isinstance(v, ast.Constant):
                        codigo = v.value
            if codigo:
                encontrados.setdefault(codigo, set()).add(partes[0])
    return encontrados


def codigos_del_contrato() -> set[str]:
    texto = CONTRATO.read_text(encoding="utf-8")
    seccion = texto.split("## Códigos de error", 1)
    assert len(seccion) == 2, "falta la sección «## Códigos de error» en contracts/motores.md"
    tabla = seccion[1].split("\n## ", 1)[0]
    return set(re.findall(r"^\|\s*`([a-z_]+)`\s*\|", tabla, re.MULTILINE))


def test_se_encuentran_los_codigos_conocidos():
    codigos = codigos_del_codigo()
    for c in ("video_ilegible", "sin_imagen", "sin_conexion", "opciones_invalidas", "corte_fallido",
              "render_fallido", "fallo_interno", "cierre_inesperado"):
        assert c in codigos, c


def test_cada_codigo_de_los_motores_esta_en_el_contrato():
    faltan = sorted(set(codigos_del_codigo()) - codigos_del_contrato())
    assert not faltan, f"códigos sin fila en contracts/motores.md («Códigos de error»): {faltan}"


def test_el_contrato_no_lista_codigos_que_ya_no_existen():
    sobran = sorted(codigos_del_contrato() - set(codigos_del_codigo()))
    assert not sobran, f"códigos del contrato que ningún motor da: {sobran}"
