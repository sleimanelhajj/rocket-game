import { TARGETS } from '@/config/target-course';
import { missionFilms } from '@/config/mission-media';
import { readFileSync, readdirSync } from 'node:fs';
it('ships a landscape loading cover and loads it from the initial page', () => {
  expect(readFileSync('index.html', 'utf8')).toContain('loading.jpg');
  expect(readFileSync('src/game/loading.jpg').length).toBeGreaterThan(10000);
  expect(readFileSync('src/game/loading.jpg').length).toBeLessThan(200_000);
});
it('scores every mission film and delivers a thirteen second finale', () => {
  for (const file of readdirSync('public/assets/intel').filter((f) => f.endsWith('.webm'))) {
    const data = readFileSync('public/assets/intel/' + file);
    expect(data.includes(Buffer.from('A_OPUS')), file).toBe(true);
    if (file === 'end.webm') {
      const d = data.indexOf(Buffer.from([0x44, 0x89, 0x88]));
      expect(data.readDoubleBE(d + 3)).toBeGreaterThanOrEqual(13000);
    }
  }
  expect(readFileSync('assets-src/broadcast/sequence.js', 'utf8')).toContain('12 KM');
});

it('delivers exactly the active mission briefings and ending', () => {
  const used = new Set(TARGETS.slice(1).map((t) => t.briefing ?? (t.plot ? 'host' + t.id : t.model)));
  used.add('end');
  expect(new Set(missionFilms)).toEqual(used);
  for (const name of used)
    expect(readFileSync('public/assets/intel/' + name + '.webm').length).toBeGreaterThan(1000);
});
