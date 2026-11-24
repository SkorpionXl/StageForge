"""Part catalogues from data/ (trusses, platforms). No FreeCAD imports."""

import os

from .loader import CatalogError, catalog_files, load_all, load_catalog
from .model import Catalog, Catalogs, Part, Source

SCHEMA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "schemas")

__all__ = [
    "SCHEMA_DIR",
    "Catalog",
    "CatalogError",
    "Catalogs",
    "Part",
    "Source",
    "catalog_files",
    "load_all",
    "load_catalog",
]
