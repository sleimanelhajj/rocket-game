# What makes the next run worth playing?

Design proposals for playtesting, 2026-12-12. None of the proposals below are enabled in the game.

## What we learned

A fresh default [Distance Run](../specs/arc-run.md) lasted about 3.1 seconds in a replay.
The player then spends 2.5 seconds watching the impact before seeing results. The first
attempt paid $7. Repeating it once unlocked the $10 Fuel upgrade. That makes the opening
easy to understand, but a player can repeat the same input through the entire career.

In the [career check](../specs/career.md), a script that bought the cheapest available
upgrade completed all 162 purchases in 183 launches without steering. Another fixed start
took 107 launches. The two series took about 70 and 81 minutes respectively before time spent in menus. Giving players
another 40 levels would leave the basic decision unchanged.

The [Missile Evolve store listing and player reviews](https://play.google.com/store/apps/details?id=com.Konsordo.MissileEvolve&hl=en&gl=us)
illustrate the trade-off. The listing emphasizes progression and momentum. Some reviewers
single out abrupt movement after fuel loss and time spent between short attempts.
Those comments suggest questions to test with our players. They do not measure this game's reception.

## What I would build, in order

### 1. Give the second run a purpose

After a first 73 m run, offer **Reach 77 m** or **Finish between 69 and 77 m twice**.
Derive these challenges from the player's own results. Use a 5% stretch or a 5% band rounded
outwards. For consistency, require a deliberate change between attempts, such as using a
different throttle setting. An identical unattended repeat should not earn a skill medal.

Keep the choice optional, give it a visible progress counter and award a first-clear medal.
Keep normal earnings even on a miss. Count progress against a fixed set of upgrade levels.
If the player buys an upgrade, let them start a fresh challenge or continue with the original
levels temporarily. Never take a purchase away.

### 2. Let players tell whether they improved

Show a small comparison with the player's best attempt at the same upgrade levels at the
same elapsed time. When they cross the old best, briefly acknowledge it. At results show
one useful sentence such as **You gained 8 m with the same upgrades**. On a newly upgraded
run, give the previous result and the new level separately so the player can tell what changed.

Keep the impact visible. Put **Retry** and the next affordable purchase on that same
results screen, with no extra reward dialog. Offer a one-tap retry with unchanged settings.

### 3. Make saving for a milestone a choice

Let the player pin an upgrade and see the cash still needed. With $14, offer a genuine
decision between buying $10 Fuel now or saving $6 more for the first $20 Controls level.
At a milestone, offer a no-payout practice turn with the new level before spending.
Allow comparison with previously owned levels without resetting the career.

### 4. Add a fair challenge for two friends

Generate a small shareable code for a three-run series with identical temporary upgrades
and the same scoring rule. Score the best two of three so a single mistake is recoverable.
Keep the results separate from the wallet. The first version can compare results locally
on one computer, without accounts or an online leaderboard.

### 5. Give the finished career a reason to continue

Offer a rotating set of short challenges using earlier upgrade levels. Award a permanent
medal for each new rule mastered and keep the previous challenges available for practice.
Skip daily attendance rewards and compulsory resets.

## First playtest

Test the first two ideas together before building the rest. Have players try the current
version and the challenge version in alternating order. Give both versions the same prices
and starting progress. Let players stop when they want. Record voluntary retries after
a missed goal, whether the player changes their approach, time spent waiting, and whether
they can explain their next purchase. Ask what made them try again or stop.

A useful early signal would be more second attempts with a deliberate change and fewer
players waiting for the results screen without knowing what to try. If extra attempts
come only from longer waits for upgrades, keep the prices and revisit the challenges.
