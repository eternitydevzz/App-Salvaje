"""Hace la plantilla del CTA por código: plantilla_cta.py <CTA aprobado .jpg/.png> <salida .png>

Borra el titular y el texto de la izquierda de un CTA ya aprobado y deja el fondo, la persona y «GUÁRDALO».
Sobre ella, montar.py escribe el texto de cada ficha con 'cta_plantilla: si' (Fernando, 03-12-2026).
shortcut: las medidas (zona del texto, cuadrícula, hasta dónde llega la persona) son las del CTA de TOON
(salida/ig_DgcwI1ajfOo/6.jpg); para otro CTA hay que medirlas de nuevo y revisar el resultado ampliado.
"""
import sys
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view
import montar as m


def plantilla(a):
    # 1. fondo liso: ajuste suave (grado 2) con bloques de 16 px de zonas limpias
    B, pts = 16, []
    for y0, y1, x0, x1 in ((0, 96, 0, 1080), (96, 1140, 0, 48), (940, 1130, 0, 240), (96, 140, 400, 1080), (96, 360, 1040, 1080), (1150, 1180, 0, 700)):
        for y in range(y0, y1 - B + 1, B):
            for x in range(x0, x1 - B + 1, B):
                pts.append((x + B / 2, y + B / 2, np.median(a[y:y + B, x:x + B].reshape(-1, 3), 0)))
    esc = np.array([1, 1e3, 1e3, 1e6, 1e6, 1e6])
    X = np.array([[1, x, y, x * x, x * y, y * y] for x, y, _ in pts]) / esc
    coef = np.linalg.lstsq(X, np.array([c for *_, c in pts]), rcond=None)[0]
    yy, xx = np.mgrid[0:m.H, 0:m.W].astype(np.float32)
    liso = np.stack([np.ones_like(xx), xx / 1e3, yy / 1e3, xx * xx / 1e6, xx * yy / 1e6, yy * yy / 1e6], -1) @ coef
    # 2. la cuadrícula: rayas horizontales fila a fila (margen izquierdo) y verticales cada 33,6 px
    r = a[:, 24:40].mean(1) - liso[:, 24:40].mean(1); r -= np.median(r)
    perfil = (a[940:1120, 0:240] - liso[940:1120, 0:240]).mean(0)
    dv = np.minimum(perfil[[11, 12, 44, 45]].mean(0), 0)
    fondo = liso + r[:, None, :]
    for k in range(40):
        for x in (int(11.5 + k * 33.6), int(11.5 + k * 33.6) + 1):
            if x < m.W:
                fondo[:, x] += dv
    grid = fondo - liso
    # 3. qué se borra: letra negra o azul, y 14 px alrededor, solo en la zona del texto (la persona empieza después)
    R, G, Bc, br = a[..., 0], a[..., 1], a[..., 2], a.mean(2)
    txt = ((br < 150) & (np.abs(Bc - R) < 30)) | ((Bc > 200) & (R < 150) & (G < 190))
    lim = np.zeros(m.H, int); lim[302:585] = 600; lim[585:660] = 534; lim[660:860] = 470; lim[860:905] = 320
    zona = np.zeros_like(txt)
    for y in range(302, 905):
        zona[y, 40:lim[y]] = True
    borrar = sliding_window_view(np.pad(txt & zona, 14), (29, 29)).any((2, 3)) & zona
    # 4. relleno: fondo liso + el desvío real de alrededor (media de 61x61 con fondo libre) + la cuadrícula
    libre = (br > 215) & ~txt & ~borrar
    O = np.where(libre[..., None], a - grid - liso, 0)

    def caja(v, rr=30):
        c = np.cumsum(np.cumsum(np.pad(v, ((rr + 1, rr), (rr + 1, rr)) + ((0, 0),) * (v.ndim - 2)), 0), 1)
        return c[2 * rr + 1:, 2 * rr + 1:] - c[:-2 * rr - 1, 2 * rr + 1:] - c[2 * rr + 1:, :-2 * rr - 1] + c[:-2 * rr - 1, :-2 * rr - 1]

    Os = caja(O) / np.maximum(caja(libre.astype(np.float32)), 1)[..., None]
    # 5. se alisa (cada píxel borrado = media de sus 4 vecinos, 1500 veces): la media en cajas dejaba bloques más claros
    #    que se veían con un CTA de texto corto (ig_Df93VSmDn5-, 05-12-2026). Lo de fuera de lo borrado no se toca.
    R = a - grid
    R[borrar] = (liso + Os)[borrar]
    ys, xs = np.where(borrar); y0, y1, x0, x1 = ys.min() - 1, ys.max() + 2, xs.min() - 1, xs.max() + 2
    z, mk = R[y0:y1, x0:x1], borrar[y0:y1, x0:x1]
    for _ in range(1500):
        media = (np.roll(z, 1, 0) + np.roll(z, -1, 0) + np.roll(z, 1, 1) + np.roll(z, -1, 1)) / 4
        z[mk] = media[mk]
    b = a.copy(); b[borrar] = (R + grid)[borrar]
    return b


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(__doc__); sys.exit(64)
    m.guardar(plantilla(m.leer(sys.argv[1])), sys.argv[2])
    print(f"Plantilla del CTA: {sys.argv[2]} (revísala ampliada antes de usarla)")
