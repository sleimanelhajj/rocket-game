import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d');
}

export async function build(key) {
  const lab = key === 'Research';
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(45, 16 / 9, 0.03, 40);
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(1280, 720);
  const room = (
    await new GLTFLoader().loadAsync('/assets-src/broadcast/' + (lab ? 'research' : 'command') + '.glb')
  ).scene;
  scene.add(room, new T.HemisphereLight(0xdaeaff, 0x607494, lab ? 1.5 : 1));
  const palette = lab
    ? {
        porcelain: 0xc6dade,
        steel: 0x546678,
        graphite: 0x18253a,
        ice: 0xd8ffff,
        mint: 0x23ffd1,
        gold: 0xff9227,
      }
    : {
        wall: 0x594650,
        deck: 0x231c31,
        steel: 0x796679,
        black: 0x17172a,
        keys: 0x77728d,
        light: 0xffdb9f,
        amber: 0xff5628,
      };
  for (const [name, color] of Object.entries(palette)) {
    room.getObjectByName(name).material = ['ice', 'mint', 'gold', 'light', 'amber'].includes(name)
      ? new T.MeshBasicMaterial({ color })
      : new T.MeshStandardMaterial({ color, roughness: 0.42 });
  }
  function lamp(x, y, z, color, power) {
    const l = new T.PointLight(color, power, 9);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  }
  for (const s of [-1, 1]) {
    lamp(3 * s, 3.75, -2, lab ? 0xaaffff : 0xff9858, 18);
    lamp(3 * s, 3.8, 2, lab ? 0xdbedff : 0xff7932, 22);
  }
  const pulse = lamp(0, 2, 0.2, lab ? 0x21ffbc : 0x41baff, 9);
  function mesh(g, mat, x, y, z, parent = scene) {
    const m = new T.Mesh(g, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  const screens = [];
  function panel(x, y, z, w, h, i) {
    const c = canvas(640, 400),
      map = new T.CanvasTexture(c.canvas);
    map.colorSpace = T.SRGBColorSpace;
    mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }), x, y, z);
    screens.push((t) => {
      c.fillStyle = '#071831';
      c.fillRect(0, 0, 640, 400);
      c.fillStyle = '#1d3e52';
      for (let j = 0; j < 640; j += 25) {
        c.fillRect(j, 0, 1, 400);
        c.fillRect(0, j, 640, 1);
      }
      c.fillStyle = lab ? '#71ffe2' : '#ffbe76';
      c.font = 'bold 30px monospace';
      c.fillText(
        (lab
          ? ['MASS SPECTRUM', 'CORE ANALYSIS', 'ENERGY FLUX', 'STABILITY']
          : ['DISTRICT CONTROL', 'UPLINK', 'POWER GRID'])[i],
        22,
        42,
      );
      if (!lab && !i) {
        for (let a = 0; a < 15; a++)
          for (let b = 0; b < 8; b++) {
            c.fillStyle = (a + b) % 5 ? '#265675' : '#367197';
            c.fillRect(24 + a * 40, 67 + b * 39, 35, 33);
          }
        for (let j = 0; j < 4; j++) {
          const x = 80 + j * 152,
            y = 200 + 80 * Math.sin(5 * j);
          c.strokeStyle = '#ff8740';
          c.lineWidth = 3;
          c.beginPath();
          c.arc(x, y, 22 + 9 * Math.sin(4 * t + j), 0, 7);
          c.stroke();
          c.fillStyle = 'white';
          c.fillRect(x - 6, y - 6, 12, 12);
          c.fillRect(x + 18 * Math.cos(t * 2), y + 18 * Math.sin(t * 2), 4, 4);
        }
      } else
        for (let j = 0; j < 72; j++) {
          const a = j * 0.18 + t * 2 + i;
          c.fillStyle = j % 13 ? '#46e9db' : '#ff863f';
          c.fillRect(32 + j * 8, 360, 5, -25 - 139 * Math.sin(a) ** 4 - 102 * Math.cos(a * 3) ** 8);
          c.fillStyle = '#ff9452';
          c.fillRect(32 + j * 8, 125 + 44 * Math.sin(a * 2), 7, 5);
        }
      map.needsUpdate = true;
    });
    return map;
  }
  const rig = new T.Group();
  scene.add(rig);
  const glow = (color) => new T.MeshBasicMaterial({ color });
  const ring = (r, width, color, y) => {
    const m = mesh(new T.TorusGeometry(r, width, 10, 96), glow(color), 0, y, 0);
    m.rotation.x = Math.PI / 2;
    return m;
  };
  let scan;
  if (lab) {
    [-3.95, -1.85, 1.85, 3.95].forEach((x, i) => panel(x, 2.6, -3.58, 1.89, 1.31, i));
    rig.position.y = 2.6;
    const core = mesh(
      new T.OctahedronGeometry(0.55),
      new T.MeshStandardMaterial({ color: 0xff7610, emissive: 0xad2410, flatShading: true }),
      0,
      0,
      0,
      rig,
    );
    core.scale.y = 1.55;
    rig
      .add(
        new T.LineSegments(new T.EdgesGeometry(core.geometry), new T.LineBasicMaterial({ color: 0xffefa3 })),
      )
      .children.at(-1).scale.y = 1.55;
    for (let j = 0; j < 3; j++) {
      const m = mesh(
        new T.TorusGeometry(0.89 + j * 0.04, 0.017, 8, 96),
        glow(j === 1 ? 0xffad39 : 0x82fff5),
        0,
        0,
        0,
        rig,
      );
      m.rotation.set(0.45 + j * 0.95, j * 1.3, 0);
    }
    scan = ring(1.04, 0.042, 0xffffff, 2);
    mesh(
      new T.CylinderGeometry(1, 1, 2.78, 96, 1, true),
      new T.MeshBasicMaterial({ color: 0x50ffdb, transparent: true, opacity: 0.09, depthWrite: false }),
      0,
      2.68,
      0,
    );
    lamp(0, 2.7, 1.6, 0xff8f27, 4);
  } else {
    const maps = [
      panel(0, 2.4, -4.14, 5.3, 3, 0),
      panel(-3.55, 2.4, -4.14, 1.59, 3, 1),
      panel(3.55, 2.4, -4.14, 1.59, 3, 2),
    ];
    for (const x of [-4, -1.95, 1.95, 4])
      for (const z of [-1.35, 1.65])
        for (const s of [-1, 1])
          mesh(
            new T.PlaneGeometry(0.855, 0.505),
            new T.MeshBasicMaterial({ map: maps[s < 0 ? 0 : 2] }),
            x + s * 0.47,
            1.23,
            z - 0.195,
          );
    mesh(
      new T.CylinderGeometry(1.1, 0.7, 1.1, 64),
      new T.MeshStandardMaterial({ color: 0x243352 }),
      0,
      0.55,
      0,
    );
    ring(1.1, 0.03, 0xff782b, 1.1);
    ring(0.98, 0.015, 0x71edff, 1.11);
    scan = ring(0.8, 0.014, 0x89efff, 1.4);
    rig.position.y = 1.15;
    for (let a = -4; a <= 4; a++)
      for (let b = -4; b <= 4; b++) {
        if (a * a + b * b > 20 || (a + b * 2) % 4 === 1) continue;
        const h = 0.1 + Math.abs(Math.sin(a * 3 + b * 7)) * 0.42 + 1 / (1 + a * a + b * b);
        const g = new T.BoxGeometry(0.145, h, 0.145),
          color = a || b ? 0x166f99 : 0xff7125;
        const tower = mesh(
          g,
          new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.63 }),
          a * 0.192,
          h / 2,
          b * 0.192,
          rig,
        );
        tower.add(
          new T.LineSegments(
            new T.EdgesGeometry(g),
            new T.LineBasicMaterial({
              color: a || b ? 0x8ef5ff : 0xffce89,
              transparent: true,
              opacity: 0.65,
            }),
          ),
        );
      }
  }
  const out = canvas(1280, 720);
  const shade = out.createRadialGradient(640, 360, 230, 640, 360, 770);
  shade.addColorStop(0, '#01071700');
  shade.addColorStop(1, '#020314c0');
  return (n) => {
    const p = n / 107,
      t = n / 24;
    screens.forEach((draw) => draw(t));
    rig.rotation.y = t * (lab ? 1.2 : 0.33);
    scan.position.y = lab ? 2.65 + 1.1 * Math.cos(t * 2.4) : 1.7 + 0.5 * Math.cos(t * 3);
    pulse.position.y = scan.position.y;
    if (lab) cam.position.set(-2.4 + 4 * p, 1.65 + 1.4 * p, 5.6 - 2.45 * p);
    else cam.position.set(2.35 - 3.6 * p, 2.25 + 1.15 * p, 5.3 - 2.45 * p);
    cam.lookAt(0, lab ? 2.45 : 1.73, lab ? 0 : -0.38);
    renderer.render(scene, cam);
    out.drawImage(renderer.domElement, 0, 0);
    out.globalCompositeOperation = 'screen';
    out.filter = 'blur(10px)';
    out.globalAlpha = 0.26;
    out.drawImage(renderer.domElement, 0, 0);
    out.globalAlpha = 1;
    out.filter = 'none';
    out.globalCompositeOperation = 'source-over';
    out.fillStyle = shade;
    out.fillRect(0, 0, 1280, 720);
    out.fillStyle = 'rgba(0,0,0,' + Math.max(0, 1 - n / 6, (n - 101) / 7) + ')';
    out.fillRect(0, 0, 1280, 720);
    return out.canvas.toDataURL('image/jpeg', 0.96).split(',')[1];
  };
}
