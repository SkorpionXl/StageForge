"""Tests for the catalogue loader (no FreeCAD needed)."""

import json

import pytest

from freecad.StageWB.catalog import CatalogError, load_all, load_catalog


# --- real data in data/ --------------------------------------------------------

@pytest.fixture(scope="module")
def catalogs():
    return load_all()


def test_all_truss_systems_loaded(catalogs):
    assert set(catalogs.trusses) == {"F31", "F32", "F33", "F34"}


def test_platform_catalogs_loaded(catalogs):
    assert {"Generic", "Bütec"} <= set(catalogs.platforms)


def test_every_truss_has_straights(catalogs):
    for system, cat in catalogs.trusses.items():
        straights = cat.parts_of_kind("straight")
        assert straights, system
        assert all(p.get("length_mm") > 0 for p in straights), system


def test_find_part_across_catalogs(catalogs):
    some = catalogs.trusses["F34"].parts[0]
    assert catalogs.find_part(some.id) is some
    with pytest.raises(KeyError):
        catalogs.find_part("DOES-NOT-EXIST")


def test_truss_parts_carry_verified_flag(catalogs):
    for cat in catalogs.trusses.values():
        assert all(isinstance(p.verified, bool) for p in cat.parts)


def test_generic_platforms_need_no_verification(catalogs):
    generic = catalogs.platforms["Generic"]
    assert all(p.verified is None and not p.unverified for p in generic.parts)
    assert generic.unverified_parts() == []


def test_loaded_data_is_read_only(catalogs):
    part = catalogs.trusses["F34"].parts[0]
    with pytest.raises(TypeError):
        part.data["weight_kg"] = 99


# --- error handling with small hand-written files -------------------------------

def _truss(parts, sources=("src",)):
    return {
        "schema_version": 1,
        "manufacturer": "Test",
        "system": "T1",
        "description": "",
        "profile": {"type": "tube"},
        "sources": [{"id": s, "title": s, "url": "https://example.org"} for s in sources],
        "verification": "",
        "parts": parts,
    }


def _straight(pid, **extra):
    p = {"id": pid, "kind": "straight", "length_mm": 1000, "weight_kg": None,
         "source": "src", "verified": False}
    p.update(extra)
    return p


def _write(path, data):
    path.write_text(json.dumps(data), encoding="utf-8")
    return str(path)


def test_valid_test_file_loads(tmp_path):
    cat = load_catalog(_write(tmp_path / "t.json", _truss([_straight("T1-1")])), "truss")
    assert cat.key == "T1"
    assert cat.part("T1-1").unverified
    assert [p.id for p in cat.unverified_parts()] == ["T1-1"]


@pytest.mark.parametrize(
    "parts,message",
    [
        ([_straight("A"), _straight("A")], "used twice"),
        ([_straight("A", source="nope")], "not in 'sources'"),
        ([_straight("A", kind="banana")], "unknown kind"),
        ([_straight("A", length_mm=None)], "needs 'length_mm'"),
        ([{"id": "A", "kind": "base_plate", "source": "src", "verified": False}], "weight_kg"),
        ([_straight("A", verified="no")], "true or false"),
    ],
)
def test_broken_parts_are_reported(tmp_path, parts, message):
    path = _write(tmp_path / "bad.json", _truss(parts))
    with pytest.raises(CatalogError, match=message) as err:
        load_catalog(path, "truss")
    assert "bad.json" in str(err.value)


def test_invalid_json_reports_line(tmp_path):
    path = tmp_path / "broken.json"
    path.write_text('{\n  "schema_version": 1,\n  oops\n}', encoding="utf-8")
    with pytest.raises(CatalogError, match="line 3"):
        load_catalog(str(path), "truss")


def test_wrong_schema_version(tmp_path):
    data = _truss([_straight("A")])
    data["schema_version"] = 2
    with pytest.raises(CatalogError, match="schema_version"):
        load_catalog(_write(tmp_path / "v2.json", data), "truss")


def test_duplicate_id_across_files(tmp_path):
    (tmp_path / "trusses").mkdir()
    a = _truss([_straight("SAME")])
    b = _truss([_straight("SAME")])
    b["system"] = "T2"
    _write(tmp_path / "trusses" / "a.json", a)
    _write(tmp_path / "trusses" / "b.json", b)
    with pytest.raises(CatalogError, match="also exists in a.json"):
        load_all(str(tmp_path))


def test_same_system_twice(tmp_path):
    (tmp_path / "trusses").mkdir()
    _write(tmp_path / "trusses" / "a.json", _truss([_straight("A")]))
    _write(tmp_path / "trusses" / "b.json", _truss([_straight("B")]))
    with pytest.raises(CatalogError, match="already defined in a.json"):
        load_all(str(tmp_path))
