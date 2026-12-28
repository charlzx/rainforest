"""Paths and helpers shared by the asset scripts."""

import base64
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCES = Path(os.environ.get("RAINFOREST_SOURCES", ROOT / "tools/assets/sources"))
OUT = Path(os.environ.get("RAINFOREST_ASSETS", ROOT / "assets"))
POLYHAVEN = SOURCES / "polyhaven"
AMBIENTCG = SOURCES / "ambientcg"
PDB = SOURCES / "pdb"


def out(name):
    """Path of a finished asset, as text because OpenCV wants a string."""
    OUT.mkdir(parents=True, exist_ok=True)
    return str(OUT / name)


def write_binary(name, data):
    """Store bytes as base64 inside JSON, the form js/common.js loads."""
    with open(out(name + ".b64.json"), "w") as f:
        json.dump(base64.b64encode(data).decode(), f)
    print(f"{name}: {len(data):,} bytes")


def write_json(name, value):
    with open(out(name), "w") as f:
        json.dump(value, f)
