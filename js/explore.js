// World units are metres. North is -Z, yaw zero faces south.
const limit = (x, a, b) => Math.max(a, Math.min(b, x));
export const home = {
  id: 'explore', nav: 'Overlook', title: 'Above the forest', sub: 'Free flight',
  body: 'Follow the river to the coast, or descend through the canopy. Select the okoumé marker to explore inside a leaf.',
  pos: [42, 155, -100], pitch: -.79, yaw: -.4, tags: []
};
export const stick = { x: 0, y: 0, lift: 0 };
export const heading = s => (Math.round(180 - s.yaw * 180 / Math.PI) % 360 + 360) % 360;
export const altitude = (s, land) => s.pos.y - Math.max(0, land.height(s.pos.x, s.pos.z));
export const snapshot = s => ({
  id: s.place.id, pos: s.pos.toArray(), yaw: s.yaw, pitch: s.pitch, walk: !!s.walk
});
export function restore(s, data, places) {
  const place = places.find(p => p.id === data?.id);
  if (!place || !Array.isArray(data.pos) || data.pos.length !== 3 ||
      ![...data.pos, data.pitch, data.yaw].every(Number.isFinite)) return false;
  s.place = place;
  s.mode = 'place';
  s.pos.fromArray(data.pos);
  s.yaw = s.tyaw = data.yaw;
  s.pitch = s.tpitch = data.pitch;
  s.walk = !!data.walk;
  s.fly = null;
  s.vel.set(0,0,0);
  return true;
}
export function move(s, world, keys, dt) {
  const { pos: p, vel: v, yaw, pitch } = s;
  const { land, forest } = world;
  const pressed = (...names) => Number(names.some(n => keys.has(n)));
  const forward = pressed('w','ArrowUp') - pressed('s','ArrowDown') + stick.y;
  const right = pressed('d','ArrowRight') - pressed('a','ArrowLeft') + stick.x;
  const lift = pressed('e',' ') - pressed('q','Control') + stick.lift;
  if (lift) s.walk = false;
  const h = altitude(s,land);
  const speed = (p.y < 0 ? 1.6 : s.walk ? 3 : limit(h * .85, 4, 105)) * (keys.has('Shift') ? 2.5 : 1);
  const distance = speed * dt * 5 / Math.max(1, Math.hypot(forward,right,lift));
  const along = forward * (s.walk ? 1 : Math.cos(pitch));
  v.x += (Math.sin(yaw)*along - Math.cos(yaw)*right)*distance;
  v.z += (Math.cos(yaw)*along + Math.sin(yaw)*right)*distance;
  v.y += (lift + (s.walk ? 0 : forward*Math.sin(pitch)))*distance;
  v.multiplyScalar(Math.exp(-dt*5));
  const ox = p.x, oz = p.z;
  p.addScaledVector(v,dt);
  p.x = limit(p.x,-2600,2600);
  p.z = limit(p.z,-2600,2600);
  if (h < 45) {
    // Inspect neighbouring cells too, so trunks on a tile boundary remain solid.
    const cell = n => Math.floor(n / forest.C);
    for (let i=cell(p.x-4); i<=cell(p.x+4); i++) {
      for (let j=cell(p.z-4); j<=cell(p.z+4); j++) {
        const chunk = forest.chunk(i,j,true);
        for (const trees of [chunk.m,chunk.small || []]) for (const tree of trees) {
          const [x,y,z,scale] = tree;
          if (p.y > y+30*scale || p.y < y-1) continue;
          const dx=p.x-x, dz=p.z-z, d=Math.hypot(dx,dz);
          const radius = (tree[7]<6 ? 1.15 : .5)*scale;
          if (d < radius) {
            p.x = x + (d ? dx/d : 1)*radius;
            p.z = z + (d ? dz/d : 0)*radius;
          }
        }
      }
    }
  }
  let ground = land.height(p.x,p.z);
  if (p.y < 0 && ground > -.5 && land.height(ox,oz)<-.5) {
    p.x=ox; p.z=oz; ground=land.height(ox,oz);
  }
  const low = s.place.low && Math.hypot(p.x-s.place.pos[0],p.z-s.place.pos[2])<12;
  const floor = ground < -.75 ? ground+.25 : Math.max(0,ground)+(low ? .16 : .9);
  if (s.walk) {
    p.y = ground < -.75 ? -.35 : Math.max(0,ground)+1.65;
    v.y=0;
  }
  if (p.y < floor || p.y > 620) v.y=0;
  p.y=limit(p.y,floor,620);
}
