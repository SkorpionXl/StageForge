"""Validates every file in data/ against its JSON schema."""

import copy
import json
import os

import jsonschema
import pytest

from freecad.StageWB import DATA_DIR
from freecad.StageWB.catalog import SCHEMA_DIR, catalog_files

FILES = list(catalog_files(DATA_DIR))


def _schema(category):
    with open(os.path.join(SCHEMA_DIR, f"{category}.schema.json"), encoding="utf-8") as f:
        schema = json.load(f)
    jsonschema.Draft202012Validator.check_schema(schema)
    return schema


def _errors(data, category):
    validator = jsonschema.Draft202012Validator(_schema(category))
    return [
        f"{'/'.join(map(str, e.absolute_path)) or '<root>'}: {e.message}"
        for e in validator.iter_errors(data)
    ]


def _load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def test_data_files_found():
    categories = {c for _, c in FILES}
    assert categories == {"truss", "platform"}


def test_no_stray_json_in_data():
    """Every JSON below data/ must be a catalogue the loader knows about."""
    known = {os.path.abspath(p) for p, _ in FILES}
    for root, _, names in os.walk(DATA_DIR):
        for name in names:
            if name.endswith(".json"):
                assert os.path.abspath(os.path.join(root, name)) in known, name


@pytest.mark.parametrize("path,category", FILES, ids=[os.path.basename(p) for p, _ in FILES])
def test_file_matches_schema(path, category):
    errors = _errors(_load(path), category)
    assert not errors, "\n".join(errors)


# --- the schemas must actually catch mistakes ---------------------------------

def _f34():
    return _load(os.path.join(DATA_DIR, "trusses", "global_truss_f34.json"))


def test_schema_rejects_unknown_kind():
    data = _f34()
    data["parts"][0]["kind"] = "banana"
    assert _errors(data, "truss")


def test_schema_rejects_typo_in_field_name():
    data = _f34()
    data["parts"][0]["lenght_mm"] = data["parts"][0].pop("length_mm")
    assert _errors(data, "truss")


def test_schema_rejects_negative_weight():
    data = _f34()
    data["parts"][0]["weight_kg"] = -1
    assert _errors(data, "truss")


def test_schema_requires_source_for_manufacturer_platforms():
    data = _load(os.path.join(DATA_DIR, "platforms", "buetec.json"))
    broken = copy.deepcopy(data)
    del broken["parts"][0]["verified"]
    assert _errors(broken, "platform")


def test_schema_allows_generic_platforms_without_source():
    data = _load(os.path.join(DATA_DIR, "platforms", "generic.json"))
    assert "sources" not in data
    assert not _errors(data, "platform")
