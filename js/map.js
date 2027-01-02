// The overview uses the same terrain samples as the camera. North is up.
export function setupMap(dialog, land, places, visit, save, load, resume) {
  const canvas = dialog.querySelector('canvas');
  const g = canvas.getContext('2d');
  const size = canvas.width;
  const coord = x => (x / 5200 + .5) * size;
  const terrain = new OffscreenCanvas(size,size);
  const ctx = terrain.getContext('2d');
  const image = ctx.createImageData(size,size);
  for (let i=0; i<size*size; i++) {
    const x = (i%size/size-.5)*5200, z = (Math.floor(i/size)/size-.5)*5200;
    const h = land.base(x,z);
    image.data.set(h < 0 ? [39,95,107,255] : [42+h*.7,86+h*.6,48+h*.35,255],i*4);
  }
  ctx.putImageData(image,0,0);
  const list = dialog.querySelector('#destinations');
  places.forEach((place,i) => {
    const button = document.createElement('button');
    button.textContent = (i+1)+'  '+place.nav;
    button.onclick = () => { dialog.close(); visit(place.id,true); };
    list.append(button);
  });
  canvas.onclick = e => {
    const b = canvas.getBoundingClientRect();
    const x = (e.clientX-b.left)/b.width*5200-2600;
    const z = (e.clientY-b.top)/b.height*5200-2600;
    const near = places.find(p => Math.hypot(x-p.pos[0],z-p.pos[2]) < 140);
    dialog.close();
    if (near) visit(near.id,true);
    else resume({id:'explore',pos:[x,Math.max(0,land.height(x,z))+80,z],pitch:-.6,yaw:Math.PI});
  };
  const back = dialog.querySelector('#return');
  back.onclick = () => { dialog.close(); resume(load('pin')); };
  dialog.querySelector('#pin').onclick = () => { save('pin'); back.disabled = !load('pin'); };
  return s => {
    back.disabled = !load('pin');
    dialog.querySelector('#pin').disabled = s.mode !== 'place';
    g.drawImage(terrain,0,0);
    g.font='bold 14px sans-serif';
    g.textAlign='center';
    places.forEach(({pos},i) => {
      const x=coord(pos[0]), y=coord(pos[2]);
      g.fillStyle='#102515';
      g.beginPath(); g.arc(x,y,11,0,2*Math.PI); g.fill();
      g.fillStyle='#fff'; g.fillText(i+1,x,y+5);
    });
    if (s.mode === 'place') {
      g.save();
      g.translate(coord(s.pos.x),coord(s.pos.z));
      g.rotate(Math.PI-s.yaw);
      g.fillStyle='#ff9c51';
      g.beginPath(); g.moveTo(0,-14); g.lineTo(9,11); g.lineTo(0,6); g.lineTo(-9,11); g.fill();
      g.restore();
    }
    dialog.showModal();
  };
}
