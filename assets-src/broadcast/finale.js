// Offline cinematic. The same Blender exterior used in the opening is broken into moving masonry.
import * as T from 'three';
export async function shoot({
  renderer,
  scene,
  groups,
  camera,
  sun,
  red,
  blue,
  sky,
  screen,
  ctx,
  loader,
  place,
}) {
  const W = (screen.width = 1280),
    H = (screen.height = 720);
  renderer.setSize(W, H);
  const base = groups[3];
  groups.forEach((o) => (o.visible = o === base));
  const { scene: room } = await loader.loadAsync('/assets-src/broadcast/voss-gallery.glb');
  const head = room.getObjectByName('Voss');
  const coat = room.getObjectByName('Overcoat');
  const pivot = new T.Group();
  room.add(pivot);
  pivot.position.set(0, 1.55, 0);
  pivot.attach(head);
  room.position.set(0, 32, 0);
  scene.add(room);
  const v = (...a) => new T.Vector3(...a);
  room.traverse((m) => {
    if (m.isMesh) {
      m.material.side = T.DoubleSide;
      m.castShadow = true;
    }
  });
  for (const s of [-1, 1])
    for (let i = 0; i < 10; i++)
      place(
        3,
        i % 2 ? 'Offices' : 'Apartments',
        s * (88 + i * 8),
        0,
        -20 - i * 23,
        0.71 + Math.cos(i) * 0.12,
        0.04 * s,
      );
  for (let i = -5; i <= 5; i++) place(3, 'Depot', i * 32, 0, -175 - Math.cos(i * 6) * 12, 0.7, 0.2);
  // The south apron gets its own low tracking shot before the skyline collapses.
  const parked = [];
  for (const side of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const depth = 49 + 23 * j;
      parked.push(place(3, j % 2 ? 'JetB' : 'JetA', side * 25, 0, depth, 1.45, side * 0.47));
      parked.push(place(3, 'Tank', side * 7, 0, depth + 4, 1.18, -0.19 * side));
    }
    place(3, 'Hangar', side * 111, 0, 76, 1.35, -side * 1.57);
    place(3, 'DefenceBattery', side * 59, 0, 34, 1.55, 0.2);
    for (let j = 0; j < 4; j++)
      place(3, 'Tower', side * (99 + 30 * j), 0, -60 + Math.cos(j) * 16, 1.3 + j * 0.19);
  }
  for (const o of parked) o.userData.origin = o.position.clone();
  const backdrop = base.getObjectByName('Highlands');
  if (backdrop) {
    const pos = backdrop.geometry.clone();
    backdrop.geometry = pos;
    const pts = pos.attributes.position;
    for (let i = 0; i < pts.count; i++) {
      const x = pts.getX(i),
        z = pts.getZ(i);
      const edge = Math.max(Math.abs(x) - 185, z - 204, -z - 149);
      pts.setY(i, edge <= 0 ? -0.15 : pts.getY(i) * Math.min(1, edge / 116));
    }
    pos.computeVertexNormals();
    const slab = base.getObjectByName('Hardstand');
    if (slab) slab.scale.set(3.3, 1, 3.3);
  }
  const smash = [];
  for (const o of base.children) {
    if (!o.isMesh || ['Highlands', 'Hardstand', 'Striping'].includes(o.name)) continue;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    o.geometry = g;
    o.frustumCulled = false;
    const p = g.attributes.position;
    smash.push({ p, start: p.array.slice(), o });
  }
  let state = 111;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const brush = c.getContext('2d');
  for (let i = 0; i < 190; i++) {
    const theta = random() * 6.283,
      r = 85 * Math.sqrt(random()),
      x = 128 + Math.cos(theta) * r,
      y = 128 + Math.sin(theta) * r,
      s = (112 - r) * (0.16 + 0.38 * random());
    const col = Math.floor(138 + 95 * random() - y * 0.23);
    const grad = brush.createRadialGradient(x, y, 0, x, y, s);
    grad.addColorStop(0, 'rgba(' + col + ',' + col + ',' + col + ',.85)');
    grad.addColorStop(1, 'rgba(' + col + ',' + col + ',' + col + ',0)');
    brush.fillStyle = grad;
    brush.fillRect(0, 0, 256, 256);
  }
  const cloud = new T.CanvasTexture(c);
  const pools = Array.from({ length: 515 }, (_, i) => {
    const mesh = new T.Sprite(
      new T.SpriteMaterial({ map: cloud, depthWrite: false, transparent: true, fog: false }),
    );
    scene.add(mesh);
    const a = random() * 6.283;
    return {
      mesh,
      i,
      dx: Math.sin(a),
      dz: Math.cos(a),
      r: random(),
      h: random(),
      f: random(),
      spin: random(),
    };
  });
  const flare = new T.PointLight(0xffcb71, 1, 850);
  scene.add(flare);
  const fog = new T.FogExp2(0x9b8278, 0.0024);
  scene.fog = fog;
  const vignette = ctx.createRadialGradient(640, 330, 206, 640, 360, 790);
  vignette.addColorStop(0, '#08142000');
  vignette.addColorStop(1, '#020814ca');
  const clamp = (x) => Math.max(0, Math.min(x, 1));
  const ease = (x) => {
    const u = clamp(x);
    return u * u * (3 - 2 * u);
  };
  function wash(color, alpha) {
    ctx.globalAlpha = clamp(alpha);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  const exterior = base.children.filter((o) => !['Highlands', 'Hardstand', 'Striping'].includes(o.name));
  return (window.drawFrame = (t) => {
    const inside = t < 4.55;
    const apron = !inside && t < 7.35;
    const age = inside ? t - 0.65 : apron ? 3.1 + (t - 4.55) * 0.43 : 2.01 + (t - 7.35) * 0.89;
    const z = -407 + age * 116;
    const hit = inside ? 3.95 : apron ? 6.42 : 8.74;
    const tremor = Math.exp(-Math.abs(t - hit) * 3.1);
    room.visible = inside;
    for (const o of exterior) o.visible = !inside || Math.abs(o.position.x) > 35 || o.position.z < -55;
    const view = inside ? ease(t / 4.55) : apron ? ease((t - 4.55) / 2.8) : ease((t - 7.35) / 4.75);
    if (inside) {
      camera.position.set(-0.83 + view * 0.46, 33.71 + 0.15 * view, 1.46 - 0.59 * view);
      camera.lookAt(0.09, 33.5 + view * 0.23, -0.92);
      camera.fov = 44;
      pivot.rotation.y = -0.75 + 0.97 * ease(t / 1.67) - 0.56 * ease((t - 3.5) / 0.56);
      pivot.rotation.x = -0.04 - 0.24 * ease((t - 1) / 1.82) + 0.49 * ease((t - 3.5) / 0.46);
      coat.rotation.z = 0.05 * ease((t - 3.58) / 0.44);
    } else if (apron) {
      camera.position.set(-3 + view * 14, 20 + view * 15, 148 + 28 * view);
      camera.lookAt(2, 7 + 13 * view, 70);
      camera.fov = 60;
    } else {
      camera.position.set(260 - 185 * view, 174 + view * 176, 246 + view * 221);
      camera.lookAt(0, 22, -28 + view * 80);
      camera.fov = 51;
    }
    for (const o of parked) {
      const pos = o.userData.origin;
      const u = clamp((z - pos.z + 33) / 96);
      o.position.copy(pos);
      o.position.y += Math.sin(Math.PI * u) * (o.name === 'Tank' ? 6 : 21);
      o.position.z += u * 37;
      o.rotation.z = u * (pos.x < 0 ? -1 : 1) * 2.65;
      o.rotation.x = -u * 1.76;
    }
    camera.rotateZ(0.013 * Math.sin(t * 75) * tremor);
    camera.rotateX(0.009 * Math.sin(t * 51) * tremor);
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
    sun.intensity = 3;
    sun.position.set(-38, 61, -77);
    red.position.set(-1, 33.3, 1);
    red.intensity = inside ? 0.54 : 0;
    blue.position.set(1, 33.5, 0.84);
    blue.intensity = inside ? 0.3 : 0;
    flare.position.set(0, 61, Math.min(15, z + 8));
    flare.intensity = age < 0 ? 0 : 180000 + 700000 * Math.exp(-age * 3);
    for (const { p, start, o } of smash) {
      if (inside) continue;
      const dt = Math.max(0, (z - o.position.z + 49) / 116);
      if (!dt) {
        if (o.userData.shattered) {
          p.array.set(start);
          p.needsUpdate = true;
          o.userData.shattered = false;
        }
        continue;
      }
      o.userData.shattered = true;
      for (let i = 0; i < start.length; i += 9) {
        const y = start[i + 1],
          sx = start[i],
          sz = start[i + 2];
        const a = Math.sin(Math.floor(sx / 3) * 71 + Math.floor(sz / 4) * 21 + Math.floor(y / 4) * 62);
        const u = Math.max(0, dt - 0.14 * (a + 1) - sz / 124);
        const h = Math.max(0, Math.min(1, y / 22));
        const spin = u * (a + 0.13) * 2.5;
        for (let k = i; k < i + 9; k += 3) {
          const lift = start[k + 1];
          p.array[k] = start[k] + a * u * (6 + 14 * h);
          p.array[k + 1] = Math.max(
            0.16 + Math.abs(a) * 1.37,
            lift * Math.cos(spin) + u * (2 + 13 * h) - 27 * u * u,
          );
          p.array[k + 2] = start[k + 2] + u * (7 + 18 * h) + lift * Math.sin(spin);
        }
      }
      p.needsUpdate = true;
    }
    for (const { mesh: s, i, dx, dz, r, h, f, spin } of pools) {
      const mat = s.material;
      s.visible = age > 0;
      if (!s.visible) continue;
      const swell = 1 - Math.exp(-age * 2.3);
      mat.rotation = spin * 6 + age * (0.45 - h);
      let size;
      if (i < 195) {
        const cap = i < 130;
        const radius = cap ? 105 * swell * (0.4 + 0.61 * r) : 39 * r;
        const y = cap ? age * 29 + 28 + swell * (48 * h - 8) : age * 29 * h + 27 * f;
        s.position.set(18 + radius * dx, y + 16 * swell, -213 + radius * dz * 0.7);
        size = (cap ? 59 + 104 * f : 40 + 56 * r) * swell;
        const heat = clamp(1.18 - age * 0.22 + r * 0.34 - h * 0.52);
        mat.color.setRGB(0.24 + 7 * heat, 0.13 + 1.09 * heat ** 2, 0.11 + 0.24 * heat ** 5);
        mat.opacity = 0.98;
      } else if (i < 397) {
        const x = (i - 296) * 2.65;
        s.position.set(x, 3 + (inside ? 21 : 8) * h + (10 * f * age) / 5, z - 27 * r - x * x * 0.00052);
        size = (inside ? 39 + 78 * f : 18 + 36 * f) * swell;
        mat.color.setRGB(1.31 + f, 1.01 + f, 0.72 + f);
        mat.opacity = inside ? 0.94 : 0.28;
      } else {
        const x = (i - 453) * 2.1,
          atZ = dz * 125;
        const u = (z - atZ) / 116;
        s.visible = u > 0;
        if (!s.visible) continue;
        size = (18 + h * 25) * Math.min(1, u * 2);
        s.position.set(x, 1 + u * (3 + r * 6), atZ + u * 25);
        mat.color.setRGB(0.46 + f, 0.4 + f, 0.35 + f);
        mat.opacity = clamp(0.76 - u * 0.21);
      }
      s.scale.set(size, size * (0.73 + 0.44 * r), 1);
    }
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, 0, 0);
    wash(vignette, 1);
    if (inside) {
      wash('#fff7e0', Math.exp(-t * 6) + ease((t - 3.58) / 0.71));
      if (t > 0.72 && t < 3.65) wash('#ffdb91', 0.55 * Math.exp(-3 * (t - 0.72)));
    } else wash('#fff9e7', 1 - ease((t - 4.55) / 0.38));
    if (!inside) wash('#ffdfad', 0.29 * Math.exp(-Math.abs(t - hit) * 8));
    wash('#050b12', ease((t - 10.75) / 2.15));
    if (t > 10.86) {
      ctx.globalAlpha = ease((t - 10.86) / 0.9);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb45d';
      ctx.font = 'bold 18px Arial';
      ctx.letterSpacing = '5px';
      ctx.fillText('TRANSMISSION LOST', 640, 317);
      ctx.font = 'bold 54px Arial';
      ctx.fillStyle = '#fff';
      ctx.letterSpacing = '1px';
      ctx.fillText('VOSS HAS FALLEN', 640, 393);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = '#05090d';
    ctx.fillRect(0, 0, W, 32);
    ctx.fillRect(0, H - 32, W, 32);
    return screen.toDataURL('image/jpeg', 0.95).split(',')[1];
  });
}
