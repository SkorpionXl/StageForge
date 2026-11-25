"""Runs inside the FreeCAD GUI with QT_QPA_PLATFORM=offscreen.

The GUI does not print to stdout, so results go to the file in
$STAGEWB_RESULT. Writes "CHECK_OK" if every check passed.
"""

import os
import traceback

import FreeCAD as App
import FreeCADGui as Gui

PARAMS = "User parameter:BaseApp/Preferences/Mod/StageWB"
out = open(os.environ["STAGEWB_RESULT"], "w", encoding="utf-8")


def log(msg):
    out.write(msg + "\n")
    out.flush()


def main():
    from PySide import QtWidgets

    params = App.ParamGet(PARAMS)
    old_shown = params.GetBool("SafetyNoticeShown", False)
    old_system = params.GetString("LastTrussSystem", "")
    old_part = params.GetString("LastTrussPart", "")
    try:
        # safety notice: shown once, then remembered
        from freecad.StageWB import safety

        calls = []
        original = QtWidgets.QMessageBox.information
        QtWidgets.QMessageBox.information = lambda *a, **k: calls.append(a)
        try:
            params.SetBool("SafetyNoticeShown", False)
            assert "StageWorkbench" in Gui.listWorkbenches()
            Gui.activateWorkbench("StageWorkbench")
            safety.show_notice_once()
        finally:
            QtWidgets.QMessageBox.information = original
        assert len(calls) == 1, f"notice shown {len(calls)} times"
        assert params.GetBool("SafetyNoticeShown", False)

        # command and toolbar
        assert "Stage_InsertTruss" in Gui.listCommands()
        toolbars = [tb.windowTitle() for tb in Gui.getMainWindow().findChildren(QtWidgets.QToolBar)]
        assert "Stage" in toolbars, toolbars

        # task panel inserts an F33 truss
        from freecad.StageWB.commands.insert_truss import TrussTaskPanel

        doc = App.newDocument("PanelCheck")
        panel = TrussTaskPanel()
        Gui.Control.showDialog(panel)
        panel.system.setCurrentIndex(panel.system.findData("F33"))
        assert panel.roll.count() == 3, "F33 must have 3 roll steps"
        part_id = panel.part.itemData(panel.part.count() - 1)
        panel.part.setCurrentIndex(panel.part.count() - 1)
        assert "⚠" in panel.info.text(), "unverified warning missing"
        panel.roll.setCurrentIndex(1)
        panel.yaw.setCurrentIndex(1)
        panel.xyz[0].setValue(1000)
        panel.xyz[2].setValue(5000)
        panel.mvr_position.setText("Front truss")
        assert panel.accept()
        assert not Gui.Control.activeDialog(), "dialog still open"

        objs = doc.Objects
        assert len(objs) == 1, objs
        obj = objs[0]
        assert obj.CatalogId == part_id and obj.Label == part_id
        assert obj.Roll == "120°"
        assert obj.MvrPosition == "Front truss"
        assert obj.Placement.Base == App.Vector(1000, 0, 5000)
        assert abs(obj.Placement.Rotation.Angle - 3.14159265 / 2) < 1e-6
        assert obj.Shape.isValid()
        assert obj.ViewObject.Proxy.getIcon().endswith("StageTruss.svg")

        # undo removes it again
        doc.undo()
        assert len(doc.Objects) == 0, "undo did not remove the truss"
        log("CHECK_OK")
    finally:
        params.SetBool("SafetyNoticeShown", old_shown)
        params.SetString("LastTrussSystem", old_system)
        params.SetString("LastTrussPart", old_part)


try:
    main()
except Exception:
    log(traceback.format_exc())
    log("CHECK_FAILED")
finally:
    out.close()
    os._exit(0)
