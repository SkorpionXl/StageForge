"""Checks the addon skeleton without starting FreeCAD."""

import ast
import pathlib
import xml.etree.ElementTree as ET

REPO = pathlib.Path(__file__).resolve().parent.parent
NS = {"p": "https://wiki.freecad.org/Package_Metadata"}


def _package():
    return ET.parse(REPO / "package.xml").getroot()


def test_package_xml_icons_exist():
    root = _package()
    icons = [root.find("p:icon", NS)] + root.findall("p:content/p:workbench/p:icon", NS)
    assert icons and all(i is not None for i in icons)
    for icon in icons:
        assert (REPO / icon.text).is_file(), icon.text


def test_workbench_classname_matches_init_gui():
    classname = _package().find("p:content/p:workbench/p:classname", NS).text
    tree = ast.parse((REPO / "freecad/StageWB/init_gui.py").read_text())
    classes = {n.name for n in tree.body if isinstance(n, ast.ClassDef)}
    assert classname in classes


def test_freecad_is_namespace_package():
    # An __init__.py here would hide all other namespaced addons.
    assert not (REPO / "freecad" / "__init__.py").exists()


def test_icon_path_helper():
    from freecad.StageWB import icon_path

    assert pathlib.Path(icon_path("StageWB.svg")).is_file()
