# Rainforest to atom

An interactive 3D African rainforest. Zoom from above the canopy into a leaf, a cell, a chloroplast, a protein and one magnesium atom, or visit the forest floor, river, swamp, mangrove and estuary. You can also dive into the swamp to see catfish and butterflyfish, and watch mudskippers on the mangrove mud.

## Run it

The page has no build step, but it must be served over HTTP:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. It needs WebGL 2. The fonts load from Google Fonts, and the page falls back to system fonts without them.

## Explore the world

Start at the overlook. Drag to look around, double-click or double-tap to face a point, and scroll or pinch to move. The altitude slider measures height above the ground or water. On phones, use the left stick to travel and the arrows to ascend or descend. Open Guide for picture quality and fullscreen controls.

| Action | Keyboard |
| --- | --- |
| Travel | WASD or arrow keys |
| Ascend / descend | E / Q or Space / Ctrl |
| Accelerate | Hold Shift |
| Toggle walking and flying | F |
| Return to the overlook | R |
| Open map | M |
| Toggle labels / controls | L / H |

Walking follows the terrain and switches to swimming in deep water. Descend to dive. The map supports instant travel to eight stops, flight to an arbitrary point, and one saved viewpoint. The last exploration position and preferences are stored in this browser. URL fragments such as `#river` select destinations, without sharing precise camera coordinates.

Choose Science to zoom through ten scales, or select the okoumé marker near the overlook to enter the leaflet directly. Return with Explore. Only the okoumé has a microscopic journey. Tap labels to read their habitat or stage notes.

## Checks

Run these from the repository root with Node 22.18 or later. The Python tests use Playwright and Chromium with the HTTP server above running on port 8000.

```sh
node tests/baseline.mjs
node tests/movement.mjs
node tests/deployment.mjs
SITE=http://127.0.0.1:8000/ python tests/navigation.py
SITE=http://127.0.0.1:8000/ python tests/webgl.py
```

Set `CHROMIUM` for a browser outside `/usr/bin/chromium`. Navigation tests replace the GPU frame and forest population with a lightweight fixture. The WebGL check renders the actual low-detail overlook once and saves a screenshot to `/tmp/rainforest.png`. Software rendering may take several minutes.

The low-detail asset budget is 5 MB excluding scripts, HTML and fonts. Measure frame rates separately on real devices during movement, habitat changes and science transitions. Targets are 30 fps on mobile and 60 fps on desktop.

## Layout

- `index.html`: page and interface
- `js/main.js`: camera, zoom, places, labels
- `js/explore.js` and `js/map.js`: movement, camera snapshots and interactive terrain overview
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
