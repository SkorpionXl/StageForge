"""Safety notice (SPEC chapter 11). Shown once on first start, reused later
in the export dialog and the parts list header."""

import FreeCAD as App

translate = App.Qt.translate

PARAMS = "User parameter:BaseApp/Preferences/Mod/StageWB"
SHOWN_KEY = "SafetyNoticeShown"


def long_notice():
    return translate(
        "StageWB",
        "This workbench does not perform any structural or load calculations.\n\n"
        "Weights are guide values for planning only. Catalogue data marked as "
        "unverified has not been checked against the manufacturer's documents.\n\n"
        "Every structure needs the manufacturer's data and load tables and must be "
        "checked by a competent person.\n\n"
        "This software is provided without any warranty (LGPL-2.1-or-later).",
    )


def short_notice():
    return translate(
        "StageWB",
        "No structural calculation. Weights are guide values. "
        "Check every structure with the manufacturer's load tables.",
    )


def show_notice_once():
    """Show the safety notice the first time the workbench is activated."""
    params = App.ParamGet(PARAMS)
    if params.GetBool(SHOWN_KEY, False):
        return
    from PySide import QtWidgets

    import FreeCADGui as Gui

    QtWidgets.QMessageBox.information(
        Gui.getMainWindow(), translate("StageWB", "Stage workbench – safety"), long_notice()
    )
    params.SetBool(SHOWN_KEY, True)
