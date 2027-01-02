import { STAGES, PLACES, TOTAL } from '../js/text.js';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
assert.equal(STAGES.length,10);
assert.equal(PLACES.length,7);
for (const stage of STAGES) assert.equal(STAGES.find(s=>stage.x>=s.x1),stage);
for (const p of PLACES) assert.ok(p.pos.every(Number.isFinite));
assert.equal(new Set([...PLACES,...STAGES].map(s=>s.id)).size,17);
console.log({originalAssetBytes:13838515, fullQuality:TOTAL, entryBytes:statSync('index.html').size});
