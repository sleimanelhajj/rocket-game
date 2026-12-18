// Offline scene. Coordinates match the Y-up campaign GLBs. No gameplay code runs here.
import * as T from 'three';
import { GLTFLoader } from '/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
const W = 1600,
  H = 900;
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
const screen = document.createElement('canvas');
screen.width = W;
screen.height = H;
const ctx = screen.getContext('2d');
document.body.appendChild(screen);
const loader = new GLTFLoader();
const models = await Promise.all(
  ['set', 'course-01', 'city', 'launcher-01', 'campaign-fleet', 'civilian-01'].map(
    async (name) =>
      (
        await loader.loadAsync(
          (name === 'set' ? '/assets-src/broadcast/' : '/public/assets/models/') + name + '.glb',
        )
      ).scene,
  ),
);
const portrait = await new T.TextureLoader().loadAsync('/assets-src/broadcast/Voss.png');
portrait.flipY = false;
portrait.colorSpace = T.SRGBColorSpace;
const V = (...a) => new T.Vector3(...a);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(40, W / H, 0.08, 1800);
scene.background = new T.Color(0xcb8765);
const groups = Array.from({ length: 4 }, () => {
  const r = new T.Group();
  scene.add(r);
  return r;
});
function place(i, name, x = 0, y = 0, z = 0, scale = 1, angle = 0) {
  const o = models
    .map((g) => g.getObjectByName(name))
    .find(Boolean)
    .clone();
  o.position.set(x, y, z);
  o.scale.setScalar(scale);
  o.rotation.y = angle;
  o.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  groups[i].add(o);
  return o;
}
const sun = new T.DirectionalLight(0xffba7c, 4.6);
sun.position.set(-80, 34, -83);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.035;
scene.add(sun, sun.target, new T.HemisphereLight(0xa3c8ec, 0x916b52, 1.97));
const red = new T.PointLight(0xff2d0a, 0, 24);
const blue = new T.PointLight(0x52beff, 0, 28);
scene.add(red, blue);
const transmission = place(0, 'Broadcast');
transmission.material = new T.MeshBasicMaterial({
  map: portrait,
  toneMapped: false,
  fog: false,
  side: T.DoubleSide,
});
place(0, 'Ceramic');
place(0, 'Vent');
place(0, 'Glow');
for (const i of [1, 2, 3]) {
  place(i, 'Hardstand');
  place(i, 'Highlands');
  place(i, 'Striping');
}
for (let i = -7; i < 7; i++) {
  const h = 0.55 + 0.35 * Math.sin(3.8 * i);
  place(1, i % 2 ? 'Tower' : 'Offices', i * 36, 0, -125 - Math.sin(i) * 8, h + 0.5);
  place(1, 'Apartments', i * 35, 0, -70, 0.95);
}
place(1, 'DefenceBattery', 0, 0, 0, 1, 0.25);
const dish = place(1, 'Radar', -32, 0, -24, 1, 0.5);
const fragments = dish.geometry.toNonIndexed();
dish.geometry = fragments;
dish.frustumCulled = false;
const points = fragments.attributes.position,
  intact = points.array.slice();
const flash = new T.PointLight(0xff6b1a, 0, 100);
flash.position.set(-30, 12, -19);
groups[1].add(flash);
const texture = document.createElement('canvas');
texture.width = texture.height = 128;
const brush = texture.getContext('2d'),
  g = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
