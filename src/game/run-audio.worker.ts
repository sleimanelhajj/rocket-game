/** Prepare the menu's common-rate sound bank without opening an audio device. */
import { synthesize } from './run-audio-buffers';

self.onmessage = ({ data }: MessageEvent<number>) => {
  const bank = synthesize(data);
  self.postMessage(bank, {
    transfer: Object.values(bank)
      .flat(3)
      .map((channel) => channel.buffer),
  });
};
