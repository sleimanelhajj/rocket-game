# Marshal Voss radio calls

Implemented. Owner files include `assets-src/audio/boss_radio.py`, `public/assets/audio/`, `src/game/{intro,app,boss-radio.test,campaign-flight.test}.ts` and `scripts/runtime-delivery.ts`.

After Stonecross HQ falls, Voss orders his tanks forward. “Tank column! March on the launch site. Crush it!”

After the army base falls, Voss loses his temper. “My base! You’ll die at the gates of my fortress!”

Use the opening broadcast’s offline Kokoro voice, pitch tremor and score. Keep the voice clear above the music. Each stand-alone call should last between four and seven seconds and fit in 90 KB as a mono MP3 at 48 kHz and 96 kbps. Ship only the encoded calls.

## Render and verification

Use the local Python environment, model and voice directory described in [Broadcast audio](broadcast-audio.md). Pass the FFmpeg executable as the last argument. The renderer checks the model and voice hashes, synthesizes each phrase separately and mixes excerpts of the original score with short room echoes.

```powershell
python assets-src/audio/boss_radio.py $model $voices $ffmpeg
node node_modules/vitest/vitest.mjs run src/game/boss-radio.test.ts
```

| File under `public/assets/audio` | Decoded length | Speech intervals in seconds | Bytes | Peak |
| --- | ---: | --- | ---: | ---: |
| column-order.mp3 | 6.113 s | 0.24–1.69, 2.00–4.03, 4.39–5.56 | 74,016 | −3.4 dBFS |
| base-fallen.mp3 | 5.761 s | 0.24–1.62, 2.04–5.18 | 69,984 | −2.8 dBFS |

Both tests failed on missing files before rendering and passed afterward. Listened to the decoded calls and measured an average level of −15.3 dBFS for each with FFmpeg.


## Changelog

- Mix the two calls over the next briefing. Respect master and platform mute, pause on skip, and hold the last frame until the voice finishes.
