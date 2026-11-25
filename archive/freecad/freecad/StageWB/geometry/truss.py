"""Geometry of straight truss sections, as plain tube segments. No FreeCAD.

Local coordinate system of a straight section (mm):
- X runs along the truss, from x = 0 to x = length.
- The cross-section is centred on the X axis (Y/Z = 0 is the middle).
- Ladder (F32): chords one above the other (Z), like an I-beam.
- Triangle (F33): two chords at the bottom, apex up, centroid on the X axis.
- Square (F34): chords at the corners of a square.

What comes from data/: chord spacing and chord/brace diameters.
What is schematic (not manufacturer data): the lacing. Diagonals run in a
45° zigzag on each face and every end gets a frame of straight braces.
Real brace positions are not in the catalogue yet, so they are not claimed.
Tubes are solid cylinders; wall thickness is ignored for display.
"""

import math
from dataclasses import dataclass

PROFILE_TYPES = ("tube", "ladder", "triangle", "square")


@dataclass(frozen=True)
class Tube:
    """A straight tube from ``start`` to ``end`` (x, y, z in mm)."""

    start: tuple[float, float, float]
    end: tuple[float, float, float]
    diameter: float
    role: str  # "chord" or "brace"

    @property
    def length(self) -> float:
        return math.dist(self.start, self.end)


def chord_positions(profile):
    """(y, z) of every chord in the cross-section, ordered around the profile."""
    kind = profile.get("type")
    s = profile.get("chord_spacing_mm")
    if kind not in PROFILE_TYPES:
        raise ValueError(f"unknown profile type {kind!r}")
    if kind == "tube":
        return [(0.0, 0.0)]
    if not s or s <= 0:
        raise ValueError(f"profile {kind!r} needs chord_spacing_mm > 0")
    h = s / 2
    if kind == "ladder":
        return [(0.0, h), (0.0, -h)]
    if kind == "triangle":
        height = s * math.sin(math.radians(60))
        return [(-h, -height / 3), (h, -height / 3), (0.0, 2 * height / 3)]
    # square, counter-clockwise from bottom left
    return [(-h, -h), (h, -h), (h, h), (-h, h)]


def faces(profile):
    """Pairs of chord indices that span a braced face."""
    n = len(chord_positions(profile))
    if n == 1:
        return []
    if n == 2:
        return [(0, 1)]
    return [(i, (i + 1) % n) for i in range(n)]


def roll_step_deg(profile):
    """Allowed roll step around the truss axis (SPEC 4.1)."""
    return 120 if profile.get("type") == "triangle" else 90


def rolled(tubes, roll_deg):
    """Tubes rotated by ``roll_deg`` around the truss axis (X)."""
    if not roll_deg:
        return list(tubes)
    a = math.radians(roll_deg)
    c, s = math.cos(a), math.sin(a)

    def rot(p):
        x, y, z = p
        return (x, y * c - z * s, y * s + z * c)

    return [Tube(rot(t.start), rot(t.end), t.diameter, t.role) for t in tubes]


def straight_tubes(profile, length_mm):
    """All tubes of a straight section of ``length_mm``."""
    if not length_mm or length_mm <= 0:
        raise ValueError("length_mm must be > 0")
    chord_d = profile.get("chord_diameter_mm")
    if not chord_d or chord_d <= 0:
        raise ValueError("profile needs chord_diameter_mm > 0")

    chords = chord_positions(profile)
    L = float(length_mm)
    tubes = [Tube((0.0, y, z), (L, y, z), chord_d, "chord") for y, z in chords]

    brace_d = profile.get("brace_diameter_mm")
    if not brace_d or len(chords) < 2:
        return tubes

    # Braces start one chord diameter in from each end (schematic).
    x0, x1 = chord_d, L - chord_d
    if x1 <= x0:
        return tubes

    for a, b in faces(profile):
        (ya, za), (yb, zb) = chords[a], chords[b]
        spacing = math.hypot(yb - ya, zb - za)
        # end frames
        for x in (x0, x1):
            tubes.append(Tube((x, ya, za), (x, yb, zb), brace_d, "brace"))
        # 45° zigzag: one diagonal per chord spacing, at least one
        n = max(1, round((x1 - x0) / spacing))
        step = (x1 - x0) / n
        for i in range(n):
            xs, xe = x0 + i * step, x0 + (i + 1) * step
            if i % 2 == 0:
                tubes.append(Tube((xs, ya, za), (xe, yb, zb), brace_d, "brace"))
            else:
                tubes.append(Tube((xs, yb, zb), (xe, ya, za), brace_d, "brace"))
    return tubes
