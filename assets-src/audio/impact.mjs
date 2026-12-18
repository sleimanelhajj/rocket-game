// Render the starter rocket’s stereo impact with the same generator as the game.
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const server = await createServer({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  logLevel: 'silent',
});
try {
  const { synthesize } = await server.ssrLoadModule('/src/game/run-audio-buffers.ts');
  for (const channel of synthesize(Number(process.argv[2])).blasts[0][0])
    process.stdout.write(Buffer.from(channel.buffer));
} finally {
  await server.close();
}
