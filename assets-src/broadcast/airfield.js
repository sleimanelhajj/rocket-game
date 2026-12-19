// Offline airfield unit for the equipment briefings. See docs/specs/airfield-films.md.
import * as T from 'three';

export function airfieldSet({ groups, place, scene, sun, camera, sky, renderer, screen, ctx, vignette }) {
  const set = new T.Group();
  const index = groups.push(set) - 1;
  scene.add(set);
  place(index, 'Highlands', 100, -4, -720).scale.set(2, 0.52, 1);
  // Close the western horizon beneath the low sun beyond the runway's end.
  const ridge = new T.PlaneGeometry(1500, 350, 100, 12);
  const relief = ridge.attributes.position;
  for (let i = 0; i < relief.count; i++) {
    const z = relief.getX(i);
    const slope = (relief.getY(i) + 175) / 350;
    const peak = 124 + 34 * Math.sin(z / 90) + 16 * Math.sin(z / 26) + 8 * Math.sin(i * 39);
    relief.setXYZ(i, -558 - 350 * slope, slope * peak - 3, z);
  }
  set.add(
    new T.Mesh(
      ridge,
      new T.MeshStandardMaterial({
        color: 0x514c45,
        side: T.DoubleSide,
        flatShading: true,
      }),
    ),
  );
  const ground = new T.PlaneGeometry(2400, 2000, 240, 200);
  const points = ground.attributes.position;
  const grass = new T.Color(0x485234);
  const colors = [];
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i);
    const y = points.getY(i);
    const tone = 0.85 + 0.16 * Math.sin(i * 395.2) + 0.24 * Math.sin(x / 68 + Math.sin(y / 117));
    colors.push(grass.r * tone, grass.g * tone, grass.b * tone);
  }
  ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const verge = new T.Mesh(ground, new T.MeshStandardMaterial({ vertexColors: true }));
  verge.rotation.x = -Math.PI / 2;
  verge.position.y = -0.12;
  set.add(verge);
  place(index, 'Hangar');
  place(index, 'RunwayExtension');
  place(index, 'JetA', -18, 0.1, 5);
  place(index, 'JetB', 18, 0.1, 5);
  place(index, 'Maintenance', 410);
  place(index, 'JetB', 410, 0.1, 5);
  // Soft contact under each wheel and the belly in the shaded bays.
  const mask = document.createElement('canvas');
  mask.width = mask.height = 128;
  const brush = mask.getContext('2d');
  const falloff = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
  falloff.addColorStop(0, '#020b14dc');
  falloff.addColorStop(1, '#020b1400');
  brush.fillStyle = falloff;
  brush.fillRect(0, 0, 128, 128);
  const texture = new T.CanvasTexture(mask);
  const patch = new T.PlaneGeometry();
  function contact(x, z, w, d, opacity) {
    const m = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity });
    const shadow = new T.Mesh(patch, m);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(w, d, 1);
    shadow.position.set(x, 0.097, z);
    set.add(shadow);
  }
  for (const x of [-18, 18, 410]) {
    contact(x, 5, 10, 22, 0.69);
    contact(x, 3, 19, 9, 0.42);
    contact(x, 10.92, 1.8, 2.1, 1);
    for (const side of [1, -1]) contact(x + side * 1.97, 2.88, 2.6, 3, 1);
    const strip = new T.PointLight(0xb0eaff, 325, 32);
    strip.position.set(x, 11, 9);
    set.add(strip);
  }
  const work = new T.PointLight(0xffbb68, 165, 24);
  work.position.set(422, 6, 14);
  set.add(work);
  const fog = new T.FogExp2(0xe1aa8c, 0.002);
  return (key, frame, total) => {
    groups.forEach((g) => (g.visible = g === set));
    const shop = key === 'Maintenance';
    const wide = !shop && frame < 25;
    const p = frame / (total - 1);
    const anchor = shop ? 410 : 0;
    const f = wide ? 188 : shop ? 35 : 64;
    if (shop) {
      camera.position.set(429 - 14 * p, 5.6 - 3 * p, 22 + 5 * p);
      camera.lookAt(417 - 10 * p, 1.25, 8);
      camera.fov = 44;
    } else if (wide) {
      const t = frame / 24;
      camera.position.set(591 - 103 * t, 83 - 23 * t, 182 + 12 * t);
      camera.lookAt(260 - 118 * t, 0, 94);
      camera.fov = 37;
    } else {
      const t = (frame - 25) / (total - 26);
      camera.position.set(-19 + 23 * t, 11 - 6 * t, 59 - 12 * t);
      camera.lookAt(-2 + 3 * t, 3, 4);
      camera.fov = 41;
    }
    const near = camera.near;
    camera.near = wide ? 4 : 0.5;
    camera.updateProjectionMatrix();
    sky.visible = true;
    sky.scale.setScalar(1.46);
    sky.position.copy(camera.position);
    scene.fog = fog;
    fog.density = wide ? 0.0016 : 0.0038;
    const shadow = sun.shadow.camera;
    const saved = { position: sun.position.clone(), target: sun.target.position.clone(), far: shadow.far };
    sun.target.position.set(anchor, 0, 0);
    sun.position.set(anchor - 62, 83, 139);
    sun.intensity = 4.5;
    Object.assign(shadow, { left: -f, right: f, top: f, bottom: -f, far: 460 });
    shadow.updateProjectionMatrix();
    renderer.render(scene, camera);
    sky.scale.setScalar(1);
    camera.near = near;
    sun.position.copy(saved.position);
    sun.target.position.copy(saved.target);
    shadow.far = saved.far;
    ctx.drawImage(renderer.domElement, 0, 0);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, screen.width, screen.height);
    ctx.fillStyle = 'rgba(4,8,12,' + Math.max(0, 1 - p * 20, (p - 0.94) / 0.06) + ')';
    ctx.fillRect(0, 0, screen.width, screen.height);
    return screen.toDataURL('image/jpeg', 0.95).split(',')[1];
  };
}
