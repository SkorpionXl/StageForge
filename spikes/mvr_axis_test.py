"""
Spike: Which glTF convention does grandMA3 expect for truss geometry inside an MVR?

MVR scene coordinates are right-handed, Z-up, 1 unit = 1 mm (MVR 1.6, Matrix node).
glTF 2.0 by its own spec is Y-up and in metres. The MVR spec allows .glb for
Geometry3D but does not say which axis/unit convention wins inside the archive.

This script builds the SAME little rig twice and writes two MVR files:

  mvr_axis_test_A.mvr  -> glb vertices raw: millimetres, Z-up (MVR convention)
  mvr_axis_test_B.mvr  -> glb vertices converted to glTF standard: metres, Y-up

Expected result in grandMA3 onPC (3D window) for the CORRECT variant:
  * an "L" made of two 2 m F34 segments at 5 m height (bottom of truss = 4855 mm)
  * leg 1 runs from the origin along +X, leg 2 from the origin along +Y
  * the truss is 290 mm square, not 290 m and not lying on its side

The wrong variant will show the truss 1000x too big/small or rotated by 90 deg.

Run:
    pip install pymvr trimesh numpy
    python spikes/mvr_axis_test.py
Then copy both .mvr files into  MALightingTechnology/gma3_library/mvr  and import
them via Patch -> Import MVR (one per fresh show file).
"""

import uuid
from pathlib import Path

import numpy as np
import pymvr
import trimesh
from pymvr.value import Matrix

OUT = Path(__file__).parent / "out"

# --- F34 geometry (values from data/trusses/global_truss_f34.json, unverified) ---
CHORD_SPACING = 240.0  # mm, centre to centre
CHORD_D = 50.0
BRACE_D = 20.0
LENGTH = 2000.0
BRACE_PITCH = 500.0  # visual approximation, NOT the real Global Truss lattice


def tube(p0, p1, d):
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
    return trimesh.creation.cylinder(radius=d / 2, segment=np.vstack([p0, p1]), sections=12)


def f34_segment_mm_zup(length):
    """Truss along +X, centred on the X axis, in mm, Z-up."""
    h = CHORD_SPACING / 2
    corners = [(h, h), (-h, h), (-h, -h), (h, -h)]  # (y, z)
    parts = [tube((0, y, z), (length, y, z), CHORD_D) for y, z in corners]
    n = int(length // BRACE_PITCH)
    for i in range(4):  # one zigzag per face
        (y0, z0), (y1, z1) = corners[i], corners[(i + 1) % 4]
        for k in range(n):
            xa, xb = k * BRACE_PITCH, (k + 1) * BRACE_PITCH
            a, b = ((y0, z0), (y1, z1)) if k % 2 == 0 else ((y1, z1), (y0, z0))
            parts.append(tube((xa, *a), (xb, *b), BRACE_D))
    return trimesh.util.concatenate(parts)


def to_gltf_standard(mesh_mm_zup):
    """mm/Z-up -> m/Y-up: (x, y, z) -> (x, z, -y) * 0.001"""
    m = mesh_mm_zup.copy()
    rot = trimesh.transformations.rotation_matrix(-np.pi / 2, [1, 0, 0])
    m.apply_transform(rot)
    m.apply_scale(0.001)
    return m


def build_mvr(glb_path: Path, out_path: Path, label: str):
    scene = pymvr.Scene()
    scene.layers = pymvr.Layers()
    layer = pymvr.Layer(name=f"Axis test {label}")
    scene.layers.append(layer)
    layer.child_list = pymvr.ChildList()

    placements = {
        "Leg X": [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 5000, 1]],
        "Leg Y": [[0, 1, 0, 0], [-1, 0, 0, 0], [0, 0, 1, 0], [0, 0, 5000, 1]],
    }
    for name, m in placements.items():
        geos = pymvr.Geometries()
        geos.geometry3d.append(pymvr.Geometry3D(file_name=glb_path.name))
        layer.child_list.trusses.append(
            pymvr.Truss(name=f"F34200 {name}", uuid=str(uuid.uuid4()), matrix=Matrix(m), geometries=geos)
        )

    writer = pymvr.GeneralSceneDescriptionWriter()
    writer.serialize_scene(scene)
    writer.files_list = [(str(glb_path), glb_path.name)]
    writer.write_mvr(str(out_path))


def main():
    OUT.mkdir(exist_ok=True)
    mesh = f34_segment_mm_zup(LENGTH)

    glb_a = OUT / "F34200_mm_zup.glb"
    mesh.export(glb_a)
    build_mvr(glb_a, OUT / "mvr_axis_test_A.mvr", "A mm Z-up")

    glb_b = OUT / "F34200_m_yup.glb"
    to_gltf_standard(mesh).export(glb_b)
    build_mvr(glb_b, OUT / "mvr_axis_test_B.mvr", "B m Y-up")

    print("Written:")
    for p in sorted(OUT.glob("*.mvr")):
        print("  ", p)


if __name__ == "__main__":
    main()
