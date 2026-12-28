"""Rebuild every generated asset. Run download.py first."""

import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent
SCRIPTS = ["textures.py", "leaves.py", "plants.py", "terrain.py", "trees.py", "protein.py"]

if __name__ == "__main__":
    for script in SCRIPTS:
        print(f"== {script}", flush=True)
        subprocess.run([sys.executable, str(HERE / script)], check=True)
