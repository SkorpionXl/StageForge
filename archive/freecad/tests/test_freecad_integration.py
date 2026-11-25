"""Runs the scripts in tests/freecad/ inside real FreeCAD.

- check_*.py    run in freecadcmd (no GUI), result on stdout
- guicheck_*.py run in the FreeCAD GUI with an offscreen display,
                result in the file $STAGEWB_RESULT

Skipped if FreeCAD is not found. Set STAGEWB_FREECAD to the FreeCAD AppImage;
default is Ben's AppImage path from CLAUDE.md.
"""

import os
import pathlib
import subprocess

import pytest

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parent
DEFAULT = pathlib.Path.home() / "Programme" / "FreeCAD_1.1.4-Linux-x86_64-py311.AppImage"
FREECAD = pathlib.Path(os.environ.get("STAGEWB_FREECAD", DEFAULT))

needs_freecad = pytest.mark.skipif(not FREECAD.exists(), reason=f"FreeCAD not found at {FREECAD}")


def _env():
    env = dict(os.environ)
    # make freecad.StageWB importable from this checkout even without the Mod link
    env["PYTHONPATH"] = str(REPO) + os.pathsep + env.get("PYTHONPATH", "")
    return env


@needs_freecad
@pytest.mark.parametrize("script", sorted((HERE / "freecad").glob("check_*.py")), ids=lambda p: p.stem)
def test_freecadcmd(script, tmp_path):
    result = subprocess.run(
        [str(FREECAD), "freecadcmd", str(script)],
        cwd=tmp_path, env=_env(), capture_output=True, text=True, timeout=300,
    )
    out = result.stdout + result.stderr
    assert "CHECK_OK" in out, out[-4000:]


@needs_freecad
@pytest.mark.parametrize("script", sorted((HERE / "freecad").glob("guicheck_*.py")), ids=lambda p: p.stem)
def test_freecad_gui(script, tmp_path):
    result_file = tmp_path / "result.txt"
    env = _env()
    env["QT_QPA_PLATFORM"] = "offscreen"
    env["STAGEWB_RESULT"] = str(result_file)
    proc = subprocess.run(
        [str(FREECAD), "FreeCAD", str(script)],
        cwd=tmp_path, env=env, capture_output=True, text=True, timeout=300,
    )
    text = result_file.read_text(encoding="utf-8") if result_file.exists() else ""
    assert "CHECK_OK" in text, text or (proc.stdout + proc.stderr)[-4000:]
