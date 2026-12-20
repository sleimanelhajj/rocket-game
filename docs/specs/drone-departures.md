# Drone departures and scale

Status — implemented and verified locally. Supersedes the common rail, fixed speed scale, range and framing assumptions of earlier chapter specs.

Chapter 1 remains unchanged. Preserve shared input, view angles, campaign, workshop, missions and persistence. Use different fictional handling and takeoff animation for each drone. The FPV rises vertically off a flat pad then tips forward, the Shahed leaves the rail with a short launch effect then uses propeller power, the MQ-9 and three jet aircraft roll on wheels and lift off from an asphalt runway. Ease wheel retraction after rotation. Use the same poses for replay. No rocket plume for propellers or jets. Keep the MQ-9 release after liftoff. Keep the angle slider as intended climb angle. Adjust chase and preview distance to fit actual dimensions at one world unit per metre.

Use original Blender surfaces at metric scale. Use a five inch quad with 225 mm diagonal motor spacing. Target length × wingspan for the Shahed 3.5 × 2.5 m, Reaper 11 × 20.1 m, Kızılelma 14.5 × 10 m, X-47B 11.63 × 18.93 m and S-70 approximately 14 × 20 m. Exterior estimates only. Keep gameplay purely arcade. Verify measurable envelopes, motion, range, transitions, framing and Chapter 1 regression tests, and inspect the shared production preview.

Owners — drone fleet and Blender builders, ArcRun and progression, drone runway and game composition, presentation, HUD, workshop and camera. Refer to the index for supporting specifications.

## Arcade turning

Preserve the existing aim inputs and manual roll. Smooth a secondary lean into each turn with a different response for every drone. Use a brisk tilt on the quad, a wider slower bank on the large wings and quicker response on the smaller jet. During sustained turns, shed a little speed and regain it on straight powered flight. Blend steering in on liftoff. No bank while on wheels, after release or in the rocket chapter. Do not alter the flight vector, camera horizon or hit tests to animate bank. Preserve the lean during replay via the recorded orientation. Test straight recovery and symmetrical turns.

## Airstrip

Use the existing 80 m level zone, centered on the launch axis. Fit an original Blender airstrip with a weathered asphalt surface, runway numbers, threshold bars, tire wear, edge lights and shoulders. The surface covers 140 m by 34 m, 76 m forward and 64 m behind. Place it at pad height plus the original marker lift. Suppress the circular marker, rail, service yard and plants inside the pavement only while runway aircraft are active. FPV uses the flat pad without the rail. No changes to rocket starts. Verify runway, level and rail switching including replay. Use only the equivalent launch effects. Preserve the original map away from the takeoff surface.

Owner files — `assets-src/blender/build_drone_runway.py`, `public/assets/models/drone-runway.glb`, `src/render/environment/{drone-runway,island-environment,ground-cover,verge}.ts`, `src/game/app.ts`, `scripts/runtime-delivery.ts` and tests.

## Exterior references and validation

- [USAF MQ-9](https://www.af.mil/About-Us/Fact-Sheets/Display/Article/104470/mq-9-reaper/mq-9-reaper/) and [Baykar Kızılelma](https://cdn.baykartech.com/media/upload/userFormUpload/ZebsLh7KXVkG5r8RoxdRoz8rTrEkp5eR.pdf#page=2) supply nominal overall dimensions.
- [Bard Center for the Study of the Drone, X-47B](https://dronecenter.bard.edu/chronicle-of-the-salty-dogs-x-47b/) gives the unfolded span. [Armada International](https://www.armadainternational.com/wp-content/uploads/2021/06/ARM_2106_07.pdf#page=38) lists approximate S-70 measurements. [CSIS](https://missilethreat.csis.org/missile/shahed-131-and-136/) describes variation in Shahed exterior dimensions. The FPV represents a generic five-inch racing quad. No external media is bundled.
- Chrome exercised all six starts, turns, release, the first FPV clear, replay and the return to rockets. The production build deferred the drone packs until entry. Tested touch via phone emulation. No physical device or full manual campaign run. Flight behavior is tuned for the island. The runway length and takeoff times are deliberately compressed.

## Changelog

- Verified the Blender airstrip, hinged gear, wheeled departures, multirotor lift and profile-specific flight. Added projected silhouette and banking checks.

- Specified individual handling, departures and life-size models.
