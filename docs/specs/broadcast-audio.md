# Broadcast audio

| Field | Value |
|---|---|
| Status | implemented |
| Stage | 1 |
| Owner files | `scripts/intro.py`, `public/assets/intro.webm`, `assets-src/audio/impact.mjs`, `assets-src/audio/narrator.py`, `assets-src/audio/broadcast.ps1`, `assets-src/audio/broadcast.py`, `assets-src/audio/test_broadcast.py`, `assets-src/audio/{boss_radio,test_boss_radio}.py` |

## Delivery

Deliver a 14-second edit from the original 18-second soundtrack for the island opening. Leave space for the radar blast before Voss taunts the pilot in two beats. Keep the launch site warning and final threat at their original pitch and pace. For the source master, render five English lines as a mature male Marshal Voss using local Kokoro. Give bm_george a lower register with audible, uneven tremor in pitch and intensity. Let the threat build on sustained words, especially in the final line. Keep the consonants clear and the voice centred over an original stereo score. Lower the instrumental bed during speech. Keep the harmony unresolved. Use low pulses, bowed harmonics, percussion and transitions to mark the cuts. Avoid external samples, network requests and recorded performances.

| Source seconds | Line |
|---|---|
| 0.4–4.36 | This island belongs to me. |
| 4.8–8.58 | My guns are trained on your last launch site. |
| 9.95–12.15 | Destroy my buildings, |
| 12.25–14.8 | I don’t care! |
| 15.0–17.61 | You won’t stop me! |

The game edit drops the first 192,000 stereo frames, fades in for 0.35 seconds and retains the four remaining lines at 0.8, 5.95, 8.25 and 11 seconds. The radar blast lands at 5.5 seconds. The output contains 672,000 stereo frames.

For the source master, mix the stereo gameplay blast at 9.5 seconds under the dialogue. Deliver `broadcast-score.wav` outside the repository as stereo 48 kHz 16-bit PCM, exactly 864,000 frames. Video assembly belongs to the intro renderer.

## Test plan

Run unit tests before and after programming the mix. Check speech boundaries with a synthetic fixture, final frame count, stereo energy, peak headroom and fades. Inspect each rendered line, listen to the combined output and verify the WAV header.

## Reproduction

Install the game's Node dependencies for the gameplay blast generator. Use Python 3.12 with NumPy and ONNX Runtime. From the [pinned Kokoro ONNX release](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231), provide `onnx/model_quantized.onnx` as the model and place `tokenizer.json` and `voices/bm_george.bin` together in the voice directory. The renderer checks the published SHA-256 values and tokenizer Git blob ID before use. Keep these files outside the game. Set the variables to local paths. The work directory must already exist. Video encoding also requires all 432 rendered frames and FFmpeg.

```powershell
python -B -m unittest discover -s assets-src/audio
& ./assets-src/audio/broadcast.ps1 -OutputDirectory $work -Model $model -VoiceDirectory $voiceDir -Python python
python scripts/intro.py $work
```

## Changelog

- 2026-12-20 — Recorded the buildings taunt with bm_george. The two phrases run from 5.95 to 8.01 and 8.25 to 10.04 seconds in the game. Listened to the decoded WebM and verified 672,000 stereo frames. All five audio tests passed.

- 2026-12-19 — Shared the verified voice renderer, speech treatment and stereo room mix with [Voss’s calls](boss-radio.md). Five audio tests passed. The game still ships the same opening edit.

- Verified the 14-second WebM from the original stereo master. FFmpeg decoded 672,000 stereo frames at 48 kHz with a −2.0 dB peak. The local FFmpeg build reports the same Opus packet header warning at end of stream as on the earlier master.

- Re-recorded the final three cues with the same Kokoro voice. Speech ends at 11.18, 14.39 and 16.85 seconds. Mixed the starter rocket blast at frame 228 and heard it between “Go on” and “destroy” in the decoded WebM. All three audio tests passed. The WebM and MP4 peak at −2.0 and −1.4 dB.

- Lowered Voss by 1.65 semitones and added uneven tremor, a rough edge on sustained sounds and a brief room echo. Adjusted lines two and three to fit. Speech ends at 3.75, 8.36, 11.05, 12.72 and 16.77 seconds. Both mix tests passed, including pitch and level variation on a steady tone. Verified 864,000 stereo PCM frames and a peak of 0.773.

- Auditioned bm_george and am_fenrir. Selected bm_george for Voss, shortened the release on “rocket” and left the final chord unresolved. Verified the stereo master and listened to all five cues. Speech ends at 3.44, 8.46, 10.95, 12.57 and 16.46 seconds. Peak amplitude is 0.773.

- Replaced desktop speech with verified Kokoro af_heart narration. Listened to the new mix and checked both encoded audio streams. Spoken cues finish at 3.25, 7.90, 10.86, 12.46 and 16.39 seconds. Peak amplitude is 0.773.

- Produced and listened to the 18-second master. Shortened the third line's sentence gap to preserve a consistent voice pitch. Verified the stereo PCM header, unit tests and peak amplitude of 0.739. Measured voice endings at 3.99, 8.05, 12.48 and 17.15 seconds.

- Specified four synchronized voice cues and the offline master format.
