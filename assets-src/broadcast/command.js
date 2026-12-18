// Original command room displays. Offline only.
import * as T from 'three';
import { GLTFLoader } from '/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(51, 16 / 9, 0.04, 40);
const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(1280, 720);
const room = (await new GLTFLoader().loadAsync('/assets-src/broadcast/command.glb')).scene;
scene.add(room, new T.HemisphereLight(0xc3dfff, 0x5275aa, 1.3));
for (const [name, color] of Object.entries({
  deck: 0x1f3044,
  wall: 0x384a61,
  steel: 0x58677b,
  black: 0x141d28,
  keys: 0x688299,
  light: 0xaeffff,
  amber: 0xff6328,
}))
  room.getObjectByName(name).material.color.setHex(color);
for (const name of ['light', 'amber']) {
  const obj = room.getObjectByName(name);
  obj.material = new T.MeshBasicMaterial({ color: obj.material.color });
}
function lamp(x, y, z, color, power) {
  const l = new T.PointLight(color, power, 10);
  l.position.set(x, y, z);
  scene.add(l);
  return l;
}
lamp(0, 2, -3.85, 0x4ceaff, 33);
for (const x of [-3, 3]) {
  lamp(x, 3.9, 1, 0xc4dcff, 17);
  lamp(x, 3.9, -2, 0x8ccbff, 15);
  lamp(x, 1.5, 1.65, 0x43ceff, 3);
}
const alarm = lamp(-5, 2, -1, 0xff320a, 40);
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d');
}
const cyan = '#79eeff',
  orange = '#ff713d';
const displays = [canvas(1200, 680), canvas(356, 680), canvas(356, 680)];
const textures = displays.map((ctx) => {
  const texture = new T.CanvasTexture(ctx.canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
});
function panel(index, x, y, z, w, h) {
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: textures[index] }));
  mesh.position.set(x, y, z);
  scene.add(mesh);
}
panel(0, 0, 2.4, -4.14, 5.3, 3);
panel(1, -3.55, 2.4, -4.14, 1.59, 3);
panel(2, 3.55, 2.4, -4.14, 1.59, 3);
for (const x of [-4, -1.95, 1.95, 4])
  for (const z of [-1.35, 1.65]) {
    panel(0, x - 0.47, 1.23, z - 0.195, 0.855, 0.505);
    for (let i = 0; i < 3; i++) panel(1 + (i % 2), x + 0.19 + i * 0.28, 1.23, z - 0.195, 0.27, 0.505);
  }
function ring(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.stroke();
}
const map = canvas(1200, 680);
map.fillStyle = '#16475a';
map.strokeStyle = '#54adbb';
map.lineWidth = 2;
for (const [x, y, r] of [
  [510, 350, 253],
  [917, 419, 105],
  [249, 493, 89],
  [819, 143, 71],
]) {
  for (let k = 0; k < 9; k++) {
    map.beginPath();
    for (let j = 0; j < 360; j++) {
      const a = (j * Math.PI) / 180;
      const d =
        r *
        (1 - k / 10) *
        (1 + 0.13 * Math.sin(5 * a) + 0.08 * Math.sin(13 * a + k * 0.4) + 0.02 * Math.sin(49 * a));
      map.lineTo(x + 1.23 * d * Math.cos(a), y + 0.86 * d * Math.sin(a));
    }
    map.closePath();
    map.fill();
    map.stroke();
    map.strokeStyle = '#348093';
  }
  map.strokeStyle = '#54adbb';
}
const points = [
  [213, 489],
  [412, 350],
  [564, 186],
  [676, 397],
  [914, 441],
];
function draw(t) {
  for (const [i, c] of displays.entries()) {
    const w = c.canvas.width;
    c.fillStyle = '#052233';
    c.fillRect(0, 0, w, 680);
    if (i === 0) c.drawImage(map.canvas, 0, 0);
    c.fillStyle = '#6bccf32b';
    for (let k = 0; k < 1200; k += 40) {
      c.fillRect(k, 0, 1, 680);
      c.fillRect(0, k, w, 1);
    }
    c.fillStyle = cyan;
    c.font = 'bold 26px monospace';
    c.fillText(['NORTHERN COMMAND   /   ISLAND SECTOR', 'AIR SEARCH', 'SYSTEM STATUS'][i], 24, 44);
    if (i === 0) {
      c.strokeStyle = orange;
      c.lineWidth = 3;
      c.setLineDash([9, 8]);
      c.lineDashOffset = -t * 31;
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.stroke();
      c.setLineDash([]);
      for (const [j, [x, y]] of points.entries()) {
        c.fillStyle = orange;
        c.fillRect(x - 8, y - 8, 16, 16);
        ring(c, x, y, 22 + 5 * Math.sin(t * 5 + j));
        c.fillStyle = 'white';
        c.font = 'bold 20px monospace';
        c.fillText(['WEST', 'RELAY', 'NORTH', 'CENTRAL', 'PORT'][j], x + 29, y - 8);
      }
      c.fillStyle = orange;
      c.fillText('●  LIVE TRACKING', 968, 47);
    } else if (i === 1) {
      c.strokeStyle = cyan;
      c.lineWidth = 2;
      for (let j = 1; j <= 5; j++) ring(c, 178, 263, j * 31);
      c.save();
      c.translate(178, 263);
      c.rotate(t * 2);
      for (let k = 0; k < 70; k++) {
        c.rotate(0.016);
        c.fillStyle = 'rgba(61,255,223,' + k / 160 + ')';
        c.fillRect(0, -1, 155, 2);
      }
      c.restore();
      c.fillStyle = orange;
      for (let j = 0; j < 6; j++) c.fillRect(90 + 32 * j, 254 + 82 * Math.cos(j * 5 + t * 0.3), 10, 10);
    }
    for (let j = i === 1 ? 6 : 0; i !== 0 && j < 9; j++) {
      const y = 95 + j * 65;
      c.font = '20px monospace';
      c.fillStyle = cyan;
      c.fillText(
        ['LINK', 'POWER', 'SIGNAL', 'ARRAY', 'UPLINK', 'COMMS', 'TRACK 01', 'TRACK 02', 'TRACK 03'][j],
        27,
        y,
      );
      c.fillStyle = j % 3 ? cyan : orange;
      c.fillRect(27, y + 10, 200 + 90 * Math.sin(t * 2 + j * 7), 11);
    }
    textures[i].needsUpdate = true;
  }
}
const out = canvas(1280, 720);
const shade = out.createRadialGradient(640, 360, 230, 640, 360, 780);
shade.addColorStop(0, '#02091200');
shade.addColorStop(1, '#010813c0');
window.drawFrame = (t) => {
  const p = t / 4.5;
  draw(t);
  alarm.intensity = 22 + 28 * Math.sin(t * 3) ** 4;
  camera.position.set(-2.2 + 2.7 * p, 1.97 + 0.42 * p, 4.65 - 4.15 * p);
  camera.lookAt(0.18, 1.53 + 0.71 * p, -3);
  renderer.render(scene, camera);
  out.drawImage(renderer.domElement, 0, 0);
  out.fillStyle = shade;
  out.fillRect(0, 0, 1280, 720);
  out.fillStyle = 'rgba(2,6,12,' + Math.max(0, 1 - p * 20, (p - 0.94) / 0.06) + ')';
  out.fillRect(0, 0, 1280, 720);
  return out.canvas.toDataURL('image/jpeg', 0.96).split(',')[1];
};
