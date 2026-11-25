"""Stage workbench for FreeCAD: trusses, stage platforms, fixtures, MVR export.

Keep this module free of FreeCAD imports so that ``freecad.StageWB`` and its
pure-logic subpackages can be imported by pytest without FreeCAD.

Note: ``freecad/`` (one level up) is a namespace package and must never get an
``__init__.py``, otherwise FreeCAD cannot find other namespaced addons.
"""

import os

__version__ = "0.0.1"

PACKAGE_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_DIR = os.path.dirname(os.path.dirname(PACKAGE_DIR))
ICON_DIR = os.path.join(REPO_DIR, "Resources", "Icons")
DATA_DIR = os.path.join(REPO_DIR, "data")


def icon_path(name):
    """Return the absolute path of an icon file in Resources/Icons."""
    return os.path.join(ICON_DIR, name)
