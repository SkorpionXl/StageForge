"""Tests for straight truss geometry (no FreeCAD needed)."""

import math

import pytest

from freecad.StageWB.catalog import load_all
from freecad.StageWB.geometry.truss import (
    chord_positions,
    faces,
    rolled,
    roll_step_deg,
    straight_tubes,
)


@pytest.fixture(scope="module")
def profiles():
    return {k: dict(c.profile) for k, c in load_all().trusses.items()}


def _bounds(tubes):
    """Outer bounding box (min, max) per axis, including tube radius."""
    lo = [math.inf] * 3
    hi = [-math.inf] * 3
    for t in tubes:
        r = t.diameter / 2
        for p in (t.start, t.end):
            for i in range(3):
                pad = 0 if i == 0 else r  # tubes end flat at x
                lo[i] = min(lo[i], p[i] - pad)
                hi[i] = max(hi[i], p[i] + pad)
    return lo, hi


@pytest.mark.parametrize("system,chords", [("F31", 1), ("F32", 2), ("F33", 3), ("F34", 4)])
def test_chord_count_matches_catalogue(profiles, system, chords):
    assert len(chord_positions(profiles[system])) == chords == profiles[system]["chords"]


@pytest.mark.parametrize("system", ["F32", "F33", "F34"])
def test_adjacent_chords_are_spacing_apart(profiles, system):
    p = profiles[system]
    pos = chord_positions(p)
    for a, b in faces(p):
        assert math.dist(pos[a], pos[b]) == pytest.approx(p["chord_spacing_mm"])


def test_triangle_centroid_on_axis(profiles):
    pos = chord_positions(profiles["F33"])
    assert sum(y for y, _ in pos) == pytest.approx(0)
    assert sum(z for _, z in pos) == pytest.approx(0)


@pytest.mark.parametrize("system", ["F31", "F32", "F33", "F34"])
def test_chords_run_full_length(profiles, system):
    chords = [t for t in straight_tubes(profiles[system], 2000) if t.role == "chord"]
    assert all(t.start[0] == 0 and t.end[0] == 2000 for t in chords)


@pytest.mark.parametrize("system", ["F32", "F34"])
def test_outer_size_matches_catalogue(profiles, system):
    p = profiles[system]
    lo, hi = _bounds(straight_tubes(p, 2000))
    assert hi[0] - lo[0] == pytest.approx(2000)
    if system == "F34":
        assert hi[1] - lo[1] == pytest.approx(p["outer_mm"])
    assert hi[2] - lo[2] == pytest.approx(p["outer_mm"])


def test_triangle_outer_size(profiles):
    p = profiles["F33"]
    lo, hi = _bounds(straight_tubes(p, 1000))
    assert hi[1] - lo[1] == pytest.approx(p["outer_mm"])
    # catalogue rounds the height to full mm
    assert hi[2] - lo[2] == pytest.approx(p["outer_height_mm"], abs=1.5)


def test_braces_stay_inside_section(profiles):
    p = profiles["F34"]
    half = p["chord_spacing_mm"] / 2 + 1e-9
    for t in straight_tubes(p, 3000):
        if t.role == "brace":
            for pt in (t.start, t.end):
                assert 0 < pt[0] < 3000
                assert abs(pt[1]) <= half and abs(pt[2]) <= half


def test_single_tube_has_no_braces(profiles):
    tubes = straight_tubes(profiles["F31"], 1000)
    assert [t.role for t in tubes] == ["chord"]


def test_shortest_parts_still_work(profiles):
    for p in profiles.values():
        assert straight_tubes(p, 170)


def test_roll_90_turns_ladder_flat(profiles):
    tubes = straight_tubes(profiles["F32"], 1000)
    lo, hi = _bounds(rolled(tubes, 90))
    assert hi[1] - lo[1] == pytest.approx(profiles["F32"]["outer_mm"])
    assert hi[2] - lo[2] == pytest.approx(profiles["F32"]["chord_diameter_mm"])


def test_roll_keeps_length_and_axis(profiles):
    tubes = straight_tubes(profiles["F33"], 1000)
    for a, b in zip(tubes, rolled(tubes, 120)):
        assert a.length == pytest.approx(b.length)
        assert a.start[0] == b.start[0]


def test_roll_steps(profiles):
    assert roll_step_deg(profiles["F33"]) == 120
    assert roll_step_deg(profiles["F34"]) == 90


@pytest.mark.parametrize(
    "profile,length",
    [
        ({"type": "banana", "chord_spacing_mm": 240, "chord_diameter_mm": 50}, 1000),
        ({"type": "square", "chord_spacing_mm": 0, "chord_diameter_mm": 50}, 1000),
        ({"type": "square", "chord_spacing_mm": 240, "chord_diameter_mm": 50}, 0),
        ({"type": "square", "chord_spacing_mm": 240, "chord_diameter_mm": None}, 1000),
    ],
)
def test_bad_input_raises(profile, length):
    with pytest.raises(ValueError):
        straight_tubes(profile, length)