g.addColorStop(0, '#ffffffff');
g.addColorStop(0.3, '#ffffffed');
g.addColorStop(0.75, '#ffffff58');
g.addColorStop(1, '#fff0');
brush.fillStyle = g;
brush.fillRect(0, 0, 128, 128);
const soot = new T.CanvasTexture(texture);
const fire = Array.from({ length: 270 }, (_, i) => {
  const s = new T.Sprite(
    new T.SpriteMaterial({ map: soot, transparent: true, depthWrite: false, fog: false }),
  );
  groups[1].add(s);
  return s;
});
function detonate(t) {
  const age = Math.max(0, t - 9.49);
  flash.intensity = age ? 12000 * Math.exp(-age * 5) : 0;
  if (!age) return;
  for (let i = 0; i < intact.length; i += 9) {
    const y = intact[i + 1],
      a = Math.sin(i * 83.12),
      b = Math.cos(i * 37.3);
    if (y < 0.7) continue;
    for (let k = i; k < i + 9; k += 3) {
      const f = Math.max(0, age - 0.03 * (a + 1));
      points.array[k] = intact[k] + a * (2 + b * 1.4) * f;
      points.array[k + 1] = Math.max(0.35, intact[k + 1] + (b * 4 + 1.1) * f - 13 * f * f);
      points.array[k + 2] = intact[k + 2] + b * (3 + a) * f;
    }
  }
  points.needsUpdate = true;
  fire.forEach((s, i) => {
    const h = (i % 61) / 61,
      u = age - h * 0.23;
    if (u <= 0) {
      s.visible = false;
      return;
    }
    const a = i * 2.4,
      r = (0.3 + 0.7 * Math.abs(Math.sin(i * 135))) * (1 - Math.exp(-4 * u));
    const embers = i > 176;
    const speed = embers ? 23 : 10;
    s.visible = true;
    s.position.set(
      -32 + Math.cos(a) * r * speed,
      7 + Math.sin(i * 3.34) * r * 5 + u * (embers ? 12 : 9) * h - (embers ? 9 * u * u : 0),
      -21 + Math.sin(a) * r * speed,
    );
    const heat = Math.max(0, 1 - u * (1.56 + h));
    s.material.color.setRGB(0.046 + 5 * heat, 0.035 + 2.5 * heat * heat, 0.034 + 1.2 * heat ** 5);
    s.material.opacity = Math.min(1, u * 24) * (embers ? Math.max(0, 1 - u) : 0.78);
    s.scale.setScalar(embers ? 0.09 + 0.32 * h : (2 + 5 * h) * (1 - Math.exp(-8 * u)) * (1 + 0.3 * u));
    if (embers) s.material.color.setRGB(4, 1.3, 0.08);
  });
}
place(1, 'Truck', 24, 0, 2, 1, -0.66);
place(1, 'Tank', -20, 0, 24, 1, 0.25);
place(1, 'StreetLight', 15, 0, 14, 1.5);
place(1, 'StreetLight', 15, 0, 39, 1.5);
place(2, 'launcher_01');
const rocket = place(2, 'Grad', 0, 3.69, 0.85);
rocket.rotation.x = -Math.PI * 0.25;
for (let i = 0; i < 7; i++) place(2, 'Depot', -59 + i * 24, 0, -44, 0.56, 0.1);
place(2, 'Radar', 16, 0, -17, 0.65, 0.38);
place(2, 'Truck', -18, 0, -4, 1, 0.33);
place(2, 'StreetLight', -9, 0, 3, 1.45);
place(2, 'StreetLight', 12, 0, -3, 1.1);
place(3, 'Barracks', 0, 0, 0);
place(3, 'Offices', 0, 0, -7, 1.1);
place(3, 'Radar', 0, 41.7, -7, 0.73, 0.55);
place(3, 'Radar', -32, 0, -17, 0.72);
place(3, 'DefenceSystem', 32, 0, -17, 1);
for (const s of [-1, 1]) {
  place(3, 'Tower', 44 * s, 0, -38, 0.64);
  place(3, 'Tower', 64 * s, 0, -65, 0.92);
  place(3, 'Tank', 25 * s, 0, 37, 1, 0.5 * s);
  for (let i = 0; i < 5; i++) place(3, 'StreetLight', 9 * s, 0, 33 + 10 * i, 1.4);
}
const sky = new T.Mesh(
  new T.SphereGeometry(1200, 48, 24),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { sunDir: { value: sun.position.clone().normalize() } },
    vertexShader:
      'varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 ray;
 uniform vec3 sunDir;
 float hash(vec2 p){return fract(sin(dot(p,vec2(35.2,107.3)))*49751.45);}
 float noise(vec2 p){vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);}
 void main(){
 vec3 d=normalize(ray);float h=max(.0,d.y),a=length(d-sunDir);
 vec2 p=d.xz/(h+.16)*2.;
 float v=0.;float w=.55;
 for(int i=0;i<6;i++){v+=noise(p)*w;p=p*2.13+12.34;w*=.5;}
 vec3 base=mix(vec3(1.5,.61,.31),vec3(.04,.13,.26),smoothstep(-.06,.48,h));
 vec3 cloud=mix(vec3(.035,.062,.096),vec3(.69,.32,.21),smoothstep(.68,.38,v));
 gl_FragColor=vec4(mix(base,cloud,.78*smoothstep(.34,.61,v))+vec3(2.,.7,.24)*(.18/(a+.05)+10.*(1.-smoothstep(.026,.031,a))),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  }),
);
scene.add(sky);
let seed = 32;
const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const dust = Array.from({ length: 220 }, () => [rnd(), rnd(), rnd(), rnd()]);
const shots = [
  [0, 4.55, [-3, 1.6, 16.8], [0.6, 0.25, 12.4], [0, 0.05, 0], [0, 0.29, 0], 38],
  [4.55, 8.85, [-41, 15, 49], [6, 11, 33], [0, 6, 0], [-4, 6.8, -3], 42],
  [8.85, 11.05, [-13, 8, 26], [-22, 5.2, 19], [-15, 6.5, -5], [-23, 8, -13], 40],
  [11.05, 13.32, [5.8, 2.75, 3.68], [3.7, 4.12, 2.46], [0, 3.53, 0.44], [0, 3.82, 1.1], 43],
  [13.32, 18, [92, 47, 167], [29, 15, 107], [0, 23, -7], [0, 23, -6], 36],
];
const lines = [
  [0.4, 4.36, 'This island belongs to me.'],
  [4.8, 8.58, 'My guns are trained on your last launch site.'],
  [9, 11.4, 'Go on, destroy my radar,'],
  [11.4, 14.8, 'my buildings, my command centers!'],
  [15, 17.61, 'You won’t stop me!'],
];
const fog = new T.FogExp2(0xc7947a, 0.006);
const shade = ctx.createLinearGradient(0, 0, 0, H);
shade.addColorStop(0, '#000a');
shade.addColorStop(0.3, '#0000');
shade.addColorStop(0.57, '#0000');
shade.addColorStop(1, '#02070eed');
const vignette = ctx.createRadialGradient(W / 2, H / 2, 310, W / 2, H / 2, 915);
vignette.addColorStop(0, '#00142800');
vignette.addColorStop(1, '#001025ab');
window.drawFrame = (t) => {
  const shot = shots.findIndex((a) => t < a[1]);
  const [start, end, eye0, eye1, target0, target1, fov] = shots[shot];
  const i = [0, 1, 1, 2, 3][shot],
    u = (t - start) / (end - start);
  groups.forEach((o, j) => (o.visible = i === j));
  sky.visible = i !== 0;
  sky.position.copy(camera.position);
  scene.fog = i ? fog : null;
  fog.density = [0, 0.006, 0.011, 0.0037][i];
  const frustum = [11, 66, 9, 75][i];
  Object.assign(sun.shadow.camera, {
    top: frustum,
    bottom: -frustum,
    left: -frustum,
    right: frustum,
    near: 0.1,
    far: 260,
  });
  sun.shadow.camera.updateProjectionMatrix();
  const mix = (a, b) => V(...a).lerp(V(...b), u);
  camera.position.copy(mix(eye0, eye1));
  camera.position.y += Math.sin(Math.PI * u) * 0.065;
  camera.lookAt(mix(target0, target1));
  camera.fov = fov;
  camera.updateProjectionMatrix();
  sun.intensity = [0.12, 5.7, 6.8, 5.8][i];
  red.position.copy([V(-7, -2, 2.7), V(-4, 9, 0), V(-1, 3, 2), V(0, 39, 6)][i]);
  blue.position.copy([V(6, 4, 3), V(1, 9, 5), V(2, 4, -1), V(12, 16, 0)][i]);
  red.intensity = [180, 64, 3, 650][i] * (0.1 + 0.9 * Math.pow(Math.max(0, Math.sin(t * 5)), 4));
  blue.intensity = [95, 250, 6, 300][i];
  if (t >= 9.49 && t < 11.05) detonate(t);
  else for (const s of fire) s.visible = false;
  renderer.render(scene, camera);
  ctx.fillStyle = '#060910';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(renderer.domElement, 0, 0);
  if (t > 9.49 && t < 9.95) {
    ctx.fillStyle = 'rgba(255,190,90,' + 0.77 * Math.exp(-(t - 9.49) * 15) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
  if (i === 0) {
    ctx.fillStyle = '#0000001a';
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
    ctx.fillStyle = '#9beaff12';
    ctx.fillRect(0, ((t * 395) % 1100) - 135, W, 79);
  }
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  for (const [x, y, size, speed] of dust) {
    const xx = (x * W + t * 38 * speed + 0.3 * t * size) % W,
      yy = ((1 + y) * H - t * 31 * speed + 12 * Math.sin(t + 24 * x)) % H;
    ctx.fillStyle = 'rgba(255,209,141,' + 0.38 * size * size + ')';
    ctx.beginPath();
    ctx.arc(xx, yy, 1.8 * size + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#05090d';
  ctx.fillRect(0, 0, W, 43);
  ctx.fillRect(0, H - 43, W, 43);
  const label = ['MARSHAL VOSS', 'DUNROCK', 'DUNROCK', 'LAUNCH SITE 01', 'VOSS CITADEL'][shot];
  const note = [
    'OCCUPATION BROADCAST',
    'OCCUPIED DISTRICT',
    'OCCUPIED DISTRICT',
    'SOUTHERN HIGHLANDS',
    'NORTH RIDGE    /    12 KM',
  ][shot];
  const opacity = Math.min(1, Math.max(0, (t - (shot === 2 ? 4.55 : start)) / 0.3));
  ctx.globalAlpha = opacity;
  ctx.fillStyle = '#ffb053';
  ctx.fillRect(80, 96, 5, 67);
  ctx.letterSpacing = '4px';
  ctx.textAlign = 'left';
  ctx.font = 'bold 31px Arial';
  ctx.fillStyle = 'white';
  ctx.fillText(label, 105, 123);
  ctx.font = 'bold 19px Arial';
  ctx.fillStyle = '#ffbf78';
  ctx.fillText(note, 105, 160);
  ctx.globalAlpha = 1;
  ctx.letterSpacing = '0px';
  for (const [a, b, words] of lines)
    if (t >= a && t < b) {
      ctx.textAlign = 'center';
      ctx.font = '600 44px Segoe UI';
      ctx.fillStyle = 'white';
      ctx.shadowColor = 'black';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#0009';
      ctx.strokeText(words, W / 2, 789);
      ctx.fillText(words, W / 2, 789);
      ctx.shadowBlur = 0;
    }
  ctx.fillStyle = 'rgba(0,0,0,' + Math.min(1, Math.max(0, 1 - t * 5, (t - 17.55) / 0.45)) + ')';
  ctx.fillRect(0, 0, W, H);
  return screen.toDataURL('image/jpeg', 0.95).split(',')[1];
};
if (location.search === '?intel') {
  window.drawFrame = undefined;
  await (
    await import('./intel.js')
  ).intel({ renderer, scene, groups, place, camera, sun, red, blue, sky, transmission, screen, ctx });
}

if (location.search === '?finale') {
  window.drawFrame = undefined;
  await (await import('./finale.js')).shoot({renderer, scene, groups, camera, sun, red, blue, sky, screen, ctx, loader, place});
}
