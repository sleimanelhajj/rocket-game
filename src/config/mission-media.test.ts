import { readFileSync } from 'node:fs';
import { missionFilms } from './mission-media';
import { TARGETS } from './target-course';

it('uses different films for the runway hangar and maintenance bay', () => {
  expect(TARGETS.slice(14, 16).map(({ id, model, briefing }) => [id, model, briefing ?? model])).toEqual([
    [7, 'Hangar', 'Hangar'],
    [44, 'Hangar', 'Maintenance'],
  ]);
  expect(missionFilms).toContain('Maintenance');
  const clips = ['Hangar', 'Maintenance'].map((name) => {
    const data = readFileSync('public/assets/intel/' + name + '.webm');
    expect(data.includes(Buffer.from('A_OPUS'))).toBe(true);
    expect(data.includes(Buffer.from('V_VP9'))).toBe(true);
    return data;
  });
  expect(clips[0]!.equals(clips[1]!)).toBe(false);
  expect(clips[0]!.length + clips[1]!.length).toBeLessThanOrEqual(1_200_000);
});
