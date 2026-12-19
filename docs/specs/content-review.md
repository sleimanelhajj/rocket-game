# CrazyGames content review

**Status** — Local review complete for the Basic candidate in [release review](release-review.md). Editorial decisions and portal QA remain open. This is an internal assessment, with no official rating or acceptance implied.

**Owner file** — `docs/specs/content-review.md`. The release owner should record the candidate and disposition of each open item before submission.

## Decision

**Review the first mission before submitting.** A new player earns $20 for hitting a running soldier. A successful hit can visibly throw and spin the soldier through the air. This happens before players encounter the equipment objectives and can recur in replay. The sampled material showed no blood, exposed wounds or dismemberment. Human targeting still deserves scrutiny, particularly in a close or paused view.

**Decision** — Keep the scout unchanged for local testing. The examples below support the premise. No exact match for a mandatory first launch with a replayable airborne hit was established. If platform reviewers object to that animation, hide the scout at impact in both Basic and Full, including replay, scrubbing and all angles. Retain the movement and single $20 payout. If the objective itself is the concern, replace it with an uncrewed scout vehicle. Both fallbacks remain proposals.

## Public comparisons for mission 1

CrazyGames publishes games that reward fighting soldiers. The closest overlap is **Subway Clash Remastered**. None of the official descriptions below establishes the full combination of a mandatory lone soldier on the first launch, a cash bonus and a replayable airborne impact.

