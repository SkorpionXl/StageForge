"""StageTruss: a straight truss section from the catalogue (FeaturePython)."""

import uuid

import FreeCAD as App

from freecad.StageWB import icon_path
from freecad.StageWB.catalog import get_catalogs
from freecad.StageWB.geometry.truss import rolled, roll_step_deg, straight_tubes

QT_TRANSLATE_NOOP = App.Qt.QT_TRANSLATE_NOOP

GROUP = "Stage"
ALUMINIUM = (0.78, 0.80, 0.82)

# name, type, tooltip, read-only
PROPERTIES = (
    ("CatalogId", "App::PropertyString",
     QT_TRANSLATE_NOOP("App::Property", "Catalogue part number, e.g. F34200"), False),
    ("System", "App::PropertyString",
     QT_TRANSLATE_NOOP("App::Property", "Truss system, from the catalogue"), True),
    ("Length", "App::PropertyLength",
     QT_TRANSLATE_NOOP("App::Property", "Length, from the catalogue"), True),
    ("Weight", "App::PropertyMass",
     QT_TRANSLATE_NOOP("App::Property",
                       "Guide weight from the catalogue (0 = unknown). Not for structural use."), True),
    ("Verified", "App::PropertyBool",
     QT_TRANSLATE_NOOP("App::Property",
                       "True if the catalogue data was checked against the manufacturer"), True),
    ("Roll", "App::PropertyEnumeration",
     QT_TRANSLATE_NOOP("App::Property", "Rotation around the truss axis"), False),
    ("MvrPosition", "App::PropertyString",
     QT_TRANSLATE_NOOP("App::Property", "Position name for MVR, e.g. 'Front truss'"), False),
    ("MvrUuid", "App::PropertyString",
     QT_TRANSLATE_NOOP("App::Property", "Fixed id for MVR re-export. Do not change."), True),
)


def roll_values(step_deg):
    return [f"{a}°" for a in range(0, 360, step_deg)]


def roll_degrees(value):
    return float(str(value).rstrip("°") or 0)


def lookup_straight(catalog_id):
    """(part, profile) for a straight truss catalogue id."""
    cats = get_catalogs()
    part = cats.find_part(catalog_id)  # KeyError if unknown
    if part.kind != "straight":
        raise ValueError(f"{catalog_id} is a {part.kind}, only straight parts are supported yet")
    return part, dict(cats.trusses[part.catalog].profile)


def is_stage_truss(obj):
    return isinstance(getattr(obj, "Proxy", None), StageTruss)


class StageTruss:
    def __init__(self, obj, catalog_id):
        obj.Proxy = self
        self._add_properties(obj)
        obj.MvrUuid = str(uuid.uuid4())
        obj.CatalogId = catalog_id  # onChanged fills System, Length, Weight, Roll

    @staticmethod
    def _add_properties(obj):
        for name, typ, tip, read_only in PROPERTIES:
            if name not in obj.PropertiesList:
                obj.addProperty(typ, name, GROUP, tip)
                if read_only:
                    obj.setEditorMode(name, ["ReadOnly"])

    def onDocumentRestored(self, obj):
        self._add_properties(obj)  # add properties introduced by newer versions

    def onChanged(self, obj, prop):
        if prop == "CatalogId" and "Restore" not in obj.State:
            self._apply_catalog(obj)

    def _apply_catalog(self, obj):
        try:
            part, profile = lookup_straight(obj.CatalogId)
        except (KeyError, ValueError) as e:
            App.Console.PrintError(f"{obj.Label}: {e}\n")
            return
        obj.System = part.catalog
        obj.Length = part.get("length_mm")
        obj.Weight = f"{part.weight_kg or 0} kg"
        obj.Verified = bool(part.verified)

        values = roll_values(roll_step_deg(profile))
        if list(obj.getEnumerationsOfProperty("Roll") or []) != values:
            old = obj.Roll if obj.getEnumerationsOfProperty("Roll") else values[0]
            obj.Roll = values
            obj.Roll = old if old in values else values[0]

    def execute(self, obj):
        import Part

        try:
            part, profile = lookup_straight(obj.CatalogId)
        except (KeyError, ValueError) as e:
            App.Console.PrintError(f"{obj.Label}: {e}\n")
            return

        tubes = rolled(straight_tubes(profile, part.get("length_mm")), roll_degrees(obj.Roll))
        solids = []
        for t in tubes:
            start, end = App.Vector(*t.start), App.Vector(*t.end)
            solids.append(Part.makeCylinder(t.diameter / 2, t.length, start, end - start))
        shape = Part.makeCompound(solids)

        placement = obj.Placement  # assigning Shape would reset it
        obj.Shape = shape
        obj.Placement = placement

    def dumps(self):
        return None

    def loads(self, state):
        return None


class ViewProviderStageTruss:
    def __init__(self, vobj):
        vobj.Proxy = self

    def attach(self, vobj):
        self.Object = vobj.Object

    def getIcon(self):
        return icon_path("StageTruss.svg")

    def dumps(self):
        return None

    def loads(self, state):
        return None


def make_truss(doc, catalog_id, placement=None, roll=0, mvr_position=""):
    """Create a StageTruss in ``doc`` and recompute it."""
    obj = doc.addObject("Part::FeaturePython", "Truss")
    StageTruss(obj, catalog_id)
    obj.Label = catalog_id
    obj.MvrPosition = mvr_position
    if placement is not None:
        obj.Placement = placement
    value = f"{int(roll)}°"
    if value in obj.getEnumerationsOfProperty("Roll"):
        obj.Roll = value
    if App.GuiUp:
        ViewProviderStageTruss(obj.ViewObject)
        try:
            obj.ViewObject.ShapeColor = ALUMINIUM
        except AttributeError:
            pass
    obj.recompute()
    return obj
