# Marshal Voss radio calls

Status — Implemented. Both calls and their picture holds checked in Chrome. Automated tests cover muted autoplay retries.

Owner files include `assets-src/audio/{boss_radio,broadcast,narrator,test_boss_radio}.py`, `public/assets/audio/`, `src/game/{intro,app,boss-radio.test,campaign-flight.test}.ts`, `src/game/briefing.css` and `scripts/runtime-delivery.ts`.

## Direction

Preserve the [opening](broadcast-audio.md), including its final edit. Use the same verified voice, bass response, pitch tremor, compression, stereo room reflections and ducked score. Do not give the radio a thinner telephone voice. Preserve the attack of consonants and vary phrasing, pauses and loudness within each call. Use the measured register of the opening as the reference. No change to the opening film, targets or progression.

* After Stonecross HQ falls, Voss turns on his officers and snaps an order. “What are you waiting for? Send in the tanks! I want that launcher gone!”
* After Iron Gate falls, he goes from disbelief to fury and a quiet personal threat. “They took Iron Gate? Enough! I’ll deal with you myself.”

## Delivery and verification

If the first playback request fails, mute both the video and the separate radio track before retrying. Keep the sound button at “Sound off” through platform mute changes. The player can restore both tracks together once platform audio is enabled. Verify both calls after missions 20 and 22 on the 23-mission course.

Ship two 48 kHz stereo MP3s at 128 kbps, each 4–8 seconds and below 130 KB. Keep dialog centered. Leave a short decay after the last word. Pre-mix the music with the voice offline. Retain the low briefing sound bed and original skip, mute, volume and hold duration. After the three-second picture finishes, seek the paused player back 0.3 seconds to a bright frame before its baked fade. Give this frame a slight push in through the remaining speech unless reduced motion is requested. Keep the voice running and release the panel at the end of speech even though the seek resets the video’s ended flag. When a seek fails, retain the ordinary held frame. Never trigger the call or its sound bed twice. Verify the same dialogue path with synthetic fixtures, check decoded duration and stereo, compare the two performances with the shipped intro and check both calls in browser. No synthesis dependencies in the game.

Run `python -B assets-src/audio/boss_radio.py $model $voiceDir $ffmpeg` with the [opening voice inputs](broadcast-audio.md) and FFmpeg. Use `python -B -m unittest discover -s assets-src/audio` for offline checks.

## Changelog

- 2026-12-19 — Both calls now hold a lit frame 0.3 s before the end of the film and ease to 1.05× unless reduced motion is requested. Chrome showed a paused frame at 2.708 s while speech continued. Kept skip and synchronized mute.

- Unified the video, radio and sound button state on autoplay retry. Regression tests simulate blocked playback and verify both tracks stay muted through a platform mute cycle until the player restores sound.

- 2026-12-19 — Rebuilt both calls from the opening voice and mix. Verified the stereo files at 105,984 and 111,360 bytes. The dialogue measured approximately 140 and 132 Hz respectively. Confirmed full playback over the next briefing in Chrome after missions 19 and 21. The original intro remains unchanged.

- Reopened for voice continuity and emotional delivery after comparing the original two mono cues with the opening. The short commands reached 151–155 Hz versus 133–145 Hz in the opening, with reduced bass.
- Mix the two calls over the next briefing. Respect master and platform mute, pause on skip, and hold the last frame until the voice finishes.
