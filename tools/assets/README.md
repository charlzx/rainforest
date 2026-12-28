# Asset scripts

These scripts generate everything in `assets/`. The page does not need them. Use them to change a tree, a leaf, the terrain or a texture.

```
pip install -r tools/assets/requirements.txt
python tools/assets/download.py
python tools/assets/build.py
```

`download.py` fetches the sources into `tools/assets/sources`, which git ignores. Each script also runs alone. `terrain.py` and `trees.py` need no download.

| Script | Makes |
| --- | --- |
| `textures.py` | Ground and bark texture stacks, sky |
| `leaves.py` | Leaf spray atlas |
| `plants.py` | Simplified fern, calathea, weed and anthurium meshes |
| `terrain.py` | Height and habitat map, relief, wave slopes, noise |
| `trees.py` | Tree skeletons and leaf positions |
| `protein.py` | LHCII trimer and one chlorophyll a, from PDB 1RWT |

Set `RAINFOREST_ASSETS` to write to another folder, for example to compare before replacing. Raphia palms are not here: `js/forest.js` builds them when the page loads.

If the total size of `assets/` changes, update `TOTAL` in `js/text.js`, which drives the loading bar.

Sources: [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), both CC0, and [PDB 1RWT](https://www.rcsb.org/structure/1RWT).
