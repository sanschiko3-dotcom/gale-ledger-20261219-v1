# gale-ledger-20261219-v1

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/sanschiko3-dotcom/gale-ledger-20261219-v1/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/sanschiko3-dotcom/gale-ledger-20261219-v1/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**GALE LEDGER — 8 sorties, 24 stages, 4 aircraft, 18 refits, 24 medals, 3 storm fronts.**
A rescue flying-boat campaign over the Veyra Archipelago: chase view over islands, sea lanes
and a lit runway 27, target rings to thread, a per-stage goal checklist with bonus goals,
two-option decisions with explicit costs (bingo fuel, damaged flap, short final), per-surface
damage that changes how the plane flies (left float 38% — no water landing; right engine 74% —
thrust −14%; left flap stuck at 10% — she rolls right), harbour radio dialog, a credits/refit/
medal economy, seven lit instrument dials plus speed/altitude tapes, compass and chart — and a
storm front with a landfall timer closing on the harbour. Bring every soul home.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Keys: arrows / WASD fly · SHIFT throttle · SPACE flare & drop · 1 / 2 make the decision ·
ENTER next · P pause · M mute · R retry stage. The game is static files in `game/` with no
network requests and no assets; `main.ts` (Node 22, standard library only) is the hand-in
program that copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
