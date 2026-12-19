import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Mesh, PerspectiveCamera, Scene, Sprite, Vector3 } from 'three/webgpu';
import { TARGETS } from '@/config/target-course';
import { createBaseDefenceView } from './base-defence-view';

const target = { ...TARGETS.find((t) => t.id === 7)!, x: 100, y: 40, z: -6000, range: 6000 };
const player = new Vector3(100, 400, 0);

it('shows a side silhouette and a sweeping trail in the Low chase view', () => {
  const scene = new Scene();
  const view = createBaseDefenceView(scene);
  const shot = scene.getObjectByName('Base interceptor')!;
  const camera = new PerspectiveCamera(60, 16 / 9, 0.5, 3600);
  camera.position.copy(player).add(new Vector3(0, 3, 18));
  camera.updateMatrixWorld();
  const screen = (v: Vector3) => v.project(camera).multiply(new Vector3(640, 360, 0));
  const at = (time: number) => {
    view.update(target, player, 'incoming', time);
    scene.updateMatrixWorld();
    return screen(shot.position.clone());
  };
  at(0.15);
  expect(shot.position.distanceTo(player)).toBeLessThan(camera.far);
  expect(at(0.5).x).toBeLessThan(-85);
  expect(at(0.8).x).toBeGreaterThan(80);
  const centre = at(2 / 3);
  const nose = screen(shot.localToWorld(new Vector3(0, 0, 6.825)));
  const tail = screen(shot.localToWorld(new Vector3(0, 0, -6.825)));
  expect(nose.distanceTo(tail)).toBeGreaterThan(36);
  const sprites = shot.children.filter((child) => child instanceof Sprite);
  expect(sprites).toHaveLength(14);
  const wake = sprites.map((sprite) => screen(sprite.getWorldPosition(new Vector3())));
  expect(wake.at(-1)!.distanceTo(centre)).toBeGreaterThan(95);
  const orientation = shot.quaternion.clone();
  view.update(target, player, 'evaded', 2 / 3, 0);
  expect(shot.quaternion.angleTo(orientation)).toBeLessThan(1e-6);
  expect(sprites.map((sprite) => screen(sprite.getWorldPosition(new Vector3())))).toEqual(wake);
  view.dispose();
});

it('clones the shipped Grad, rises from the objective and leaves the fleet intact', async () => {
  const bytes = readFileSync('public/assets/models/campaign-fleet.glb');
  const fleet = (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')).scene;
  const original = fleet.getObjectByName('Grad')!;
  const scene = new Scene();
  const view = createBaseDefenceView(scene, fleet);
  const body = scene.getObjectByName('Grad')!;
  expect(body).not.toBe(original);
  expect(body.getObjectByName('GradFin0')).toBeDefined();
  const geometry = (body.getObjectByName('GradFin0') as Mesh).geometry;
  const disposed = vi.spyOn(geometry, 'dispose');
  view.update(target, player, 'incoming', 0);
  const launch = body.getWorldPosition(new Vector3());
  expect(launch.x).toBe(target.x);
  expect(launch.z).toBe(target.z);
  expect(launch.y).toBeGreaterThan(target.y);
  view.update(target, player, 'incoming', 0.5);
  expect(body.getWorldPosition(new Vector3()).y).toBeGreaterThan(player.y);
  const sprites: Sprite[] = [];
  scene.traverseVisible((node) => {
    if (node instanceof Sprite) sprites.push(node);
  });
  expect(sprites.length).toBeGreaterThan(4);
  const texture = vi.spyOn(sprites[0]!.material.map!, 'dispose');
  view.update(target, player, 'incoming', 1);
  expect(body.getWorldPosition(new Vector3()).distanceTo(player)).toBeLessThan(0.01);
  view.dispose();
  expect(scene.children).toHaveLength(0);
  expect(texture).toHaveBeenCalledOnce();
  expect(disposed).not.toHaveBeenCalled();
});

it.each([0.15, 0.95])('continues a dodge at %f and flies past without prior frames', (progress) => {
  const scene = new Scene();
  const view = createBaseDefenceView(scene);
  const shot = scene.getObjectByName('Base interceptor')!;
  view.update(target, player, 'incoming', progress);
  const start = shot.position.clone();
  view.update(target, player, 'evaded', progress, 0.9);
  expect(shot.position.z).toBeGreaterThan(player.z);
  expect(Math.abs(shot.position.x - player.x)).toBeGreaterThan(5);
  view.update(target, player, 'evaded', progress, 0);
  expect(shot.position).toEqual(start);
  const group = scene.children[0]!;
  expect(group.visible).toBe(true);
  view.update(target, player, 'evaded', progress, 1);
  expect(group.visible).toBe(false);
  for (const phase of ['idle', 'scan', 'clear', 'hit'] as const) {
    view.update(target, player, 'incoming', 0.2);
    view.update(target, player, phase, 0);
    expect(group.visible).toBe(false);
  }
  view.update(undefined, player, 'incoming', 0.2);
  expect(group.visible).toBe(false);
  view.dispose();
});
