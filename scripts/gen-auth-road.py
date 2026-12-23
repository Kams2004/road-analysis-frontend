#!/usr/bin/env python3
"""Draws the winding road of the sign-in pages (public/auth-road.svg) and prints where its three
position pins stand, for components/auth-shell.tsx (RINGS).

The road is a strip laid on the ground and seen from a camera above and behind it, so its width, its
kerbs, its side and its centre dashes all shrink with the distance by the same rule. Its middle line is
given as points of the picture (WAY), put back on the ground, then joined by a smooth curve.
Everything is a vector shape: nothing to cut out, sharp at any size.

    python3 scripts/gen-auth-road.py            # writes public/auth-road.svg
"""
import math
import os

SIZE = 620                      # the picture's square, in px (the card draws it at this size)
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "auth-road.svg")

# ── Camera
CAM = (0.0, 9.0, -8.0)          # x, height, z
LOOK = (0.0, 0.0, 6.5)          # the ground point it looks at
FOCAL = 600.0
CENTRE = (300.0, 330.0)         # where LOOK lands in the picture

# ── Road
# Its middle line, in px of the picture, from the front (below the picture's edge) to the far end.
WAY = [(150, 720), (262, 566), (378, 456), (462, 372), (452, 318), (330, 292), (170, 282), (82, 262),
       (118, 226), (250, 204), (392, 182), (452, 156), (420, 128), (330, 112), (252, 100), (228, 84),
       (262, 66), (322, 54), (372, 40)]
HALF = 2.9                      # half width on the ground, in front
HALF_FAR = 2.0                  # … and at the far end (the far bends would close up otherwise)
KERB = 0.13                     # kerb, as a part of the half width
THICK = 0.6                     # the slab's side
DASH, GAP = 1.5, 2.1            # centre line, on the ground


def _norm(v):
    n = math.sqrt(sum(c * c for c in v))
    return tuple(c / n for c in v)


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


FWD = _norm(tuple(LOOK[i] - CAM[i] for i in range(3)))
RIGHT = _norm(_cross((0.0, 1.0, 0.0), FWD))
UP = _cross(FWD, RIGHT)


def project(x, y, z):
    d = (x - CAM[0], y - CAM[1], z - CAM[2])
    depth = sum(d[i] * FWD[i] for i in range(3))
    px = CENTRE[0] + FOCAL * sum(d[i] * RIGHT[i] for i in range(3)) / depth
    py = CENTRE[1] - FOCAL * sum(d[i] * UP[i] for i in range(3)) / depth
    return px, py, FOCAL / depth


def to_ground(px, py):
    """The ground point seen at a point of the picture."""
    a, b = (px - CENTRE[0]) / FOCAL, -(py - CENTRE[1]) / FOCAL
    d = tuple(RIGHT[i] * a + UP[i] * b + FWD[i] for i in range(3))
    t = -CAM[1] / d[1]
    return CAM[0] + d[0] * t, CAM[2] + d[2] * t


def middle_line():
    """The middle line on the ground: a smooth curve through WAY, as points evenly spread in the picture,
    each with its distance along the road."""
    pts = [WAY[0]] + WAY + [WAY[-1]]
    screen = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
        for k in range(24):
            t = k / 24
            screen.append(tuple(
                0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
                       + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in range(2)))
    screen.append(WAY[-1])
    ground = [to_ground(*p) for p in screen]
    out, s = [], 0.0
    for i, g in enumerate(ground):
        if i:
            s += math.hypot(g[0] - ground[i - 1][0], g[1] - ground[i - 1][1])
        out.append((g[0], g[1], s))
    return out


LINE = middle_line()
LENGTH = LINE[-1][2]


def _frame(i):
    """Point i of the middle line, the unit vector to its right, and the half width there."""
    a, b = LINE[max(i - 1, 0)], LINE[min(i + 1, len(LINE) - 1)]
    tx, tz = b[0] - a[0], b[1] - a[1]
    n = math.hypot(tx, tz)
    x, z, s = LINE[i]
    return x, z, tz / n, -tx / n, HALF + (HALF_FAR - HALF) * s / LENGTH


def strip(side_a, side_b, y_a=0.0, y_b=0.0, s_from=0.0, s_to=None):
    """Closed outline between two lines that run along the road; `side` is a part of the half width
    (-1 the left edge, 1 the right one)."""
    s_to = LENGTH if s_to is None else s_to
    a, b = [], []
    for i in range(len(LINE)):
        if not s_from <= LINE[i][2] <= s_to:
            continue
        x, z, nx, nz, half = _frame(i)
        a.append(project(x + nx * side_a * half, y_a, z + nz * side_a * half)[:2])
        b.append(project(x + nx * side_b * half, y_b, z + nz * side_b * half)[:2])
    if len(a) < 2:
        return ""
    return "M" + "L".join(f"{px:.1f} {py:.1f}" for px, py in a + b[::-1]) + "Z"


