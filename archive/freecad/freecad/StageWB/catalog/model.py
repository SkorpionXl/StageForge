"""Plain data classes for catalogue contents. No FreeCAD imports."""

from dataclasses import dataclass, field
from types import MappingProxyType
from typing import Any, Mapping


@dataclass(frozen=True)
class Source:
    id: str
    title: str
    url: str


@dataclass(frozen=True)
class Part:
    """One catalogue part. ``data`` holds every field from the JSON."""

    id: str
    kind: str
    catalog: str  # e.g. "F34" or "Bütec"
    weight_kg: float | None
    source: str | None
    # None = nothing to verify (generic platforms), False = unverified data
    verified: bool | None
    data: Mapping[str, Any] = field(compare=False, repr=False)

    @property
    def unverified(self) -> bool:
        """True if the part uses manufacturer data that is not checked yet."""
        return self.verified is False

    def get(self, key, default=None):
        return self.data.get(key, default)


@dataclass(frozen=True)
class Catalog:
    """Contents of one JSON file in data/."""

    path: str
    category: str  # "truss" or "platform"
    key: str  # system for trusses ("F34"), manufacturer for platforms
    manufacturer: str
    description: str
    profile: Mapping[str, Any] | None
    sources: Mapping[str, Source]
    parts: tuple[Part, ...]
    raw: Mapping[str, Any] = field(compare=False, repr=False)

    def part(self, part_id: str) -> Part:
        for p in self.parts:
            if p.id == part_id:
                return p
        raise KeyError(part_id)

    def parts_of_kind(self, kind: str) -> list[Part]:
        return [p for p in self.parts if p.kind == kind]

    def unverified_parts(self) -> list[Part]:
        return [p for p in self.parts if p.unverified]


@dataclass(frozen=True)
class Catalogs:
    """All catalogues from data/, indexed for lookup."""

    trusses: Mapping[str, Catalog]  # by system, e.g. "F34"
    platforms: Mapping[str, Catalog]  # by manufacturer, e.g. "Bütec"

    def all(self) -> list[Catalog]:
        return list(self.trusses.values()) + list(self.platforms.values())

    def find_part(self, part_id: str) -> Part:
        for cat in self.all():
            for p in cat.parts:
                if p.id == part_id:
                    return p
        raise KeyError(part_id)


def frozen(mapping):
    """Read-only view of a dict, so loaded data cannot be changed by accident."""
    return MappingProxyType(dict(mapping))
