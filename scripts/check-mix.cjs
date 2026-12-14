/** Run with node scripts/check-mix.cjs [output-dir] from the game folder.
 * Requires local Chrome and playwright-core. Set PLAYWRIGHT_CORE to its absolute
 * module path when installed outside this project. No live game or server needed.
 */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { build } = require('vite');
const root = path.resolve(__dirname, '..');
const outDir = path.resolve(root, process.argv[2] || 'dist/audio-check');

async function bundle(file, name) {
  const result = await build({
    root,
    configFile: false,
    logLevel: 'warn',
    build: {
      lib: { entry: path.resolve(root, 'src/game', file), name, formats: ['iife'] },
      write: false,
      minify: false,
    },
  });
  return (Array.isArray(result) ? result[0] : result).output[0].code;
}

async function main() {
  const code = await bundle('run-audio-mixer.ts', 'AudioTest');
  const workerCode = await bundle('run-audio.worker.ts', 'BankTest');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    await page.route('http://localhost/test', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<html></html>' }),
    );
    await page.goto('http://localhost/test');
    await page.addScriptTag({ content: code });
    const report = await page.evaluate(async (workerCode) => {
      const sr = 48000;
      const vec = (x = 0, y = 0, z = 0) => ({ x, y, z });
      const cam = { position: vec(), quaternion: { x: 0, y: 0, z: 0, w: 1 } };
      const ctx = new OfflineAudioContext(2, 9 * sr, sr);
      const prep = performance.now();
      const url = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }));
      const worker = new Worker(url, { type: 'module' });
      const bank = await new Promise((resolve, reject) => {
        worker.onerror = (e) => reject(new Error('Worker failed at line ' + e.lineno + ' ' + e.message));
        worker.onmessage = ({ data }) => resolve(data);
        worker.postMessage(sr);
      });
      worker.terminate();
      URL.revokeObjectURL(url);
      const workerMs = performance.now() - prep;
      const cacheBytes = Object.values(bank)
        .flat()
        .reduce((sum, channel) => sum + channel.byteLength, 0);
      const t = performance.now();
      const m = AudioTest.createMixer(ctx, bank);
      const warmupMs = performance.now() - t;
      m.levels(0.8, 1, 0.65);
      m.environment(0, 0);
      const launch = vec(0, 0, -14);
      m.scene(cam, launch, 0);
      function at(s, fn) {
        return ctx.suspend(s).then(async () => {
          fn();
          await ctx.resume();
        });
      }
      const near = vec(0, 0, -14);
      const events = [
        at(0.6, () => {
          m.launch(launch, 1);
          m.engine(0.4);
        }),
        at(1, () => {
          m.scene(cam, vec(-8, 0, -12), 110);
          m.engine(0.9);
          m.environment(110, 0);
        }),
        at(1.55, () => {
          m.scene(cam, vec(0, 0, -14), 240);
          m.engine(1);
          m.score(1);
        }),
        at(2, () => {
          m.scene(cam, vec(8, 0, -12), 330);
          m.crossing();
        }),
        at(2.7, () => {
          m.scene(cam, near, 180);
          m.engine(0);
          m.environment(180, 0);
        }),
        at(3.45, () => {
          m.impact(near, false, 1);
          m.score(1.33);
          m.environment(0, 0);
        }),
        at(3.91, () => m.propBurst(false)),
        at(5.96, () => m.silence()),
        at(6.3, () => {
          m.scene(cam, near, 0);
          m.impact(near, true, 1);
        }),
        at(7.97, () => m.silence()),
      ];
      const mix = await ctx.startRendering();
      await Promise.all(events);
      function measure(buffer, start, end) {
        let peak = 0,
          db = [];
        for (let ch = 0; ch < 2; ch++) {
          let energy = 0;
          const samples = buffer.getChannelData(ch).subarray(Math.round(start * sr), Math.round(end * sr));
          for (const s of samples) {
            energy += s * s;
            peak = Math.max(peak, Math.abs(s));
          }
          const rms = Math.sqrt(energy / samples.length);
          db.push(rms ? Math.round(20 * Math.log10(rms) * 100) / 100 : 'silent');
        }
        return { dbFS_L: db[0], dbFS_R: db[1], peak };
      }
      const levels = {};
      for (const [key, from, to] of [
        ['weather', 0.3, 0.55],
        ['ignition', 0.6, 0.9],
        ['left', 1.15, 1.5],
        ['right', 2.1, 2.6],
        ['coast', 3, 3.4],
        ['impact', 3.45, 3.75],
        ['debris', 3.91, 4.2],
        ['splash', 6.3, 7],
        ['stopped', 8.1, 9],
        ['full', 0, 9],
      ])
        levels[key] = measure(mix, from, to);
      for (const distance of [14, 84]) {
        const c = new OfflineAudioContext(2, sr, sr);
        const mixer = AudioTest.createMixer(c);
        mixer.levels(1, 1, 0);
        const listener = { ...cam, position: vec(0, 0, distance) };
        const p = vec();
        mixer.scene(listener, p, 0);
        mixer.impact(p, false, 1);
        levels['ground' + distance + 'm'] = measure(await c.startRendering(), 0, 1);
      }
      const samples = new Int16Array(mix.length * 2);
      for (let ch = 0; ch < 2; ch++)
        mix.getChannelData(ch).forEach((v, i) => (samples[2 * i + ch] = Math.round(32767 * v)));
      const bytes = new Uint8Array(samples.buffer);
      let encoded = '';
      for (let i = 0; i < bytes.length; i += 16384)
        encoded += String.fromCharCode(...bytes.subarray(i, i + 16384));
      return { sr, workerMs, cacheBytes, warmupMs, levels, pcm: btoa(encoded) };
    }, workerCode);
    const { pcm, ...stats } = report;
    const buf = Buffer.from(pcm, 'base64'),
      wav = Buffer.alloc(44);
    wav.write('RIFF');
    wav.writeUInt32LE(buf.length + 36, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(2, 22);
    wav.writeUInt32LE(report.sr, 24);
    wav.writeUInt32LE(report.sr * 4, 28);
    wav.writeUInt16LE(4, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(buf.length, 40);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'flight-mix.wav'), Buffer.concat([wav, buf]));
    stats.browser = browser.version();
    stats.description =
      'Scripted Chrome OfflineAudioContext from the actual flight mixer, simulated camera and event timing. Separate 14 m and 84 m ground tests at unity gain.';
    fs.writeFileSync(path.join(outDir, 'flight-mix.json'), JSON.stringify(stats, null, 2));
    console.log(stats);
    const l = report.levels;
    if (!(
      l.full.peak > 0 &&
      l.full.peak < 0.76 &&
      l.stopped.peak === 0 &&
      l.left.dbFS_L > l.left.dbFS_R &&
      l.right.dbFS_L < l.right.dbFS_R &&
      l.ground84m.peak < l.ground14m.peak * 0.5
    ))
      throw Error('Audio validation failed');
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