def dashes():
    out, s = [], 0.6
    while s < LENGTH - DASH:
        out.append(strip(-0.04, 0.04, s_from=s, s_to=s + DASH))
        s += DASH + GAP
    return "".join(out)


def pin(way_index, side, height):
    """A position pin standing beside the road at a point of WAY; `height` in px."""
    i = min(range(len(LINE)), key=lambda k: math.hypot(*(a - b for a, b in zip(project(LINE[k][0], 0, LINE[k][1])[:2], WAY[way_index]))))
    x, z, nx, nz, half = _frame(i)
    px, py, _ = project(x + nx * side * half, 0.0, z + nz * side * half)
    h = height
    r = h * 0.36                                    # head radius
    cy = py - h + r
    body = (f"M{px:.1f} {py:.1f}"
            f"C{px - r * 0.42:.1f} {py - h * 0.30:.1f} {px - r:.1f} {cy + r * 0.72:.1f} {px - r:.1f} {cy:.1f}"
            f"A{r:.1f} {r:.1f} 0 1 1 {px + r:.1f} {cy:.1f}"
            f"C{px + r:.1f} {cy + r * 0.72:.1f} {px + r * 0.42:.1f} {py - h * 0.30:.1f} {px:.1f} {py:.1f}Z")
    blur = "soft" if h > 60 else "softSmall"
    shadow = f'<ellipse cx="{px + r * 0.45:.1f}" cy="{py:.1f}" rx="{r * 0.95:.1f}" ry="{r * 0.26:.1f}" fill="#000" opacity=".4" filter="url(#{blur})"/>'
    shape = (f'<path d="{body}" fill="url(#pin)"/>'
             f'<path d="{body}" fill="url(#pinShade)"/>'
             f'<circle cx="{px:.1f}" cy="{cy:.1f}" r="{r * 0.58:.1f}" fill="#8E1F17" opacity=".5"/>'
             f'<circle cx="{px:.1f}" cy="{cy + r * 0.05:.1f}" r="{r * 0.5:.1f}" fill="url(#hole)"/>'
             f'<ellipse cx="{px - r * 0.38:.1f}" cy="{cy - r * 0.5:.1f}" rx="{r * 0.3:.1f}" ry="{r * 0.15:.1f}" fill="#fff" opacity=".45" transform="rotate(-35 {px - r * 0.38:.1f} {cy - r * 0.5:.1f})"/>')
    return shadow, shape, (px, py)


def main():
    # the three pins: one large on the first bend, two small in the distance
    pins = [pin(4, 0.42, 112), pin(15, -1.0, 46), pin(17, -1.0, 34)]
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {SIZE} {SIZE}" width="{SIZE}" height="{SIZE}">
<defs>
<linearGradient id="asphalt" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="{SIZE}"><stop offset="0" stop-color="#4B4E57"/><stop offset=".4" stop-color="#383A42"/><stop offset="1" stop-color="#202227"/></linearGradient>
<linearGradient id="kerb" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="{SIZE}"><stop offset="0" stop-color="#F6F7F9"/><stop offset="1" stop-color="#CDD2D9"/></linearGradient>
<linearGradient id="side" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="{SIZE}"><stop offset="0" stop-color="#B4BAC3"/><stop offset="1" stop-color="#7A818D"/></linearGradient>
<linearGradient id="pin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF9A4A"/><stop offset=".38" stop-color="#F0452F"/><stop offset="1" stop-color="#B3231B"/></linearGradient>
<linearGradient id="pinShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
<radialGradient id="hole" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#D9DEE6"/></radialGradient>
<filter id="soft" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="softSmall" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="1.2"/></filter>
</defs>
<path d="{strip(-1, -1, 0, -THICK)}{strip(1, 1, 0, -THICK)}" fill="url(#side)"/>
<path d="{strip(-1, 1)}" fill="url(#kerb)"/>
<path d="{strip(-1 + KERB, 1 - KERB)}" fill="url(#asphalt)"/>
<path d="{dashes()}" fill="#fff"/>
{"".join(p[0] for p in pins)}
{"".join(p[1] for p in pins)}
</svg>
'''
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(svg)
    for _, _, (px, py) in pins:
        print(f"pin base: left {px / SIZE * 100:.1f}%  top {py / SIZE * 100:.1f}%")


if __name__ == "__main__":
    main()
