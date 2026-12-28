# Rainforest to atom

An interactive 3D African rainforest. Zoom from above the canopy into a leaf, a cell, a chloroplast, a protein and one magnesium atom, or visit the forest floor, river, swamp, mangrove and estuary. You can also dive into the swamp to see catfish and butterflyfish, and watch mudskippers on the mangrove mud.

## Run it

The page has no build step, but it must be served over HTTP:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. It needs WebGL 2. The fonts load from Google Fonts, and the page falls back to system fonts without them.

## Layout

- `index.html`: page and interface
- `js/main.js`: camera, zoom, places, labels
- `js/text.js`: all captions, places and labels
- `js/world.js`, `forest.js`, `scenery.js`: landscape, trees, water, low plants
- `js/life.js`: catfish, butterflyfish, mudskippers, bubbles and sunken branches
- `js/micro.js`: leaf, tissue, cell, chloroplast, membrane, protein, molecule, atom
- `js/common.js`, `post.js`: shared shaders, loading, bloom and tone mapping
- `assets/`: textures, meshes, terrain and molecular data
- `vendor/three/`: three.js 0.170.0 and its MIT licence
- `tools/assets/`: scripts that generate everything in `assets/`

## Accuracy

The landscape is invented and modelled on the coast of Gabon. The leaf interior, cell and chloroplast are typical arrangements. The protein and chlorophyll use measured coordinates from spinach. Some plant scans and leaf photographs stand in for African species. The animals are modelled by hand from published sizes, and their movement is an approximation. The About panel in the page gives details.

## Credits

- Photographic materials and plant scans: [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), CC0
- Protein structure: [PDB 1RWT](https://www.rcsb.org/structure/1RWT)
- Tree descriptions: [PROTA](https://plantuse.plantnet.org/en/Aucoumea_klaineana_(PROTA))
- Fish sizes and habits: FishBase for [Clarias gabonensis](https://fishbase.se/summary/2094), [Pantodon buchholzi](https://fishbase.se/summary/2075) and [Periophthalmus barbarus](https://fishbase.se/summary/12803)
- Rendering: [three.js](https://threejs.org)
