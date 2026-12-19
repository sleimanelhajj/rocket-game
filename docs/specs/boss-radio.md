# Marshal Voss radio calls

Status — implemented and checked in Chrome. Owner files include `assets-src/audio/{boss_radio,broadcast,narrator,test_boss_radio}.py`, `public/assets/audio/`, `src/game/{intro,app,boss-radio.test,campaign-flight.test}.ts` and `scripts/runtime-delivery.ts`.

## Direction

Preserve the [opening](broadcast-audio.md), including its final edit. Use the same verified voice, bass response, pitch tremor, compression, stereo room reflections and ducked score. Do not give the radio a thinner telephone voice. Preserve the attack of consonants and vary phrasing, pauses and loudness within each call. Use the measured register of the opening as the reference. No change to the opening film, targets or progression.

* After Stonecross HQ falls, Voss turns on his officers and snaps an order. “What are you waiting for? Send in the tanks! I want that launcher gone!”
* After Iron Gate falls, he goes from disbelief to fury and a quiet personal threat. “They took Iron Gate? Enough! I’ll deal with you myself.”

## Delivery and verification

Ship two 48 kHz stereo MP3s at 128 kbps, each 4–8 seconds and below 130 KB. Keep dialog centered. Leave a short decay after the last word. Pre-mix the music with the voice offline. Retain the low briefing sound bed and original skip, mute, volume and hold behavior. Verify the same dialogue path with synthetic fixtures, check decoded duration and stereo, compare the two performances with the shipped intro and check both calls in browser. No synthesis dependencies in the game.

Run `python -B assets-src/audio/boss_radio.py $model $voiceDir $ffmpeg` with the [opening voice inputs](broadcast-audio.md) and FFmpeg. Use `python -B -m unittest discover -s assets-src/audio` for offline checks.

## Changelog

- 2026-12-19 — Rebuilt both calls from the opening voice and mix. Verified the stereo files at 105,984 and 111,360 bytes. The dialogue measured approximately 140 and 132 Hz respectively. Confirmed full playback over the next briefing in Chrome after missions 19 and 21. The original intro remains unchanged.

- Reopened for voice continuity and emotional delivery after comparing the original two mono cues with the opening. The short commands reached 151–155 Hz versus 133–145 Hz in the opening, with reduced bass.
- Mix the two calls over the next briefing. Respect master and platform mute, pause on skip, and hold the last frame until the voice finishes.
