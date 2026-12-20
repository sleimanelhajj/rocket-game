# The last launch site

Status: implemented

Owner files: `scripts/intro.py`, `assets-src/blender/build_broadcast.py`, `assets-src/broadcast/`, `public/assets/intro.webm`, `src/game/intro.ts`, `src/game/app.ts`, `src/game/campaign-flight.test.ts`, `src/ui/screens/main-menu.tsx`, `src/ui/app-shell/app-shell.tsx`, `src/ui/app-shell/app-shell.test.tsx`, `src/ui/screens/city-preview.test.tsx`.

## Opening

Offer Play and input choice as soon as the first interactive menu mounts. The film may play while shaders compile. The flyover waits for both the end or skip and the pad's first rendered frames. While waiting, preserve the progress display and block duplicate Play and early launches. The game must work if the player waits to start the opening. Do not fetch it before Play.

Show Play and a Mouse or WASD selection on desktop when the film is due. The opening title marks the command center at 12 km. Bypass the workshop and proceed directly to the pad after the opening. Otherwise show the regular menu. Start the new voiced film on the player's first Play click, including returning players who only saw the previous short. Follow the film with a camera move from the command center to the launch pad, showing the distance before flight begins. Keep Retry immediate and omit a separate menu action for the opening. Respect the game volume and portal mute. Allow muting, skipping and Escape. The film has its own completion marker and an interruption watchdog longer than its duration. Never cut off an active film to start simulation. Release the video on exit. Start with gameplay paused.

## Story and art

A 14-second widescreen dispatch at 24 fps. Open with the Voss portrait, then cut directly to the threat to the launch site. Omit the island ownership line and its caption. Show fictional Marshal Voss on a broadcast screen in his occupied capital. After the radar explodes, have Voss tell the pilot “Destroy my buildings, I don’t care!” Then have him declare “You won’t stop me!” Play the in-game impact sound on the first flash at frame 132. Establish that the last launch site is threatened, show the installed radar and ground targets and the player's rocket, then reveal the distant fortified base. Use Blender-authored scenery, original artwork, moving three-dimensional cameras, animated lights and atmospheric effects. Burn in legible captions aligned to [the narration](broadcast-audio.md) for muted playback. Make the film available separately in MP4. Kokoro is used offline. Short [objective films](ground-campaign.md) share this player.

## Render and playback

Use the local [audio workflow](broadcast-audio.md) to prepare the score. Build `assets-src/broadcast/set.glb` using Blender in background mode with `assets-src/blender/build_broadcast.py`. The offline scene in `assets-src/broadcast/sequence.js` reuses the city, launcher, course and campaign GLBs. The display in the first shot shows `Voss.png`, an original generated portrait of the fictional character. The remaining shots use animated cameras, lights and a disintegrating radar. Render with `node assets-src/broadcast/render.mjs <workdir>/broadcast-frames` using installed Chrome and Playwright Core through NODE_PATH. Set FFMPEG to the local executable. Run `python scripts/intro.py <workdir>` with broadcast-score.wav in that directory. Use `--webm-only` to skip the separate desktop export. The encoder keeps frames 0–9, doubles each of 105–109 for a closer view of Voss, and resumes at frame 116 for the threat. Only the 1280 × 720 VP9/Opus WebM ships with the game. Keep the H.264/AAC MP4 beside the local desktop launcher.

The 30-second watchdog restarts on playback progress. End and explicit skip set the v6 marker for this release. A new commit gets a fresh opening followed by the [return to the pad](opening-route.md). Codec or connection errors allow another attempt. When speech playback is blocked, retry muted with captions. The workshop and menu stay inert during playback.

## Changelog

- 2026-12-20 — Replaced the two middle captions and Voss’s spoken taunt. Rendered the WebM and MP4, decoded all 336 WebM frames and checked all four captions and the flash at frame 132.

- 2026-12-19 — Made Play available during renderer warmup. The flyover waits for both the film and the ready pad. Checked a full opening and an immediate skip in Chrome.

- Recut the original frames and score to 14 seconds. Decoded all 336 frames and checked both portrait shots, the four captions, the first flash at frame 132, the 12 km label and the final fade.

- Re-rendered the title to match the 12 km fortress.

- 2026-12-18 — Verified the single Play action on first entry and removed the menu replay action.

- Extended the taunt, refreshed captions and advanced the marker to v6. Checked all three new captions and decoded 432 frames per format. All 11 campaign flight tests passed. Set H264_ENCODER to libx264 when FFmpeg lacks libopenh264.

- Replaced the soundtrack in both films while retaining the original video streams. Listened to the decoded WebM and MP4, verified 432 frames each and measured stereo peaks of −2.0 and −2.1 dB respectively. Advanced the completion marker to v5. All 11 campaign flight tests passed.

- Recast the opening as a direct threat from Voss. Rendered 432 frames and checked the five captions against the new dialogue in the encoded WebM.

- 2026-12-18 — Chrome rejected the first full-range encode. Re-encoded as limited-range BT.709. Verified unmuted 18.008 s playback, the final frame, skip, manual replay and immediate retry.

- Specified Play-triggered voiced cinematic and replay for the 35-objective campaign.

- Local stream QA decoded exactly 864,000 stereo samples at 48 kHz. The installed FFmpeg reported an Opus packet-header warning at the end of WebM decoding and exited successfully. Chrome delivered the complete 18.008-second film with audio enabled. The desktop MP4 also decoded to the end.

- 2026-12-18 — Rendered the updated 20 km title and added the desktop steering choice to first Play. Chrome verified the broadcast starts and can be skipped.
