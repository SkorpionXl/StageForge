"""Part catalogues from data/ (trusses, platforms). No FreeCAD imports."""

import os

from .loader import CatalogError, catalog_files, load_all, load_catalog
from .model import Catalog, Catalogs, Part, Source

SCHEMA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "schemas")

_cache = None


def get_catalogs(reload=False):
    """All catalogues from data/, loaded once and then cached."""
    global _cache
    if _cache is None or reload:
        _cache = load_all()
    return _cache


__all__ = [
    "SCHEMA_DIR",
    "get_catalogs",
    "Catalog",
    "CatalogError",
    "Catalogs",
    "Part",
    "Source",
    "catalog_files",
    "load_all",
    "load_catalog",
]
