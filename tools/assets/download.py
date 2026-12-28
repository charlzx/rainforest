"""Download the source photographs, scans and crystal structure into tools/assets/sources."""

import concurrent.futures
import hashlib
import json
import urllib.request
import zipfile

from common import AMBIENTCG, PDB, POLYHAVEN

TEXTURES = """
    forest_leaves_03 leaves_forest_ground brown_mud mud_forest damp_sand brown_mud_leaves_01
    bark_willow_02 japanese_camphor_bark bark_brown_02 jolcham_oak_bark_01 palm_bark bark_platanus
""".split()
PLANTS = "fern_02 calathea_orbifolia_01 weed_plant_02 anthurium_botany_01".split()
SKY = "kloofendal_48d_partly_cloudy_puresky"
LEAF_SETS = "LeafSet003 LeafSet018 LeafSet022 LeafSet023 LeafSet024".split()


def get(url):
    request = urllib.request.Request(url, headers={"User-Agent": "asset-fetch/1.0"})
    with urllib.request.urlopen(request, timeout=180) as response:
        return response.read()


def fetch(url, path, md5=None):
    if path.exists():
        return
    data = get(url)
    if md5 and hashlib.md5(data).hexdigest() != md5:
        raise ValueError(f"checksum mismatch for {url}")
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_name(path.name + ".part")
    partial.write_bytes(data)
    partial.rename(path)


def polyhaven_files(asset):
    return json.loads(get(f"https://api.polyhaven.com/files/{asset}"))


def jobs():
    for name in TEXTURES:
        files = polyhaven_files(name)
        for kind in ("Diffuse", "nor_gl", "arm"):
            f = files[kind]["1k"]["jpg"]
            yield f["url"], POLYHAVEN / f"{name}_{kind}.jpg", f["md5"]
    for name in PLANTS:
        files = polyhaven_files(name)
        gltf = files["gltf"]["1k"]["gltf"]
        yield gltf["url"], POLYHAVEN / name / f"{name}.gltf", gltf["md5"]
        for path, f in gltf["include"].items():
            yield f["url"], POLYHAVEN / name / path, f["md5"]
        # the glTF colour map has no transparency, so the cut-out mask comes separately
        alpha = files["Alpha"]["1k"]["png"]
        yield alpha["url"], POLYHAVEN / name / "alpha.png", alpha["md5"]
    sky = polyhaven_files(SKY)["hdri"]["4k"]["hdr"]
    yield sky["url"], POLYHAVEN / f"{SKY}.hdr", sky["md5"]
    for name in LEAF_SETS:
        yield f"https://ambientcg.com/get?file={name}_2K-JPG.zip", AMBIENTCG / f"{name}.zip", None
    yield "https://files.rcsb.org/download/1RWT.pdb.gz", PDB / "1RWT.pdb.gz", None


def main():
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        for done in [pool.submit(fetch, *job) for job in jobs()]:
            done.result()
    for name in LEAF_SETS:
        with zipfile.ZipFile(AMBIENTCG / f"{name}.zip") as archive:
            archive.extractall(AMBIENTCG / name)


if __name__ == "__main__":
    main()
