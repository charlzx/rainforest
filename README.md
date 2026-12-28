# Rainforest to atom

An interactive 3D African rainforest. Zoom from above the canopy into a leaf, a cell, a chloroplast, a protein and one magnesium atom, or visit the forest floor, river, swamp, mangrove and estuary.

## Run it

The page has no build step, but it must be served over HTTP:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. It needs WebGL 2 and an internet connection, because three.js and the fonts load from CDNs.

## Layout

- `index.html`: page and interface
- `js/main.js`: camera, zoom, places, labels
- `js/text.js`: all captions, places and labels
- `js/world.js`, `forest.js`, `scenery.js`: landscape, trees, water, low plants
- `js/micro.js`: leaf, tissue, cell, chloroplast, membrane, protein, molecule, atom
- `js/common.js`, `post.js`: shared shaders, loading, bloom and tone mapping
- `assets/`: textures, meshes, terrain and molecular data
- `tools/assets/`: scripts that generate everything in `assets/`

## Accuracy

The landscape is invented and modelled on the coast of Gabon. The leaf interior, cell and chloroplast are typical arrangements. The protein and chlorophyll use measured coordinates from spinach. Some plant scans and leaf photographs stand in for African species. The About panel in the page gives details.

## Credits

- Photographic materials and plant scans: [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), CC0
- Protein structure: [PDB 1RWT](https://www.rcsb.org/structure/1RWT)
- Tree descriptions: [PROTA](https://plantuse.plantnet.org/en/Aucoumea_klaineana_(PROTA))
- Rendering: [three.js](https://threejs.org)
