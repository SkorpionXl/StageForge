"""Loads the JSON catalogues from data/ without FreeCAD.

Full structure checks live in the JSON schemas (``schemas/``) and run in the
tests with ``jsonschema``; FreeCAD does not ship that library. At runtime this
loader checks what a schema cannot: unique part ids across all files, source
references, and that the fields the code relies on are present.
"""

import json
import os

from freecad.StageWB import DATA_DIR

from .model import Catalog, Catalogs, Part, Source, frozen

SCHEMA_VERSION = 1
GENERIC_MANUFACTURER = "Generic"

TRUSS_KINDS = frozenset(
    {"straight", "corner", "t_joint", "cross", "box_corner", "base_plate", "circle_part"}
)
PLATFORM_KINDS = frozenset({"platform"})

# sub-folder of data/ -> category
CATEGORY_DIRS = {"trusses": "truss", "platforms": "platform"}


class CatalogError(ValueError):
    """A catalogue file is missing, unreadable or inconsistent."""


def load_catalog(path, category):
    """Load one catalogue file. ``category`` is "truss" or "platform"."""
    if category not in CATEGORY_DIRS.values():
        raise ValueError(f"unknown category {category!r}")
    name = os.path.basename(path)

    try:
        with open(path, encoding="utf-8") as f:
            raw = json.load(f)
    except OSError as e:
        raise CatalogError(f"{name}: cannot read file ({e})") from e
    except json.JSONDecodeError as e:
        raise CatalogError(f"{name}: invalid JSON in line {e.lineno} ({e.msg})") from e

    def fail(msg):
        raise CatalogError(f"{name}: {msg}")

    if not isinstance(raw, dict):
        fail("top level must be a JSON object")
    if raw.get("schema_version") != SCHEMA_VERSION:
        fail(f"schema_version must be {SCHEMA_VERSION}, got {raw.get('schema_version')!r}")

    manufacturer = raw.get("manufacturer")
    if not manufacturer:
        fail("'manufacturer' is missing")

    if category == "truss":
        key = raw.get("system")
        if not key:
            fail("'system' is missing")
        if not isinstance(raw.get("profile"), dict):
            fail("'profile' is missing")
        kinds = TRUSS_KINDS
        needs_source = True
    else:
        key = manufacturer
        kinds = PLATFORM_KINDS
        needs_source = manufacturer != GENERIC_MANUFACTURER

    sources = {}
    for s in raw.get("sources") or []:
        sid = s.get("id")
        if not sid:
            fail("a source has no 'id'")
        if sid in sources:
            fail(f"source id {sid!r} is used twice")
        sources[sid] = Source(id=sid, title=s.get("title", ""), url=s.get("url", ""))

    raw_parts = raw.get("parts")
    if not isinstance(raw_parts, list) or not raw_parts:
        fail("'parts' must be a non-empty list")

    parts = []
    seen = set()
    for i, p in enumerate(raw_parts):
        pid = p.get("id") if isinstance(p, dict) else None
        if not pid:
            fail(f"part #{i + 1} has no 'id'")
        where = f"part {pid}"
        if pid in seen:
            fail(f"{where}: id is used twice")
        seen.add(pid)

        kind = p.get("kind")
        if kind not in kinds:
            fail(f"{where}: unknown kind {kind!r}")
        if "weight_kg" not in p:
            fail(f"{where}: 'weight_kg' is missing (use null if unknown)")
        if kind == "straight" and not p.get("length_mm"):
            fail(f"{where}: straight part needs 'length_mm'")

        source = p.get("source")
        verified = p.get("verified")
        if needs_source:
            if source is None:
                fail(f"{where}: 'source' is missing")
            if not isinstance(verified, bool):
                fail(f"{where}: 'verified' must be true or false")
        if source is not None and source not in sources:
            fail(f"{where}: source {source!r} is not in 'sources'")

        parts.append(
            Part(
                id=pid,
                kind=kind,
                catalog=key,
                weight_kg=p["weight_kg"],
                source=source,
                verified=verified,
                data=frozen(p),
            )
        )

    profile = raw.get("profile")
    return Catalog(
        path=os.path.abspath(path),
        category=category,
        key=key,
        manufacturer=manufacturer,
        description=raw.get("description", ""),
        profile=frozen(profile) if profile is not None else None,
        sources=frozen(sources),
        parts=tuple(parts),
        raw=frozen(raw),
    )


def catalog_files(data_dir=DATA_DIR):
    """Yield (path, category) for every catalogue JSON in data_dir, sorted."""
    for sub, category in CATEGORY_DIRS.items():
        folder = os.path.join(data_dir, sub)
        if not os.path.isdir(folder):
            continue
        for name in sorted(os.listdir(folder)):
            if name.endswith(".json"):
                yield os.path.join(folder, name), category


def load_all(data_dir=DATA_DIR):
    """Load every catalogue in data_dir. Part ids must be unique across files."""
    trusses, platforms = {}, {}
    owner = {}  # part id -> file name
    for path, category in catalog_files(data_dir):
        cat = load_catalog(path, category)
        name = os.path.basename(path)
        target = trusses if category == "truss" else platforms
        if cat.key in target:
            other = os.path.basename(target[cat.key].path)
            raise CatalogError(f"{name}: {cat.key!r} is already defined in {other}")
        target[cat.key] = cat
        for p in cat.parts:
            if p.id in owner:
                raise CatalogError(f"{name}: part id {p.id!r} also exists in {owner[p.id]}")
            owner[p.id] = name
    return Catalogs(trusses=frozen(trusses), platforms=frozen(platforms))
