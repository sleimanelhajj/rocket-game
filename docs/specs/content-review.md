# CrazyGames content review

**Status** — The [Basic review](release-review.md) covers 23 island missions played with two fleets. Submission on hold by owner request. No official rating or acceptance.

**Owner** — Release owner, `docs/specs/content-review.md`, `src/config/career.ts`, `src/ui/screens/vehicle-label.test.tsx`, `src/game/intro.ts`. See [scout owners](scout.md) and [chapter owners](desert-front.md) for distribution and playtests.

## Decision

### Second vehicle display

Use **BGM-109** for vehicle index 1 in CrazyGames Basic and Full, even if the SDK is unavailable. Keep **Tomahawk** on standalone. The workshop, progress meter, accessible names, purchase confirmation, affordability hint and Sandbox selector share the display label. Keep vehicle index 1, its $100 price, level cap 16, internal model node, flight parameters and serialized saves unchanged. This label change does not establish trademark clearance.

Owner files are `src/config/career.ts` and `src/ui/screens/vehicle-label.test.tsx`. Distribution follows [build selection](../../src/config/distribution.ts).

### Scout

Basic and Full now open on an uncrewed truck. Standalone retains the running scout, the single $20 payout and the original replayable reaction.

**Decision** — Preserve mission identity and progression across editions. The portal render path uses the [course model](scout.md) and the package omits the scout GLB. A local Basic flight cleared the truck and advanced to Tank.

## How the public rules apply