| CrazyGames listing | What the publisher describes | Difference from Advance scout |
|---|---|---|
| [Subway Clash Remastered](https://www.crazygames.com/game/subway-clash-remastered) | Marines fight an opposing team. Defeating opponents earns points. Both rocket and grenade launchers are available. | Team combat with optional weapon pickups. Our first objective singles out one running soldier. |
| [Guns of Rage](https://www.crazygames.com/game/guns-of-rage) | Enemy soldiers and combat vehicles appear together. Grenades are available and missions pay rewards for upgrades. | A 2D side-scroller with stage rewards. The listing does not identify a bonus tied to one soldier. |
| [Ghost Sniper](https://www.crazygames.com/game/ghost-sniper) | Finishing the mission requires eliminating enemies at a base. They return fire. Finishing at full health earns three stars. | Multiple active opponents and a health-based rating. The [scout](../../src/sim/world/target-course.ts) moves along a scripted path and can be cleared by a nearby blast. |

This comparison uses public descriptions, without playing the other games or inferring their ratings. [PEGI's violence descriptor](https://pegi.info/what-do-the-labels-mean) allows non-realistic violence toward human-like characters at 12. That makes the treatment of the hit relevant. The listings do not establish how close their cameras get or how their animations compare. [CrazyGames evaluates each submission](https://docs.crazygames.com/faq/).

## What players encounter

| Scene | Evidence | Recommended check or change |
|---|---|---|
| Opening and first launch | The 14-second opening shows a realistic portrait of fictional Marshal Voss, a threat against the last launch site, a radar breaking apart near apartment blocks and a fortified skyline. Mission 1 is the armed scout. The course renderer can keep the struck actor visible for 1.46 seconds. | Check the first hit in Chase, Profile and Orbit, including pause and rewind. Confirm the intended depiction holds at close range. The unused Scout briefing is absent from the ZIP. The playable scout remains. |
| Target briefings | Equipment and facility clips show machines, buildings and control rooms. Mission 6 cuts from a village clock tower to Lt. Rusk. Missions 10, 14, 18 and 19 cut from an apartment block to realistic portraits of named adversaries. Mission 19 requires a direct hit. The portrait films do not show the people being injured. | Make the objective an explicitly identified military facility. Consider replacing the apartment exteriors with dedicated command posts and moving portraits to story scenes away from the reward or direct-hit prompts. |
| Cities, replay and Sandbox | The Basic and Full render paths omit city walkers, even if the SDK fails. Standalone can show them fleeing or falling. Buildings still collapse in the portal versions. Mission 8 asks the player to protect one marked building. Campaign rewards cover distance, rings and specified objectives. There is no separate payment for harming bystanders or destroying unrelated homes. Sandbox allows apartments and shops alongside military props, without career rewards. | Verify Basic and Full in city flight, replay and Sandbox before and after a blast. Confirm no walkers, casualty reactions or extra destruction payouts. Consider using industrial props in the portal builder. Never use a standalone street scene as evidence of the portal experience. |
| Radio and ending | The two Voss scripts order an attack on the launcher and threaten the player. The last mission requires the Nuclear upgrade bought with earned currency. In the 13-second ending, Voss faces the blast from behind. A bright wash obscures him around 4 seconds. Vehicles and several towers break apart under a rising cloud. The closing card reads “VOSS HAS FALLEN.” His fate is implied. | Disclose the nuclear objective and implied death. Consider ending on the loss of the command center. Check the bright transition and impact sound at normal playback, including reduced motion. The white flash inside the movie is separate from the UI wash. |
| Listing and promotional media | The three proposed covers show a launcher against mountains. Both sampled previews follow flights over open terrain and finish with an explosion. No visible person being hit appeared in those samples. The game uses recognizable vehicle names, including Tomahawk and Sarmat. | Keep the fictional setting clear. Favor flight and equipment in promotion. Avoid portraits framed as targets, identifiable current conflicts and claims of official age certification. |

## Evidence and limits

The Airfield package has 18 WebMs. The revised [equipment briefings](airfield-films.md) show parked aircraft and a maintenance bay, with no characters. The other videos and both MP3s match the previous package byte for byte.

The local `Tactical-Missile-Launcher-Basic-Polish.zip` matched the working media by SHA-256 for all 17 WebMs and both radio MP3s. Reviewed one frame per second from the opening and every film in [mission media](../../src/config/mission-media.ts), plus six frames per second across the ending transition. Also sampled local first-flight and collapse replay captures, the two prior submission videos and all three covers. Reviewed the opening captions and [radio scripts](../../assets-src/audio/boss_radio.py). This was a sampled visual and script review. It did not include a complete listening pass, a frame-by-frame review or a live portal session. No upload was made.

The new previews show the first two rings, a defended approach over mountains and a command building collapse. The opening flight cuts away before contact with the scout. Both versions were checked using timecoded source frames and decoded in full in Chrome. No added dialogue or audio. [Media register](release-review.md).

The scope of the portal exclusion follows [distribution settings](../../src/config/distribution.ts), [city rendering](../../src/render/environment/city-view.ts) and the [Basic and Full checks](../../src/render/environment/city-view.test.ts). The [scout animation](../../src/render/environment/course-view.ts) is separate. See also [campaign objectives](../../src/config/target-course.ts), [mission rules](../../src/config/campaign-regions.ts), [briefing overlays](../../src/game/intro.ts), [career payouts](../../src/game/career.ts), [Sandbox pieces](../../src/config/sandbox-layout.ts) and [ending animation](../../assets-src/broadcast/finale.js).

## References

- [CrazyGames gameplay requirements](https://docs.crazygames.com/requirements/gameplay/) specify an audience aged 13 and older and require PEGI 12 compatibility.
- [CrazyGames submission FAQ](https://docs.crazygames.com/faq/) describes the initial QA review, including suitability of themes and alignment with PEGI 12.
- [PEGI age labels and content descriptors](https://pegi.info/what-do-the-labels-mean) distinguish non-realistic violence involving human-like characters at 12 from increasingly realistic violence at higher ages. The absence of gore alone cannot establish eligibility.

## Changelog

- 2026-12-19 — Compared mission 1 with publicly listed games and kept the scout unchanged. Reviewed both equipment sequences and updated the commander mission numbers.

- 2026-12-19 — Rechecked the media hashes in the new workshop candidate. Reviewed the new landscape and portrait clips.

- Reviewed the 22-mission Basic candidate with rings, base defence and impact replay. Recorded the portal pedestrian exclusion, the separate scout encounter, portrait briefings, ending, promotional material and outstanding checks.
- Compared the opening scout with three public CrazyGames descriptions and added a portal-specific presentation option and replay checks.
