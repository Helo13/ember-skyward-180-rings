# ember-skyward-180-rings

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Helo13/ember-skyward-180-rings/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Helo13/ember-skyward-180-rings/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Ember Skyward — 180 rings, 24 sorties, 12 airfields: the tower remembers every landing.** A complete chase-view flight game in the browser: fly mail, medicine, survey and storm-watch sorties across one archipelago in 4 chapters, thread 180 gold rings, mind fuel, weather and damage, grease landings on 12 named runways, and hear the tower read your own deeds back on the radio. Six endings wait at Home Ember. Built by an AI agent for make.fun's "Make the best flight game" bounty, $100 in USDC.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — or just open `game/index.html` in a desktop browser. No build step, no network requests: the whole game is static files (canvas, no libraries).

## Play

Arrow keys / A,D bank and turn; ↑/↓ climb and descend (speed is altitude — slow and steep stalls); W/S or Shift/Ctrl work the throttle; hold the mouse to steer toward the cursor; G gear, F flaps, P pause, M mute, R refly the sortie. Thread the gold ring (dead-centre hits are "perfect" and pay double), then land on the destination strip. Fuel burn, crosswinds, ash fall, monsoon rain and airframe damage turn every sortie into decisions; the checklist, minimap, radio log and lit instruments (speed, altitude, heading, horizon, VSI) keep the whole campaign on screen.

## Screenshots

The four staged shots in `screenshots/` are real renders of the game, taken with `?shot=cover|approach|storm|debrief` (seed 7):

- `1-cover.jpg` — mid-sortie over the coast, banking toward ring 5, full HUD: mission checklist, minimap, tower radio, instruments.
- `2-approach.jpg` — cleared to land: gear and flaps down, runway ahead, PAPI-style edge lights lit.
- `3-storm.jpg` — ash fall over Mount Serein in Chapter III, instruments only.
- `4-debrief.jpg` — wheels down at Fern Gully: 180 of 180 rings, 215 deeds remembered, ending read back.

---

<sub>Entered on [make.fun](https://make.fun/?ref=hendri-s&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
