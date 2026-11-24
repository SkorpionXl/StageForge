"""Runs the scripts in tests/freecad/ inside real FreeCAD.

Skipped if FreeCAD is not found. Set STAGEWB_FREECAD to the FreeCAD AppImage
or to a freecadcmd binary; default is Ben's AppImage path from CLAUDE.md.
"""

import os
import pathlib
import subprocess

import pytest

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parent
DEFAULT = pathlib.Path.home() / "Programme" / "FreeCAD_1.1.4-Linux-x86_64-py311.AppImage"
FREECAD = pathlib.Path(os.environ.get("STAGEWB_FREECAD", DEFAULT))


def _command(script):
    if FREECAD.name.endswith(".AppImage"):
        return [str(FREECAD), "freecadcmd", str(script)]
    return [str(FREECAD), str(script)]


@pytest.mark.skipif(not FREECAD.exists(), reason=f"FreeCAD not found at {FREECAD}")
@pytest.mark.parametrize("script", sorted((HERE / "freecad").glob("check_*.py")), ids=lambda p: p.stem)
def test_inside_freecad(script, tmp_path):
    env = dict(os.environ)
    # make freecad.StageWB importable from this checkout even without the Mod link
    env["PYTHONPATH"] = str(REPO) + os.pathsep + env.get("PYTHONPATH", "")
    result = subprocess.run(
        _command(script), cwd=tmp_path, env=env, capture_output=True, text=True, timeout=300
    )
    out = result.stdout + result.stderr
    assert "CHECK_OK" in out, out[-4000:]
