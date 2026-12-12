import { describe, expect, it } from 'vitest';
import { effect } from '@preact/signals';
import { createHudPublisher, createHudStore, HUD_PUBLISH_HZ, INITIAL_HUD } from './hud-store';

describe('createHudStore', () => {
  it('starts from initial values', () => {
    const hud = createHudStore();
    expect(hud.speedMps.value).toBe(INITIAL_HUD.speedMps);
    expect(hud.phase.value).toBe(INITIAL_HUD.phase);
  });

  it('publishes a partial snapshot in one batch', () => {
    const hud = createHudStore();
    let runs = 0;
    const stop = effect(() => {
      void hud.speedMps.value;
      void hud.altitudeM.value;
      runs++;
    });
    hud.publish({ speedMps: 200, altitudeM: 1500 });
    stop();
    expect(runs).toBe(2); // initial + one batched update
    expect(hud.speedMps.value).toBe(200);
    expect(hud.altitudeM.value).toBe(1500);
  });

  it('reset restores initial values', () => {
    const hud = createHudStore();
    hud.publish({ fuelFraction: 0.1, phase: 'coast' });
    hud.reset();
    expect(hud.fuelFraction.value).toBe(INITIAL_HUD.fuelFraction);
    expect(hud.phase.value).toBe(INITIAL_HUD.phase);
  });
});

describe('createHudPublisher', () => {
  it('counts every frame between publications and reflects a stall in the next sample', () => {
    const hud = createHudStore();
    const pub = createHudPublisher(hud);
    const build = () => ({});
    for (let ms = 0; ms <= 500; ms += 5) pub.maybePublish(ms, build);
    expect(hud.fps.value).toBe(200);
    pub.publishNow({ phase: 'crashed' });
    pub.maybePublish(1500, build);
    expect(hud.fps.value).toBe(1);
    for (const ms of [1510, 1520, 1750, 2000]) pub.maybePublish(ms, build);
    expect(hud.fps.value).toBe(8);
  });

  it('discards the hidden interval when measuring the next visible frames', () => {
    const hud = createHudStore();
    const pub = createHudPublisher(hud);
    const build = () => ({});
    pub.maybePublish(0, build);
    pub.resetFrameRate();
    for (let ms = 10000; ms <= 10500; ms += 25) pub.maybePublish(ms, build);
    expect(hud.fps.value).toBe(40);
  });

  it(`publishes at most ${HUD_PUBLISH_HZ} times per second`, () => {
    const hud = createHudStore();
    const pub = createHudPublisher(hud);
    let published = 0;
    const frameMs = 1000 / 60;
    for (let i = 0; i < 60; i++) {
      if (pub.maybePublish(i * frameMs, () => ({ speedMps: i }))) published++;
    }
    expect(published).toBeLessThanOrEqual(HUD_PUBLISH_HZ);
    expect(published).toBeGreaterThanOrEqual(HUD_PUBLISH_HZ - 1);
  });

  it('always publishes the first call and forced calls', () => {
    const hud = createHudStore();
    const pub = createHudPublisher(hud);
    expect(pub.maybePublish(0, () => ({ speedMps: 1 }))).toBe(true);
    expect(pub.maybePublish(1, () => ({ speedMps: 2 }))).toBe(false);
    pub.publishNow({ speedMps: 3 });
    expect(hud.speedMps.value).toBe(3);
  });
});
