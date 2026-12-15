# Drafting-paper background (copied look of the reference reel): fine grid, major lines, edge rulers
# with numbers, and two big protractor arcs. Returns inline SVG strings; motion is added in build.py.
import math

def paper_svg(W=1080, H=2520):
    o = [f'<svg id="bg-paper" xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">']
    for x in range(0, W + 1, 30):
        o.append(f'<line x1="{x}" y1="0" x2="{x}" y2="{H}" stroke="rgba(0,0,0,.045)" stroke-width="1.5"/>')
    for y in range(0, H + 1, 30):
        o.append(f'<line x1="0" y1="{y}" x2="{W}" y2="{y}" stroke="rgba(0,0,0,.045)" stroke-width="1.5"/>')
    for x in (60, 330, 540, 810, 1020):
        o.append(f'<line x1="{x}" y1="0" x2="{x}" y2="{H}" stroke="rgba(0,0,0,.11)" stroke-width="2"/>')
    for y in range(0, H + 1, 300):
        o.append(f'<line x1="0" y1="{y}" x2="{W}" y2="{y}" stroke="rgba(0,0,0,.11)" stroke-width="2"/>')
    # edge rulers: tick every 12 px, long tick every 60 px (one unit), number every 5 units
    for i, y in enumerate(range(0, H + 1, 12)):
        long_ = i % 5 == 0
        L = 22 if long_ else 10
        for x0, d in ((0, 1), (W, -1)):
            o.append(f'<line x1="{x0}" y1="{y}" x2="{x0 + d * L}" y2="{y}" stroke="rgba(0,0,0,.28)" stroke-width="2"/>')
        if i % 25 == 0 and i:
            n = i // 5
            o.append(f'<text x="30" y="{y + 7}" font-family="JetBrains Mono, monospace" font-size="20" fill="rgba(0,0,0,.38)">{n}</text>')
            o.append(f'<text x="{W - 30}" y="{y + 7}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="20" fill="rgba(0,0,0,.38)">{n}</text>')
    o.append('</svg>')
    return "".join(o)

def arc_svg(aid, r, label, a0=0, a1=360):
    """A full protractor circle of radius r (svg box 2r+120), ticks every 2 deg, long + label every 10 deg."""
    S = 2 * r + 120
    c = S / 2
    o = [f'<svg id="{aid}" xmlns="http://www.w3.org/2000/svg" width="{S:.0f}" height="{S:.0f}" viewBox="0 0 {S:.0f} {S:.0f}">',
         f'<circle cx="{c}" cy="{c}" r="{r}" fill="none" stroke="rgba(0,0,0,.30)" stroke-width="2.5"/>',
         f'<circle cx="{c}" cy="{c}" r="{r - 150}" fill="none" stroke="rgba(0,0,0,.10)" stroke-width="2" stroke-dasharray="10 12"/>']
    for d in range(a0, a1, 2):
        a = math.radians(d)
        L = 26 if d % 10 == 0 else 12
        x1, y1 = c + r * math.cos(a), c + r * math.sin(a)
        x2, y2 = c + (r - L) * math.cos(a), c + (r - L) * math.sin(a)
        o.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="rgba(0,0,0,.30)" stroke-width="2"/>')
        if d % 30 == 0:
            tx, ty = c + (r - 52) * math.cos(a), c + (r - 52) * math.sin(a)
            o.append(f'<text x="{tx:.1f}" y="{ty + 6:.1f}" text-anchor="middle" font-family="JetBrains Mono, monospace" '
                     f'font-size="18" fill="rgba(0,0,0,.32)">{d}°</text>')
    lx, ly = c + (r + 30) * math.cos(math.radians(40)), c + (r + 30) * math.sin(math.radians(40))
    o.append(f'<text x="{lx:.1f}" y="{ly:.1f}" font-family="JetBrains Mono, monospace" font-size="22" fill="rgba(0,0,0,.4)">{label}</text>')
    o.append('</svg>')
    return "".join(o), S
