"""Runs inside freecadcmd (no GUI). Called by tests/test_freecad_integration.py.

Prints "CHECK_OK" at the end if every check passed, otherwise raises.
"""

import os
import sys
import tempfile

import FreeCAD as App

from freecad.StageWB.catalog import get_catalogs
from freecad.StageWB.objects.truss import is_stage_truss, make_truss


def close(a, b, tol=0.5):
    return abs(a - b) <= tol


def main():
    cats = get_catalogs()
    doc = App.newDocument("TrussCheck")
    made = {}
    for system, cat in cats.trusses.items():
        part = max(cat.parts_of_kind("straight"), key=lambda p: p.get("length_mm"))
        obj = make_truss(doc, part.id, App.Placement(App.Vector(0, len(made) * 1000, 0), App.Rotation()))
        made[system] = (obj, part)
    doc.recompute()

    for system, (obj, part) in made.items():
        profile = cats.trusses[system].profile
        assert obj.Shape.isValid(), system
        bb = obj.Shape.BoundBox
        assert close(bb.XLength, part.get("length_mm")), (system, bb.XLength)
        assert close(obj.Length.Value, part.get("length_mm")), system
        assert obj.System == system
        assert obj.Verified is False
        if profile["type"] == "square":
            assert close(bb.YLength, profile["outer_mm"]) and close(bb.ZLength, profile["outer_mm"])
        assert len(obj.MvrUuid) == 36, system
        assert obj.Placement.Base.y == list(made).index(system) * 1000, "placement lost"

    # roll: F34 ladder by 90° swaps nothing visible, so test F32 (ladder)
    f32 = made["F32"][0]
    assert f32.getEnumerationsOfProperty("Roll") == ["0°", "90°", "180°", "270°"]
    assert made["F33"][0].getEnumerationsOfProperty("Roll") == ["0°", "120°", "240°"]
    z_before = f32.Shape.BoundBox.ZLength
    f32.Roll = "90°"
    doc.recompute()
    assert close(f32.Shape.BoundBox.YLength, z_before), "roll did not rotate the shape"

    # changing CatalogId rebuilds the part
    f34 = made["F34"][0]
    short = min(cats.trusses["F34"].parts_of_kind("straight"), key=lambda p: p.get("length_mm"))
    f34.CatalogId = short.id
    doc.recompute()
    assert close(f34.Shape.BoundBox.XLength, short.get("length_mm"))

    # save, reopen: UUID, roll and type survive
    uuids = {o.Name: o.MvrUuid for o, _ in made.values()}
    f32_name = f32.Name
    path = os.path.join(tempfile.mkdtemp(), "truss_check.FCStd")
    doc.saveAs(path)
    App.closeDocument(doc.Name)
    doc = App.openDocument(path)
    doc.recompute()
    trusses = [o for o in doc.Objects if is_stage_truss(o)]
    assert len(trusses) == 4, len(trusses)
    assert {o.Name: o.MvrUuid for o in trusses} == uuids, "UUID changed after reopen"
    assert doc.getObject(f32_name).Roll == "90°"
    assert all(o.Shape.isValid() for o in trusses)

    # unknown id must not crash
    bad = make_truss(doc, "F34200")
    bad.CatalogId = "NOPE"
    doc.recompute()

    print("CHECK_OK")


try:
    main()
except Exception:
    import traceback

    traceback.print_exc(file=sys.stdout)
    print("CHECK_FAILED")
