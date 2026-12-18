# Heavy campaign artwork

| Field | Value |
|---|---|
| Status | implemented |
| Owner files | `assets-src/blender/build_campaign.py`, `assets-src/blender/campaign_heavy.py`, `assets-src/campaign-fleet.blend`, `public/assets/models/campaign-fleet.glb`, `src/render/missile/fleet.ts` |
| Depends on | [Campaign flight](campaign-flight.md) |

Keep the first two vehicle meshes, aircraft, dimensions and campaign timings. Give the three heavier exhibition models distinct silhouettes, painted panel work, contrasting metal trim, seams and curved markings. Use original fictional markings. Carry the four Sejjil fin pivots with StageS. Expose an illustrated exhaust recess at each separation. Keep rotating debris centred on its own section. Replay should show the spent stage moving away while seeking leaves live debris untouched.

## Checks

Review the Blender lineup and inspect the shipped GLB hierarchy, packed size and exhaust positions. Verify the Sejjil stage at release and rewind using a short presentation check. No simulation changes.

## Changelog

- Planned refreshed exterior art and cosmetic separation.
- Updated the display silhouettes, satin metal trim, livery and fin parenting. Checked Blender views and the two focused campaign mesh tests. The GLB uses 1,935,456 bytes and compresses to 477,669 bytes with the existing production packer.
- Checked live and replay fin ownership at release and rewind. Reset live debris when the vehicle changes or the live clock restarts. Exhaust follows the exposed section after the split.
