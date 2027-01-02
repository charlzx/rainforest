"""Paths and helpers shared by the asset scripts."""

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
    with open(out(name + ".bin"), "wb") as f:
        f.write(data)
    print(f"{name}: {len(data):,} bytes")


def write_json(name, value):
    with open(out(name), "w") as f:
        json.dump(value, f)
