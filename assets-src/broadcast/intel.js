// The briefing unit shoots each subject on the opening film's exterior set.
// The five interiors are intercepted still photographs on the physical monitor.
import * as T from 'three';
import { airfieldSet } from './airfield.js';
export async function intel({
  renderer,
  scene,
  groups,
  place,
  camera,
  sun,
  red,
  blue,
  sky,
  transmission,
  screen,
  ctx,
}) {
  const atlas = await new T.TextureLoader().loadAsync('/assets-src/broadcast/commanders.png');
  atlas.flipY = false;
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.repeat.set(0.329, 0.49);
  transmission.material.map = atlas;
  const w = (screen.width = 1024),
    h = (screen.height = 576);
  renderer.setSize(w, h);
  sun.shadow.mapSize.set(1024, 1024);
  const unit = new T.Group();
  groups.push(unit);
  scene.add(unit);
  const set = new T.Group();
  groups.push(set);
  scene.add(set);
  for (const name of ['Hardstand', 'Highlands', 'Striping']) place(5, name);
  for (const side of [1, -1]) {
    for (let j = 0; j < 7; j++) {
      place(5, 'Depot', side * (60 + 24 * j), 0, -71 - 8 * Math.sin(j), 0.54, side * 0.13);
      place(5, 'StreetLight', side * 36, 0, -49 + j * 21, 1.3);
    }
    place(5, 'Truck', side * 46, 0, -20, 1, 0.32 * side);
  }
  const village = new T.Group();
  const villageIndex = groups.push(village) - 1;
  scene.add(village);
  for (const name of ['Hardstand', 'Highlands', 'ClockTower']) place(villageIndex, name);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 7; j++) {
      const x = side * (19 + j * 21);
      place(villageIndex, j % 2 ? 'Cottage' : 'SlateHouse', x, 0, -21, 1, side * 0.18);
      place(villageIndex, j % 2 ? 'Manor' : 'Farmhouse', x + 9, 0, -50, 1, -side * 0.14);
    }
    place(villageIndex, 'Shop', side * 26, 0, 5, 1, -side * 0.48);
    place(villageIndex, 'Lamp', side * 10, 0, 9);
  }
  const shots = {
    ClockTower: [58, 20],
    Tank: [15, 1.6],
    Truck: [15, 1.9],
    Radar: [30, 8],
    DefenceSystem: [25, 4],
    DefenceBattery: [42, 4],
    JetA: [22, 2],
    JetB: [22, 2],
    Barracks: [96, 7],
    Headquarters: [142, 21],
    Apartments: [53, 12],
  };
  for (const m of Object.keys(shots)) if (m !== 'Headquarters' && m !== 'ClockTower') place(4, m);
  for (let j = -5; j <= 5; j++) {
    place(4, 'Offices', j * 36, 0, -77, 1 + 0.3 * Math.cos(j * 5));
    place(4, 'Tower', j * 47, 0, -132, 1 + 0.15 * Math.sin(j));
  }
  const vignette = ctx.createRadialGradient(w / 2, h / 2, 160, w / 2, h / 2, 625);
  vignette.addColorStop(0, '#00162900');
  vignette.addColorStop(1, '#030b18c4');
  const fog = new T.FogExp2(0xdbab92, 0.004);
  const airfield = airfieldSet({ groups, place, scene, sun, camera, sky, renderer, screen, ctx, vignette });
  window.drawFrame = ([key, frame, total]) => {
    if (key === 'Hangar' || key === 'Maintenance') {
      red.intensity = blue.intensity = 0;
      return airfield(key, frame, total);
    }
    const p = frame / total,
      resident = key.startsWith('host'),
      ending = key === 'end';
    const interior = ending || (resident && p >= 0.29);
    const model = key === 'host36' ? 'ClockTower' : resident || ending ? 'Apartments' : key;
    const index = interior ? 0 : model === 'ClockTower' ? villageIndex : model === 'Headquarters' ? 3 : 4;
    groups.forEach((g, j) => (g.visible = j === index || (index === 4 && j === 5)));
    unit.children.forEach(
      (g) =>
        (g.visible = g.name === model || (model === 'Apartments' && ['Tower', 'Offices'].includes(g.name))),
    );
    const [range, y] = shots[model];
    sky.visible = !interior;
    scene.fog = interior ? null : fog;
    fog.density = 0.0028 + 1 / (range * 30);
    if (interior) {
      const cell = ending ? 5 : Number(key.slice(4)) - 36;
      atlas.offset.set((cell % 3) / 3 + 0.002, Math.floor(cell / 3) / 2 + 0.005);
      const q = ending ? p : (p - 0.29) / 0.71;
      camera.position.set(-2.35 + 3 * q, 0.8 - 0.62 * q, 15.2 - 3.2 * q);
      camera.lookAt(0, 0.04, 0);
      red.position.set(-7, -2, 2.7);
      blue.position.set(6, 4, 3);
    } else {
      const q = resident ? p / 0.29 : p;
      const a = (0.94 - q * 0.88) * (model === 'JetB' || model === 'Truck' ? -1 : 1);
      const r = range * (1.23 - 0.32 * q);
      camera.position.set(Math.sin(a) * r, y + r * (0.32 - 0.25 * q), Math.cos(a) * r);
      camera.lookAt(0, y, 0);
      red.position.set(-range * 0.34, y, range * 0.24);
      blue.position.set(range * 0.29, y, range * 0.36);
    }
    const f = interior ? 11 : range * 0.75;
    Object.assign(sun.shadow.camera, { left: -f, right: f, bottom: -f, top: f, near: 0.1, far: 290 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.intensity = interior ? 0.11 : 5.1;
    red.intensity = (interior ? 180 : range * 5) * (0.3 + 0.7 * Math.pow(Math.max(0, Math.sin(p * 15)), 3));
    blue.intensity = interior ? 97 : range * 8;
    camera.fov = interior ? 38 : 42;
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, 0, 0);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
    if (interior) {
      ctx.fillStyle = '#091b261f';
      for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
      ctx.fillStyle = '#afffff0b';
      ctx.fillRect(0, ((p * 1200) % 720) - 100, w, 104);
    }
    ctx.fillStyle = 'rgba(4,8,12,' + Math.max(0, 1 - p * 20, (p - 0.94) / 0.06) + ')';
    ctx.fillRect(0, 0, w, h);
    return screen.toDataURL('image/jpeg', 0.93).split(',')[1];
  };
}
