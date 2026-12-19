// @vitest-environment jsdom
import { signal } from '@preact/signals';
import { briefing, victoryWash, missionVolume } from './intro';
import { DEFAULT_SETTINGS } from '@/config/settings-defaults';
import { TARGETS } from '@/config/target-course';

it('omits the protection order when the district has no surviving landmark', async () => {
  const next = { ...TARGETS.find((t) => t.id === 12)!, x: 0, y: 0, z: -1000, range: 1000 };
  const done = briefing(document.body, signal(false), 1, next, undefined, false);
  expect(document.querySelector('.mission-film')?.textContent).not.toContain('blue building');
  document.querySelector('video')!.dispatchEvent(new Event('ended'));
  await done;
});

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
});
afterEach(() => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it('keeps the opening at the requested volume', async () => {
  const done = briefing(document.body, signal(false), 0.8);
  const video = document.querySelector('video')!;
  expect(video.volume).toBe(0.8);
  video.dispatchEvent(new Event('ended'));
  await done;
});

it('trims the finale by 2 dB after effects volume, holds one wash and follows portal mute', async () => {
  const muted = signal(false);
  const volume = missionVolume({ ...DEFAULT_SETTINGS, masterVolume: 0.7, effectsVolume: 0.4 });
  const wash = victoryWash(document.body, false);
  const done = briefing(document.body, muted, volume, null, wash);
  const video = document.querySelector('video')!;
  expect(document.querySelector('.mission-film')).toBeNull();
  expect(video.src).toContain('end.webm');
  expect(video.volume).toBeCloseTo(0.28 * 0.794328, 6);
  expect(video.muted).toBe(false);
  expect(wash.isConnected).toBe(true);
  video.dispatchEvent(new Event('playing'));
  expect(wash.isConnected).toBe(false);
  muted.value = true;
  expect(video.muted).toBe(true);
  muted.value = false;
  expect(video.muted).toBe(false);
  video.dispatchEvent(new Event('ended'));
  await done;
});
it('dims the wash and recovers sound from a blocked autoplay attempt', async () => {
  const wash = victoryWash(document.body, true);
  expect(Number(wash.style.opacity)).toBeLessThan(0.4);
  const play = vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new Error());
  const done = briefing(document.body, signal(false), 1, null, wash);
  const video = document.querySelector('video')!;
  await Promise.resolve();
  expect(video.muted).toBe(true);
  expect(play).toHaveBeenCalledTimes(2);
  const sound = document.querySelector('button')!;
  expect(sound.hidden).toBe(false);
  sound.click();
  expect(video.muted).toBe(false);
  expect(video.volume).toBeCloseTo(0.794328, 6);
  video.dispatchEvent(new Event('error'));
  await done;
  expect(wash.isConnected).toBe(false);
});

it('keeps a mission muted at zero effects volume even when the portal unmutes', async () => {
  const muted = signal(true);
  const done = briefing(document.body, muted, missionVolume({ ...DEFAULT_SETTINGS, effectsVolume: 0 }), null);
  const video = document.querySelector('video')!;
  muted.value = false;
  expect(video.muted).toBe(true);
  expect(video.volume).toBe(0);
  expect(document.querySelector('button')!.hidden).toBe(true);
  video.dispatchEvent(new Event('ended'));
  await done;
});
