"""Command "Truss": insert a straight truss section via a task panel."""

import FreeCAD as App
import FreeCADGui as Gui

from freecad.StageWB import icon_path

translate = App.Qt.translate
QT_TRANSLATE_NOOP = App.Qt.QT_TRANSLATE_NOOP

COMMAND = "Stage_InsertTruss"
PARAMS = "User parameter:BaseApp/Preferences/Mod/StageWB"


def _part_label(part):
    length_m = part.get("length_mm") / 1000
    if part.weight_kg is None:
        weight = translate("StageWB", "weight unknown")
    else:
        weight = f"{part.weight_kg:g} kg"
    return f"{length_m:g} m  –  {part.id}  –  {weight}"


class TrussTaskPanel:
    """Task panel: system → length → position → OK inserts the truss."""

    def __init__(self):
        from PySide import QtCore, QtWidgets

        from freecad.StageWB.catalog import get_catalogs
        from freecad.StageWB.geometry.truss import roll_step_deg
        from freecad.StageWB.safety import short_notice

        self._roll_step = roll_step_deg
        self.catalogs = get_catalogs()
        self.params = App.ParamGet(PARAMS)

        self.form = QtWidgets.QWidget()
        self.form.setWindowTitle(translate("StageWB", "Insert truss"))
        self.form.setWindowIcon(_qicon("StageTruss.svg"))
        layout = QtWidgets.QFormLayout(self.form)

        self.system = QtWidgets.QComboBox()
        for key in sorted(self.catalogs.trusses):
            cat = self.catalogs.trusses[key]
            self.system.addItem(f"{cat.manufacturer} {key}", key)
            self.system.setItemData(self.system.count() - 1, cat.description, QtCore.Qt.ToolTipRole)
        layout.addRow(translate("StageWB", "System"), self.system)

        self.part = QtWidgets.QComboBox()
        layout.addRow(translate("StageWB", "Length"), self.part)

        self.info = QtWidgets.QLabel()
        self.info.setWordWrap(True)
        layout.addRow(self.info)

        self.roll = QtWidgets.QComboBox()
        layout.addRow(translate("StageWB", "Roll"), self.roll)

        self.yaw = QtWidgets.QComboBox()
        for deg in (0, 90, 180, 270):
            self.yaw.addItem(f"{deg}°", deg)
        self.yaw.setToolTip(translate("StageWB", "Direction in plan view (rotation around Z)"))
        layout.addRow(translate("StageWB", "Direction"), self.yaw)

        self.xyz = []
        for axis in ("X", "Y", "Z"):
            box = QtWidgets.QDoubleSpinBox()
            box.setRange(-1e6, 1e6)
            box.setDecimals(0)
            box.setSingleStep(100)
            box.setSuffix(" mm")
            layout.addRow(axis, box)
            self.xyz.append(box)

        self.mvr_position = QtWidgets.QLineEdit()
        self.mvr_position.setPlaceholderText(translate("StageWB", "e.g. Front truss"))
        layout.addRow(translate("StageWB", "Position name"), self.mvr_position)

        notice = QtWidgets.QLabel(short_notice())
        notice.setWordWrap(True)
        notice.setStyleSheet("color: gray;")
        layout.addRow(notice)

        self.system.currentIndexChanged.connect(self._on_system)
        self.part.currentIndexChanged.connect(self._on_part)

        last = self.params.GetString("LastTrussSystem", "F34")
        index = self.system.findData(last)
        self.system.setCurrentIndex(max(index, 0))
        self._on_system()

    # --- helpers -------------------------------------------------------------

    def _catalog(self):
        return self.catalogs.trusses[self.system.currentData()]

    def _on_system(self, *_):
        cat = self._catalog()
        last_part = self.params.GetString("LastTrussPart", "")
        self.part.blockSignals(True)
        self.part.clear()
        for p in sorted(cat.parts_of_kind("straight"), key=lambda p: p.get("length_mm")):
            self.part.addItem(_part_label(p), p.id)
        self.part.blockSignals(False)
        index = self.part.findData(last_part)
        self.part.setCurrentIndex(index if index >= 0 else 0)

        self.roll.clear()
        for deg in range(0, 360, self._roll_step(cat.profile)):
            self.roll.addItem(f"{deg}°", deg)
        self._on_part()

    def _on_part(self, *_):
        part_id = self.part.currentData()
        if not part_id:
            self.info.setText("")
            return
        part = self.catalogs.find_part(part_id)
        if part.unverified:
            self.info.setText(
                translate("StageWB", "⚠ Catalogue data not yet checked against the manufacturer datasheet.")
            )
        else:
            self.info.setText("")

    # --- task panel API --------------------------------------------------------

    def accept(self):
        from freecad.StageWB.objects.truss import make_truss

        part_id = self.part.currentData()
        if not part_id:
            return False
        doc = App.ActiveDocument or App.newDocument()
        placement = App.Placement(
            App.Vector(*(b.value() for b in self.xyz)),
            App.Rotation(App.Vector(0, 0, 1), self.yaw.currentData()),
        )
        doc.openTransaction(translate("StageWB", "Insert truss"))
        try:
            make_truss(
                doc,
                part_id,
                placement=placement,
                roll=self.roll.currentData() or 0,
                mvr_position=self.mvr_position.text().strip(),
            )
        finally:
            doc.commitTransaction()
        doc.recompute()

        self.params.SetString("LastTrussSystem", self.system.currentData())
        self.params.SetString("LastTrussPart", part_id)
        Gui.Control.closeDialog()
        if App.GuiUp and Gui.ActiveDocument and len(doc.Objects) == 1:
            Gui.SendMsgToActiveView("ViewFit")
        return True

    def reject(self):
        Gui.Control.closeDialog()
        return True


def _qicon(name):
    from PySide import QtGui

    return QtGui.QIcon(icon_path(name))


class CommandInsertTruss:
    def GetResources(self):
        return {
            "Pixmap": icon_path("StageTruss.svg"),
            "MenuText": QT_TRANSLATE_NOOP("Stage_InsertTruss", "Truss"),
            "ToolTip": QT_TRANSLATE_NOOP(
                "Stage_InsertTruss", "Insert a straight truss section from the catalogue"
            ),
        }

    def IsActive(self):
        return not Gui.Control.activeDialog()

    def Activated(self):
        if App.ActiveDocument is None:
            App.newDocument()
        Gui.Control.showDialog(TrussTaskPanel())


Gui.addCommand(COMMAND, CommandInsertTruss())
