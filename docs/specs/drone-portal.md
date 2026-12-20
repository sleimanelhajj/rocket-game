# Chapter 2 cloud saves

Status — implemented and tested locally

Owner files — `src/game/{portal.test,campaign-save,career}.ts`.

The [Full portal](portal.md) keeps both [campaigns](desert-front.md) in one timestamped career string at the existing key. The version 4 career keeps Chapter 1 at the root. Its optional `desert` record identifies the drone fleet with `drone: true` and saves the aircraft, all seven upgrade levels, cash, best distance, completed IDs and any damage, tree strikes or nuclear purchase.

Reset puts the drone record in `beforeReset.desert`. After a new session, undo restores both campaigns in a single write. The portal treats the nested records as part of the serialized career. The career loader handles their validation.

Verify with the simulated SDK in `src/game/portal.test.ts`. Check the key, write count, reset backup, undo and subsequent reload without network access or local mirrors.

## Changelog

- Verified a combined round trip, reset and undo with the simulated SDK. Hosted testing remains on hold.