[CrazyGames gameplay requirements](https://docs.crazygames.com/requirements/gameplay/) specify an audience of 13 and up and PEGI 12 compatibility. [Its QA process](https://docs.crazygames.com/faq/) also considers themes, ethics and originality. [PEGI](https://pegi.info/what-do-the-labels-mean) distinguishes stylized violence against human-like characters at 12 from lifelike violence at 16. Its 18 guidance includes violence against defenceless characters. The original soldier objective remains standalone only. The named commanders and Voss appear in realistic imagery but their injuries are not shown in the sampled films.

The [FAQ-linked developer terms](https://files.crazygames.com/documents/developer_terms_20250818.pdf#page=5) address dignity, threats and rights in §4.4. [§7.1](https://files.crazygames.com/documents/developer_terms_20250818.pdf#page=9) also covers misleading content and violence likely to offend a substantial group. The Voss dialogue is directed at a fictional opponent. Keep contemporary conflicts, real leaders, flags, atrocities and national or ethnic stereotypes out of the framing. Recognizable equipment names, residential architecture and a nuclear ending together could suggest a real conflict. The reviewed rules do not establish a blanket prohibition on military themes or a fixed cash reward.

**Suggested QA note** — The island opens with an uncrewed vehicle. The story includes military destruction, commander objectives, air defences and a nuclear ending with implied death. City pedestrians are disabled in portal builds. Story media contains generated portraits and synthetic voice. After Voss, Drone Campaign repeats the same missions with a second fleet. Players earn game currency for distance and first clears. Adjacent buildings can collapse and damage persists.

## Earlier comparisons for the standalone scout

CrazyGames publishes games that reward fighting soldiers. The closest overlap is **Subway Clash Remastered**. None of the official descriptions below establishes the full combination of a mandatory lone soldier on the first launch, a cash bonus and a replayable airborne impact.

| CrazyGames listing | What the publisher describes | Difference from Advance scout |
|---|---|---|
| [Subway Clash Remastered](https://www.crazygames.com/game/subway-clash-remastered) | Marines fight an opposing team. Defeating opponents earns points. Both rocket and grenade launchers are available. | Team combat with optional weapon pickups. Our first objective singles out one running soldier. |
| [Guns of Rage](https://www.crazygames.com/game/guns-of-rage) | Enemy soldiers and combat vehicles appear together. Grenades are available and missions pay rewards for upgrades. | A 2D side-scroller with stage rewards. The listing does not identify a bonus tied to one soldier. |
| [Ghost Sniper](https://www.crazygames.com/game/ghost-sniper) | Finishing the mission requires eliminating enemies at a base. They return fire. Finishing at full health earns three stars. | Multiple active opponents and a health-based rating. The [scout](../../src/sim/world/target-course.ts) moves along a scripted path and can be cleared by a nearby blast. |

This comparison uses public descriptions, without playing the other games or inferring their ratings. [PEGI's violence descriptor](https://pegi.info/what-do-the-labels-mean) allows non-realistic violence toward human-like characters at 12. That makes the treatment of the hit relevant. The listings do not establish how close their cameras get or how their animations compare. [CrazyGames evaluates each submission](https://docs.crazygames.com/faq/).

## What players encounter

Mission numbers below follow the [23-site course](../../src/config/target-course.ts). The [film roster](../../src/config/mission-media.ts) reuses equipment clips across missions.

| Scene | Evidence | Recommended check or change |
|---|---|---|
| Opening and first launch | The revised 14-second opening shows Voss, a threat and a radar strike. The portal objective is a moving uncrewed vehicle. | Confirm the truck in play and replay. Keep standalone animation outside the portal package. |
| Equipment and bases | Missions 2–5 cover a tank, radar, truck and barracks. Missions 7 and 11 cover a relay and defence system. Missions 15 and 16 feature two hangars with parked aircraft. Missions 21 and 22 feature the tank column and Iron Gate. The two hangars and Iron Gate have a scripted interception encounter. | Show the arcade warning, flight and evasion in previews. Keep the visual distinction between aircraft, debris and a human figure clear during a hit. |
| Urban facilities | Missions 8, 9, 12, 13, 17 and 20 cover Westburn, Eastbank, Lochside, Bracken, Northgate and Stonecross. These command, communications and research sites use city structures. Westburn protects a nearby building and Bracken requires direct contact. | Make the designated objective clear. Avoid presenting damage to adjacent homes as a scoring opportunity. |
| Target briefings | Equipment and facility clips show machines, buildings and control rooms. Mission 6 cuts from a village clock tower to Lt. Rusk. Missions 10, 14, 18 and 19 cut from an apartment block to realistic portraits of named adversaries. Mission 19 requires a direct hit. The portrait films do not show the people being injured. | Make the objective an explicitly identified military facility. Consider replacing the apartment exteriors with dedicated command posts and moving portraits to story scenes away from the reward or direct-hit prompts. |
| Cities, replay and Sandbox | The Basic and Full render paths omit city walkers, even if the SDK fails. Standalone can show them fleeing or falling. Buildings still collapse in the portal versions. Mission 8 asks the player to protect one marked building. Campaign rewards cover distance, rings and specified objectives. There is no separate payment for harming bystanders or destroying unrelated homes. Sandbox allows apartments and shops alongside military props, without career rewards. | Verify Basic and Full in city flight, replay and Sandbox before and after a blast. Confirm no walkers, casualty reactions or extra destruction payouts. Consider using industrial props in the portal builder. Never use a standalone street scene as evidence of the portal experience. |
| Radio and ending | After missions 20 and 22, Voss orders an attack on the launcher and threatens the player. Mission 23 requires Nuclear, purchased for $5,000 of earned game currency. In the 13-second ending, Voss faces the blast from behind. A bright wash obscures him around 4 seconds. Vehicles and several towers break apart under a rising cloud. The closing card reads “VOSS HAS FALLEN.” His fate is implied. | Disclose the nuclear objective and implied death. If needed, end on the loss of the command center. Check the bright transition and impact sound at normal playback, including reduced motion. The white flash inside the movie is separate from the UI wash. |
| Listing and promotional media | Three game-rendered covers show Sejjil above an alpine landscape. The two silent edits highlight flight and equipment destruction. No visible human impact in the selected footage. Both portal builds display BGM-109. | Keep the fictional setting clear. Avoid targeting portraits, identifiable current conflicts and claims of official age certification. |

## Drone Campaign

The [23 objectives](../../src/config/target-course.ts) include depots, radars, hangars, barracks, batteries and command buildings in settlements. The [six aircraft](desert-front.md) use fictional arcade roles and recognizable equipment names. Five strike directly. The MQ-9 Reaper releases a player-guided projectile. The [wallet](career.md) awards no bonus for damage to nearby structures. Check the marked objective, nearby homes, collapse effects and results wording on each approach. Keep conflict framing fictional and review aircraft branding before any submission.

## Incentives, generated assets and listing

- **Rewards.** The [wallet](../../src/game/career.ts) pays for the first vehicle once. The [results screen](../../src/ui/screens/garage.tsx) pairs “Eliminated” with named story objectives. If reviewers object to that association, prefer a facility name and neutral completion language. Basic has no ads. In Full, the cash component of an optional video bonus uses distance only, excluding objective payouts and rings. Avoid copy suggesting extra rewards for a human hit or real cash. [CrazyGames ad rules](https://docs.crazygames.com/requirements/ads/) cover the disabled Basic phase and opt-in Full offers.
- **Generated material.** The [FAQ](https://docs.crazygames.com/faq/) discusses AI-assisted art, coding and sound. I found no blanket ban or universal AI-label requirement in that FAQ, the [quality guidelines](https://docs.crazygames.com/requirements/quality/) or their linked developer agreement. Answer any submission questions accurately. The [asset review](asset-review.md) documents generated Voss and commander portraits and Kokoro bm_george speech in the opening and two radio calls. These are prerecorded. Keep source records, confirm authorized inputs, distribution rights and absence of unintended likenesses or endorsements. The [Sandbox editor](../../src/config/sandbox-layout.ts) places preset objects locally. It has no prompt generator or public chat. The agreement’s §4.5 deals with player-created content.
- **Title and rights.** The [title screen](../../index.html) and proposed listing agree on Tactical Missile Launcher. A limited public search found related names such as [Missile Attack](https://www.crazygames.com/game/missile-attack-zzb), without establishing an exact match or exclusive rights. The descriptive title may be hard to distinguish under [CrazyGames naming guidance](https://docs.crazygames.com/requirements/quality/). Consider a distinctive fictional subtitle if confusion arises. The [U.S. Copyright Office](https://www.copyright.gov/help/faq/faq-protect.html) distinguishes titles from copyrightable artwork. [Trademark clearance](https://www.uspto.gov/trademarks/search/comprehensive-clearance-search-similar-trademarks) involves similar names and uses as well. Review the title, logos, real vehicle names and promotional rights in the intended markets. No legal clearance is claimed.
- **Listing and replacements.** The [draft](release-review.md) correctly identifies 23 island missions shared by both fleets, optional $10 rings, Sarmat for the last three island missions and Sandbox after victory. Call the money game currency. Consider mentioning the fictional military campaign and destructive finale in the public description. For the [three covers and two previews](https://docs.crazygames.com/requirements/game-covers/), use original gameplay captures showing flight, rings, evasion and a marked equipment objective. Avoid simulated features, real-world insignia and human-impact thumbnails. Review new exports separately. Earlier checks describe only the files sampled.

## Evidence and limits

The Basic release candidate has 18 WebMs and two separate radio MP3s, with a revised opening and unchanged radio, objective and finale media. The [equipment briefings](airfield-films.md) show parked aircraft and a maintenance bay, with no characters.

All active films and calls decoded completely. Reviewed timecoded images and audio levels for the opening, 16 short films across 22 transitions, both calls and the ending. Chrome checked each objective overlay and the ending at 980 × 554. The [radio calls](boss-radio.md) now hold visible pictures while voice playback finishes. The ending has 2 dB more playback headroom. Live replay checks included the headquarters and maintenance shed. This sample cannot establish frame-by-frame coverage or hosted behavior.

The [current previews](release-review.md#submission-media) show two rings, radar and headquarters destruction, a defended approach and a maintenance hangar strike. Both cuts end the opening flight before contact with the scout. Reviewed timecoded frames and performed full local decode checks.

The scope of the portal exclusion follows [distribution settings](../../src/config/distribution.ts), [city rendering](../../src/render/environment/city-view.ts) and the [Basic and Full checks](../../src/render/environment/city-view.test.ts). The [scout animation](../../src/render/environment/course-view.ts) is standalone only. See also [campaign objectives](../../src/config/target-course.ts), [mission rules](../../src/config/campaign-regions.ts), [briefing overlays](../../src/game/intro.ts), [career payouts](../../src/game/career.ts), [Sandbox pieces](../../src/config/sandbox-layout.ts) and [ending animation](../../assets-src/broadcast/finale.js).

## References

- [CrazyGames gameplay requirements](https://docs.crazygames.com/requirements/gameplay/) specify an audience aged 13 and older and require PEGI 12 compatibility.
- [CrazyGames submission FAQ](https://docs.crazygames.com/faq/) describes the initial QA review, including suitability of themes and alignment with PEGI 12.
- [PEGI age labels and content descriptors](https://pegi.info/what-do-the-labels-mean) distinguish non-realistic violence involving human-like characters at 12 from increasingly realistic violence at higher ages. The absence of gore alone cannot establish eligibility.

## Changelog

- 2026-12-20 — Removed the portal soldier, reviewed the revised opening, and documented Drone Campaign objectives and persistent damage. Keep commander targets and nuclear ending disclosed for eventual platform review.

- 2026-12-19 — Reviewed the updated covers, previews and 23-mission release package. Kept the second vehicle display change limited to CrazyGames.

- Implemented BGM-109 in Basic and Full and retained Tomahawk on standalone. Verified the purchase button, progress meter, receipt, Sandbox option and saved vehicle index across all three configurations. Full used a simulated SDK data store.

- Rechecked the 23-mission Basic Airfield build against the public gameplay, PEGI, originality and rights guidance. Added the mission coverage, reward checks, synthetic media assessment and a suggested QA note. No changes to gameplay or media.

- 2026-12-19 — Compared mission 1 with publicly listed games and kept the scout unchanged. Reviewed both equipment sequences and updated the commander mission numbers.

- 2026-12-19 — Rechecked the media hashes in the new workshop candidate. Reviewed the new landscape and portrait clips.

- Reviewed the 22-mission Basic candidate with rings, base defence and impact replay. Recorded the portal pedestrian exclusion, the separate scout encounter, portrait briefings, ending, promotional material and outstanding checks.
- Compared the opening scout with three public CrazyGames descriptions and added a portal-specific presentation option and replay checks.
