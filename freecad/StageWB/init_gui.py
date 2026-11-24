"""Registers the Stage workbench in FreeCAD.

FreeCAD imports this module at startup for every namespaced addon.
Only light imports here (CLAUDE.md rule 6): commands, pymvr, numpy etc. are
imported inside Initialize() or inside the command itself.
"""

import FreeCAD as App
import FreeCADGui as Gui

from freecad.StageWB import icon_path

translate = App.Qt.translate
QT_TRANSLATE_NOOP = App.Qt.QT_TRANSLATE_NOOP


class StageWorkbench(Gui.Workbench):
    """Workbench for planning trusses, platforms and fixtures."""

    MenuText = translate("Workbench", "Stage")
    ToolTip = translate(
        "Workbench",
        "Plan trusses, stage platforms and fixtures and export MVR for grandMA3",
    )
    Icon = icon_path("StageWB.svg")

    def Initialize(self):
        """Called once, the first time the workbench is activated."""
        # Commands (Truss, Platform, Fixture, Export MVR, Parts list) are
        # registered here in later stages.
        App.Console.PrintLog("Stage workbench initialized\n")

    def Activated(self):
        pass

    def Deactivated(self):
        pass

    def GetClassName(self):
        return "Gui::PythonWorkbench"


Gui.addWorkbench(StageWorkbench())
