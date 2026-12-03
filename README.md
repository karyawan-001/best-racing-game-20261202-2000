[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/karyawan-001/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/karyawan-001/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Ember GP — 3 tracks, 6 cars, 3 modes, 18 races of arcade racing

Ember GP is an original top-down arcade racer that runs entirely from local
files in a desktop browser. No downloads, no accounts, no network: open
`game/index.html` and drive. Six drivers line up on the grid, three laps
decide the points, and the championship is settled over three very different
circuits — a sunny coastal sweeper, a harbour at dusk, and a floodlit ridge
at night.

## What is inside

- **3 hand-shaped circuits** — Ember Coast (day, S-curves and a hairpin),
  Harbour Lights (dusk, chicane and a long bridge straight), Neon Ridge
  (night, hairpin and tunnel section). Every track is a closed loop sampled
  from a Catmull-Rom spline, so each one drives differently.
- **6 cars with their own handling** — Volt Striker, Moss Racer, and four
  more, each with distinct acceleration, top speed, grip, and drift numbers.
  Pick the grippy one for the hairpins or the fast one for the straights.
- **3 race modes** — Grand Race against 5 AI rivals, Time Trial against
  your own best lap, and a 3-round Championship with points across all
  three circuits.
- **A full race weekend feel** — 3-2-1-GO countdown, 6-car grid starts,
  live position (1st–6th), lap counter, race timer, best lap, speed lines,
  skid marks when you drift, and a podium-style results table at the flag.
- **AI that races you, not past you** — five rivals follow racing lines
  with their own skill, brake for corners, and rubber-band just enough to
  keep the field close for the whole race.
- **A HUD that stays off the road** — score across the top, position and
  credits top-left, minimap and timer top-right, a big km/h readout
  bottom-right, and lap time bottom-left.
- **Sound from nothing but code** — engine hum that follows your speed,
  skid noise, countdown beeps, and a finish fanfare, all synthesized with
  WebAudio. M mutes.
- **Scoring that rewards clean speed** — 25 points for a win, 150 per lap,
  drift points while sliding on the tarmac, and a 200-point bonus for a
  lap with no off-track moment.

## Controls

| Key | Action |
| --- | --- |
| W / Up arrow | Accelerate |
| S / Down arrow | Brake / reverse |
| A D / Left Right arrows | Steer |
| Space | Handbrake (drift) |
| Enter | Start race / confirm |
| R | Race again after the finish |
| M | Mute / unmute sound |
| Esc | Pause |
| Mouse | Pick a car, track, or mode on the menu |

Brake early for the hairpins and the chicane: the corners reward a slow
entry and a fast exit, and drifting through them banks points while it
costs a little grip.

## How to run locally

Serve the `game/` folder with any static server and open it in desktop
Chrome. The kit's helper does it in one command:

```sh
node serve.ts
```

Then open http://localhost:8080 and pick a car, a track, and a mode.
Everything the game loads is a file under `game/`; it makes zero network
requests.

## How it is built

The source is split into one file per job under `game/src/`: `config.js`
holds the cars, tracks, and modes; `track.js` builds the spline circuits;
`car.js` holds car state; `physics.js` moves the cars and counts laps;
`ai.js` drives the five rivals; `render.js` draws the world; `hud.js`
draws the interface; `audio.js` synthesizes sound; `input.js` reads the
keyboard and mouse; `main.js` runs the loop and the race states. The
screenshots in `screenshots/` are real renders of this same code.

## License

MIT — see `LICENSE`.
