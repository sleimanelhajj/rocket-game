# Airfield briefings

Status — implemented and verified locally · Stage 1

Owner files — `assets-src/broadcast/{intel.js,airfield.js,render.mjs}`, `scripts/{intel,mission-sound}.py`, `src/config/mission-media{,.test}.ts` and `public/assets/intel/{Hangar,Maintenance}.webm`.

Use the campaign models and the existing broadcast set. The airfield hangar film establishes the extended runway and shows both parked aircraft. Maintenance gets a separate entry via the briefing key on target 44. Show its single JetB and workshop equipment from inside the bay. Keep the centre of the frame clear of baked captions so the game can supply the mission card.

Match the three-second equipment format at 1024 × 576, 72 frames at 24 fps, with distinct original mono 48 kHz scores. Ship both VP9/Opus WebMs through the active film list. Target a combined size of at most 1.2 MB. Verify both full decodes and inspect framing before and after each camera move.

The two films share the hangar gameplay model. Preserve the first hangar on mission 15, use Maintenance on mission 16, and keep the rest of the library intact during selective rebuilds.

## Selective rebuild

For a quick visual check, `intel-preview` renders frames 16 and 52 only, like the other briefings. Use `intel` for a full export. Keep camera review sheets and temporary frames outside the repository.

Use the [broadcast prerequisites](opening-film.md) and NumPy. Start with a new, empty work directory. The encoder processes every subdirectory under its `intel-frames` folder. The course model must include the runway extension, workshop and both aircraft.

```sh
node assets-src/broadcast/render.mjs <work>/intel-frames intel Hangar
node assets-src/broadcast/render.mjs <work>/intel-frames intel Maintenance
python scripts/intel.py <work>
python scripts/mission-sound.py --only Hangar Maintenance
python scripts/mission-sound.py --test
```

The [airfield set](../../assets-src/broadcast/airfield.js) shares the main broadcast camera, sky and lights. Keep aircraft at the campaign offsets. The first 25 frames establish the runway before a cut to the two bays. The maintenance shot tracks from the tool cabinets to the nose gear and service platform. Keep tools visible above the mission card. The [score](../../scripts/mission-sound.py) pairs the first shot with a turbine and the second with pneumatic tools and instrument tones.

## Verification

Run the media tests in `src/config` and `src/game`. For each delivered file run `ffmpeg -xerror -i <file> -f null -` and check for 72 decoded frames. The published pair decoded to 72 frames each and occupied 892,134 bytes in total. Both tracks measured 0.112 RMS. All 20 non-finale briefing tracks in the source library passed the duration, level and uniqueness checks. Only films in [missionFilms](../../src/config/mission-media.ts) ship in the build.

## Changelog

- 2026-12-19 — Restored the two-frame preview after checking both full exports. The shipped footage is unchanged.

- 2026-12-19 — Rendered and scored the two distinct airfield briefings. Verified campaign selection, audio, decodes and inclusion in the runtime media list.
