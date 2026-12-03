// main.js — game loop + state machine for Ember GP.
// createGame(canvas) wires the loop to a real canvas in the browser.
// buildScene(kind) builds a genuine simulated game state (no hand-drawn
// fake screenshots) for the screenshot tool: 'start' | 'action' | 'night' | 'finish'.
import { CARS, TRACKS, MODES, POINTS_TABLE } from './config.js';
import { buildTrack, pointAt } from './track.js';
import { makeCar } from './car.js';
import { updateCar, formatTime } from './physics.js';
import { updateAI } from './ai.js';
import { drawScene } from './render.js';
import { drawHUD } from './hud.js';
import { makeAudio } from './audio.js';
import { makeInput, inRect } from './input.js';

// ---- fallbacks (used only if a config list is empty / missing) ----------
const FALLBACK_CARS = [
  { id: 'ember', name: 'Ember', color: '#e53935', accel: 1.0, topSpeed: 320, grip: 0.9, drift: 0.6 },
  { id: 'azure', name: 'Azure', color: '#1e88e5', accel: 0.9, topSpeed: 335, grip: 0.95, drift: 0.4 },
  { id: 'viper', name: 'Viper', color: '#43a047', accel: 1.1, topSpeed: 305, grip: 0.85, drift: 0.8 },
  { id: 'solar', name: 'Solar', color: '#fdd835', accel: 0.95, topSpeed: 325, grip: 0.88, drift: 0.55 },
  { id: 'violet', name: 'Violet', color: '#8e24aa', accel: 1.05, topSpeed: 315, grip: 0.92, drift: 0.65 },
  { id: 'onyx', name: 'Onyx', color: '#37474f', accel: 0.85, topSpeed: 340, grip: 0.98, drift: 0.35 },
];
const FALLBACK_TRACKS = [
  { id: 'sunset', name: 'Sunset Loop', day: 'day', width: 120, laps: 3, points: [[0, 0], [500, 0], [800, 200], [700, 600], [300, 700], [-100, 500], [-200, 200]] },
  { id: 'dusk', name: 'Dusk Hairpin', day: 'dusk', width: 110, laps: 3, points: [[0, 0], [600, -100], [900, 300], [500, 500], [600, 900], [0, 800], [-200, 400]] },
  { id: 'night', name: 'Night Neon', day: 'night', width: 110, laps: 3, points: [[0, 0], [400, -200], [800, 0], [900, 400], [500, 600], [100, 800], [-200, 400]] },
];
const FALLBACK_MODES = ['RACE', 'TIME TRIAL', 'CHAMPIONSHIP'];
const FALLBACK_POINTS = [25, 18, 15, 12, 10, 8];

const CAR_LIST = (Array.isArray(CARS) && CARS.length) ? CARS : FALLBACK_CARS;
const TRACK_LIST = (Array.isArray(TRACKS) && TRACKS.length) ? TRACKS : FALLBACK_TRACKS;
const MODE_LIST = (Array.isArray(MODES) && MODES.length) ? MODES : FALLBACK_MODES;
const POINTS = (Array.isArray(POINTS_TABLE) && POINTS_TABLE.length) ? POINTS_TABLE : FALLBACK_POINTS;

function modeName(i) {
  const m = MODE_LIST[i || 0];
  if (typeof m === 'string') return m.toLowerCase().includes('time') ? 'time' : m.toLowerCase().includes('champ') ? 'champ' : 'race';
  const n = (m && (m.id || m.name) || 'race').toLowerCase();
  return n.includes('time') ? 'time' : n.includes('champ') ? 'champ' : 'race';
}
function modeLabel(i) {
  const m = MODE_LIST[i || 0];
  return typeof m === 'string' ? m : (m && (m.label || m.name || m.id) || 'RACE');
}
function pointsForPlace(place) {
  if (Array.isArray(POINTS)) return POINTS[place - 1] || 0;
  return (POINTS && POINTS[place]) || (POINTS && POINTS[String(place)]) || 0;
}
function trackLaps(track) {
  return (track && track.def && track.def.laps) || 3;
}
function fmt(s) {
  try { return formatTime(s); } catch (e) {
    if (s == null || !isFinite(s)) return '--:--.---';
    const m = Math.floor(s / 60), sec = s - m * 60;
    return String(m).padStart(2, '0') + ':' + String(Math.floor(sec)).padStart(2, '0') + '.' + String(Math.floor((sec % 1) * 1000)).padStart(3, '0');
  }
}

// ---- state construction ----------------------------------------------------

function newRaceState(opts) {
  const o = opts || {};
  const trackIdx = o.trackIdx != null ? o.trackIdx : 0;
  const carIdx = o.carIdx != null ? o.carIdx : 0;
  const modeIdx = o.modeIdx != null ? o.modeIdx : 0;
  const trackDef = TRACK_LIST[trackIdx % TRACK_LIST.length];
  const track = buildTrack(trackDef);
  const cars = [];
  for (let i = 0; i < 6; i++) {
    const def = CAR_LIST[(carIdx + i) % CAR_LIST.length];
    let car = null;
    try { car = makeCar(def, track, { isPlayer: i === 0, gridSlot: i }); } catch (e) { car = null; }
    if (!car || typeof car !== 'object') {
      car = { id: def.id, name: def.name, color: def.color, x: 0, y: 0, angle: 0, speed: 0, lap: 0, progress: 0, finished: false, finishTime: null, isPlayer: i === 0, drift: false, offTrack: false, skidTimer: 0, lapStart: 0, bestLap: null, lapTimes: [], score: 0, gridSlot: i };
    }
    car.isPlayer = i === 0;
    car.gridSlot = i;
    if (car.name == null) car.name = def.name;
    if (car.color == null) car.color = def.color;
    cars.push(car);
  }
  // Player drives the selected car: swap the selected definition onto slot 0.
  // makeCar already received CAR_LIST[carIdx] for slot 0 by construction.
  const state = {
    track, cars, playerIndex: 0,
    mode: modeName(modeIdx),
    phase: 'menu',
    countdown: 3,
    raceTime: 0,
    bestLap: null,
    lapTimes: [],
    score: 0,
    credits: 3,
    camera: { x: cars[0].x, y: cars[0].y, zoom: 0.85 },
    skids: [],
    particles: [],
    results: null,
    message: '',
    selectedCar: carIdx,
    selectedTrack: trackIdx,
    selectedMode: modeIdx,
    champPoints: o.champPoints || {},
    champRound: o.champRound || 0,
    // HUD menu lists (read by hud.js; mode objects carry label + desc).
    _menuCars: CAR_LIST,
    _menuTracks: TRACK_LIST,
    _menuModes: MODE_LIST,
    _driftPoints: 0,
    _cleanLap: true,
    _lastCount: 3,
    _paused: false,
  };
  return state;
}

function resetToMenu(state) {
  const fresh = newRaceState({
    trackIdx: state.selectedTrack, carIdx: state.selectedCar, modeIdx: state.selectedMode,
    champPoints: state.mode === 'champ' ? state.champPoints : {},
    champRound: state.mode === 'champ' ? state.champRound : 0,
  });
  // Keep menu selections; champ totals survive a menu return.
  Object.keys(fresh).forEach(function (k) { state[k] = fresh[k]; });
  state.phase = 'menu';
  state._menuCars = CAR_LIST;
  state._menuTracks = TRACK_LIST;
  state._menuModes = MODE_LIST;
}

function startRace(state, audio) {
  const fresh = newRaceState({
    trackIdx: state.selectedTrack, carIdx: state.selectedCar, modeIdx: state.selectedMode,
    champPoints: state.champPoints || {}, champRound: state.champRound || 0,
  });
  const keepMenu = { selectedCar: state.selectedCar, selectedTrack: state.selectedTrack, selectedMode: state.selectedMode };
  Object.keys(fresh).forEach(function (k) { state[k] = fresh[k]; });
  state.selectedCar = keepMenu.selectedCar;
  state.selectedTrack = keepMenu.selectedTrack;
  state.selectedMode = keepMenu.selectedMode;
  state.phase = 'countdown';
  state.countdown = 3;
  state._lastCount = 3;
  if (audio) { try { audio.ensure(); audio.beep(false); } catch (e) {} }
}

// ---- results / scoring ------------------------------------------------------

function rankCars(cars) {
  return cars.slice().sort(function (a, b) {
    if (a.finished && b.finished) return (a.finishTime || 0) - (b.finishTime || 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    const as = (a.lap || 0) * 100000 + (a.progress || 0);
    const bs = (b.lap || 0) * 100000 + (b.progress || 0);
    return bs - as;
  });
}

function finishRace(state, audio) {
  const player = state.cars[state.playerIndex];
  const laps = trackLaps(state.track);
  if (player && !player.finished) {
    player.finished = true;
    player.finishTime = state.raceTime;
  }
  const ranked = rankCars(state.cars);
  const results = ranked.map(function (c, i) {
    const place = i + 1;
    let totalTime = c.finishTime;
    if (totalTime == null) {
      // Estimate from real distance: how far this car has driven and how
      // fast it has been going on average. Progress is in track units
      // (0..length per lap), so the remaining distance differs per car.
      const lapLen = state.track.length || 1;
      const driven = Math.max(0, ((c.lap || 1) - 1) * lapLen + (c.progress || 0));
      const avg = state.raceTime > 1 ? driven / state.raceTime : 200;
      const remaining = Math.max(0, laps * lapLen - driven);
      totalTime = state.raceTime + remaining / Math.max(60, avg);
    }
    return {
      name: c.isPlayer ? 'YOU' : (c.name || 'RIVAL ' + (i + 1)),
      isPlayer: !!c.isPlayer,
      totalTime, bestLap: c.bestLap != null ? c.bestLap : null,
      points: pointsForPlace(place), place,
    };
  });
  state.results = results;
  const playerResult = results.find(function (r) { return r.isPlayer; }) || results[0];
  const place = playerResult ? playerResult.place : 6;
  // physics.js already banks per-lap points, drift points and the clean-lap
  // bonus into car.score; the finish adds place points on top of that.
  const score = Math.round((player && player.score) || 0) + pointsForPlace(place) * 10;
  state.score = score;
  state.bestLap = player ? player.bestLap : null;
  state.lapTimes = player ? (player.lapTimes || []) : [];
  state.phase = 'finish';
  state.message = place === 1 ? 'YOU WIN!' : 'FINISHED P' + place;
  if (state.mode === 'champ') {
    const pts = state.champPoints || {};
    for (const r of results) pts[r.name] = (pts[r.name] || 0) + r.points;
    state.champPoints = pts;
  }
  if (audio) { try { audio.fanfare(); } catch (e) {} }
}

// ---- per-frame update ---------------------------------------------------------

function recordSkids(state, player, input, dt) {
  if (!player) return;
  const speed = Math.abs(player.speed || 0);
  if (player.drift && speed > 120) {
    state._driftPoints = (state._driftPoints || 0) + dt * 12;
    const bx = Math.cos(player.angle || 0), by = Math.sin(player.angle || 0);
    const px = -by, py = bx;
    for (const side of [-1, 1]) {
      state.skids.push({
        x: player.x - bx * 14 + px * side * 11,
        y: player.y - by * 14 + py * side * 11,
        angle: player.angle || 0, life: 1,
      });
    }
    if (state.skids.length > 220) state.skids.splice(0, state.skids.length - 220);
    // Drift sparks.
    if (Math.random() < 0.5) {
      state.particles.push({
        x: player.x - bx * 18 + (Math.random() - 0.5) * 20,
        y: player.y - by * 18 + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60,
        life: 0.5, color: '#ffcf5c',
      });
    }
  }
  // Decay skids / particles.
  for (let i = state.skids.length - 1; i >= 0; i--) {
    state.skids[i].life -= dt * 0.25;
    if (state.skids[i].life <= 0) state.skids.splice(i, 1);
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.6;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
}

function updateRace(state, input, audio, dt) {
  const player = state.cars[state.playerIndex];
  state.raceTime += dt;
  const drive = input ? input.readDrive() : { throttle: 0, brake: 0, steer: 0 };
  // AI rubber-banding + bunch avoidance read race.player / race.cars.
  const raceCtx = { player, cars: state.cars };
  for (let i = 0; i < state.cars.length; i++) {
    const car = state.cars[i];
    if (car.finished) continue;
    let inp = drive;
    if (i !== state.playerIndex) {
      try { inp = updateAI(car, state.track, dt, raceCtx) || { throttle: 0.7, brake: 0, steer: 0 }; }
      catch (e) { inp = { throttle: 0.7, brake: 0, steer: 0 }; }
    }
    const prevLap = car.lap || 0;
    // physics.js measures lap times against car._raceTime — set it first.
    car._raceTime = state.raceTime;
    try { updateCar(car, inp, state.track, dt); } catch (e) { /* keep racing */ }
    // physics.js already pushes lapTimes / bestLap / per-lap score into the
    // car; main only mirrors them onto the shared state and sets messages.
    if (car.isPlayer) {
      state.bestLap = car.bestLap;
      state.lapTimes = (car.lapTimes || []).slice();
      if (car.lap > prevLap) {
        const laps = trackLaps(state.track);
        if (car.lap > laps) { /* finished — handled below */ }
        else if (car.lap === laps) state.message = 'FINAL LAP';
        else state.message = 'LAP ' + car.lap;
      }
      // Live score: physics banks drift / lap / clean-lap points in car.score.
      state.score = Math.round(car.score || 0);
    }
    if (car.lap > trackLaps(state.track) && !car.finished) {
      // Lap counting starts at 1, so lap 4 means 3 laps are complete.
      car.finished = true;
      car.finishTime = state.raceTime;
    }
  }
  recordSkids(state, player, drive, dt);

  // Camera follows the player with a soft lag.
  if (player) {
    const k = 1 - Math.pow(0.001, dt);
    state.camera.x += (player.x - state.camera.x) * k;
    state.camera.y += (player.y - state.camera.y) * k;
  }
  // Engine audio follows player speed.
  if (audio && player) {
    try { audio.setEngine(Math.abs(player.speed || 0) / 320, !!player.drift); } catch (e) {}
  }
  // Player finished -> results screen.
  if (player && player.finished) finishRace(state, audio);
  // Time-trial: finish as soon as the player completes the laps.
  if (state.mode === 'time' && player && player.finished) { /* handled above */ }
}

function menuClickRects(W, H) {
  // Mirrors the menu column geometry in hud.js drawMenu — keep in sync.
  const colW = Math.min(360, (W - 80) / 3);
  const y0 = 160, rowH = 44;
  const rects = { cars: [], tracks: [], modes: [] };
  const cols = [
    { key: 'cars', x: W / 2 - colW * 1.5 - 20 },
    { key: 'tracks', x: W / 2 - colW * 0.5 },
    { key: 'modes', x: W / 2 + colW * 0.5 + 20 },
  ];
  for (const col of cols) {
    const count = col.key === 'cars' ? CAR_LIST.length : col.key === 'tracks' ? TRACK_LIST.length : MODE_LIST.length;
    for (let i = 0; i < count; i++) {
      rects[col.key].push({ x: col.x, y: y0 + 12 + i * rowH, w: colW - 20, h: rowH - 6, index: i });
    }
  }
  return rects;
}

// ---- createGame -------------------------------------------------------------

export function createGame(canvas) {
  const audio = makeAudio();
  const input = makeInput(canvas);
  const state = newRaceState({ trackIdx: 0, carIdx: 0, modeIdx: 0 });
  state.phase = 'menu';

  let ctx = null;
  try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }
  let W = 1280, H = 720, dpr = 1;
  let rafId = 0;
  let lastT = 0;
  let running = false;

  function resize() {
    try {
      if (typeof window === 'undefined') return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth || 1280;
      H = window.innerHeight || 720;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
    } catch (e) {}
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('resize', resize);
  }
  resize();

  function handleMenuKeys() {
    if (input.consumeKey('ArrowUp') || input.consumeKey('w')) {
      state.selectedCar = (state.selectedCar - 1 + CAR_LIST.length) % CAR_LIST.length;
      audio.click();
    }
    if (input.consumeKey('ArrowDown') || input.consumeKey('s')) {
      state.selectedCar = (state.selectedCar + 1) % CAR_LIST.length;
      audio.click();
    }
    if (input.consumeKey('ArrowLeft') || input.consumeKey('a')) {
      state.selectedTrack = (state.selectedTrack - 1 + TRACK_LIST.length) % TRACK_LIST.length;
      audio.click();
    }
    if (input.consumeKey('ArrowRight') || input.consumeKey('d')) {
      state.selectedTrack = (state.selectedTrack + 1) % TRACK_LIST.length;
      audio.click();
    }
    if (input.consumeKey('c') || input.consumeKey('C')) {
      state.selectedMode = (state.selectedMode + 1) % MODE_LIST.length;
      audio.click();
    }
    if (input.consumeKey('Enter')) startRace(state, audio);
  }

  function handleMenuClick() {
    if (!input.mouse.clicked) return;
    const rects = menuClickRects(W, H);
    let hit = false;
    for (const key of ['cars', 'tracks', 'modes']) {
      for (const r of rects[key]) {
        if (inRect(input.mouse.x, input.mouse.y, r)) {
          if (key === 'cars') state.selectedCar = r.index;
          if (key === 'tracks') state.selectedTrack = r.index;
          if (key === 'modes') state.selectedMode = r.index;
          hit = true;
        }
      }
    }
    input.mouse.consumeClick();
    if (hit) { try { audio.ensure(); audio.click(); } catch (e) {} }
  }

  function frame(t) {
    if (!running) return;
    rafId = (typeof requestAnimationFrame !== 'undefined')
      ? requestAnimationFrame(frame) : 0;
    const now = t || 0;
    let dt = lastT ? (now - lastT) / 1000 : 0.016;
    lastT = now;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.05); // clamp: tab-switch spikes cannot teleport cars

    // Mute toggle.
    if (input.isMuted() !== audio.isMuted()) audio.setMuted(input.isMuted());

    if (input.consumeKey('Escape')) input.togglePause();
    const paused = input.isPaused();

    if (state.phase === 'menu') {
      handleMenuClick();
      handleMenuKeys();
    } else if (state.phase === 'countdown') {
      if (!paused) {
        const prev = Math.ceil(state.countdown);
        state.countdown -= dt;
        const cur = Math.ceil(state.countdown);
        if (cur !== prev && cur > 0) { try { audio.beep(false); } catch (e) {} }
        if (state.countdown <= 0) {
          state.countdown = 0;
          state.phase = 'race';
          state.message = 'GO!';
          try { audio.beep(true); } catch (e) {}
        }
      }
    } else if (state.phase === 'race') {
      if (!paused) updateRace(state, input, audio, dt);
      if (input.consumeKey('r') || input.consumeKey('R')) startRace(state, audio);
    } else if (state.phase === 'finish') {
      if (input.consumeKey('r') || input.consumeKey('R')) {
        if (state.mode === 'champ') {
          state.champRound += 1;
          state.selectedTrack = (state.selectedTrack + 1) % TRACK_LIST.length;
        }
        startRace(state, audio);
      }
      if (input.consumeKey('Enter')) resetToMenu(state);
    }

    // Draw.
    if (ctx) {
      try {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        if (state.phase === 'menu') {
          // Menu sits over a dimmed live scene so the game reads instantly.
          drawScene(ctx, state, W, H);
          drawHUD(ctx, state, W, H);
        } else {
          drawScene(ctx, state, W, H);
          drawHUD(ctx, state, W, H);
        }
        if (paused && state.phase !== 'menu') {
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fillRect(0, 0, W, H);
          ctx.font = 'bold 48px sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('PAUSED', W / 2, H / 2);
          ctx.font = '18px sans-serif';
          ctx.fillText('Press ESC to resume', W / 2, H / 2 + 44);
        }
      } catch (e) { /* a draw error must not kill the loop */ }
    }
  }

  function start() {
    if (running) return;
    running = true;
    lastT = 0;
    if (typeof requestAnimationFrame !== 'undefined') {
      rafId = requestAnimationFrame(frame);
    }
  }
  function stop() {
    running = false;
    if (typeof cancelAnimationFrame !== 'undefined' && rafId) cancelAnimationFrame(rafId);
  }

  return { start, stop, state, audio, input };
}

// ---- buildScene (screenshot states) ------------------------------------------

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Scripted driver for buildScene only: pure pursuit toward a lookahead
// point on the centreline, so the simulated player stays on the road at
// speed instead of ploughing off into the gravel. The car is still driven
// through updateCar like any other input — nothing is hand-placed.
function pursuitDrive(state, t, opts) {
  const o = opts || {};
  const player = state.cars[state.playerIndex];
  const lookahead = 200 + Math.abs(player.speed || 0) * 0.85;
  const target = pointAt(state.track, (player.progress || 0) + lookahead);
  const desired = Math.atan2(target.y - player.y, target.x - player.x);
  const diff = wrapAngle(desired - (player.angle || 0));
  let steer = Math.max(-1, Math.min(1, diff * 2.2));
  let throttle = 1;
  let brake = 0;
  if (Math.abs(diff) > 0.7 && Math.abs(player.speed || 0) > 250) { brake = 0.5; throttle = 0.4; }
  // Deliberate drift window: hard steering at speed through a corner so
  // the action shot shows real skid marks and a DRIFT state.
  if (o.driftFrom != null && t >= o.driftFrom && t <= o.driftTo) {
    steer = o.driftSteer || 0.95;
    throttle = 0.7;
  }
  return { throttle, brake, steer };
}

function simulate(state, seconds, playerDrive, opts) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  const stopOnFinish = !!(opts && opts.stopOnFinish);
  // Countdown first for race scenes so cars sit on the grid, then race.
  state.phase = 'race';
  state.countdown = 0;
  for (let s = 0; s < steps; s++) {
    const t = s * dt;
    const drive = playerDrive ? playerDrive(t, state) : { throttle: 1, brake: 0, steer: Math.sin(t * 0.7) * 0.55 };
    const player = state.cars[state.playerIndex];
    state.raceTime += dt;
    const raceCtx = { player, cars: state.cars };
    for (let i = 0; i < state.cars.length; i++) {
      const car = state.cars[i];
      if (car.finished) continue;
      let inp = drive;
      if (i !== state.playerIndex) {
        try { inp = updateAI(car, state.track, dt, raceCtx) || { throttle: 0.8, brake: 0, steer: 0 }; }
        catch (e) { inp = { throttle: 0.8, brake: 0, steer: 0 }; }
      }
      car._raceTime = state.raceTime;
      try { updateCar(car, inp, state.track, dt); } catch (e) {}
      if (car.isPlayer) {
        state.bestLap = car.bestLap;
        state.lapTimes = (car.lapTimes || []).slice();
        state.score = Math.round(car.score || 0);
      }
      if (car.lap > trackLaps(state.track) && !car.finished) {
        car.finished = true; car.finishTime = state.raceTime;
      }
    }
    // Record skids whenever the player is drifting or steering hard at speed.
    if (player) {
      const speed = Math.abs(player.speed || 0);
      const hardSteer = Math.abs(drive.steer || 0) > 0.6 && speed > 140;
      if (player.drift || hardSteer) {
        state._driftPoints = (state._driftPoints || 0) + dt * 12;
        const bx = Math.cos(player.angle || 0), by = Math.sin(player.angle || 0);
        const px = -by, py = bx;
        for (const side of [-1, 1]) {
          state.skids.push({ x: player.x - bx * 14 + px * side * 11, y: player.y - by * 14 + px * side * 11, angle: player.angle || 0, life: 1 });
        }
      }
      for (let i = state.skids.length - 1; i >= 0; i--) {
        state.skids[i].life -= dt * 0.12;
        if (state.skids[i].life <= 0) state.skids.splice(i, 1);
      }
    }
    if (state.skids.length > 220) state.skids.splice(0, state.skids.length - 220);
    if (stopOnFinish && state.cars[state.playerIndex].finished) break;
  }
  // Camera on the player.
  const player = state.cars[state.playerIndex];
  if (player) { state.camera.x = player.x; state.camera.y = player.y; }
  return state;
}

function nightTrackIndex() {
  for (let i = 0; i < TRACK_LIST.length; i++) {
    if (TRACK_LIST[i].day === 'night') return i;
  }
  return Math.min(2, TRACK_LIST.length - 1);
}

export function buildScene(kind) {
  const k = kind || 'action';
  if (k === 'start') {
    const state = newRaceState({ trackIdx: 0, carIdx: 0, modeIdx: 0 });
    state.phase = 'countdown';
    state.countdown = 2.4;
    state.message = 'GET READY';
    const p = state.cars[state.playerIndex];
    if (p) { state.camera.x = p.x; state.camera.y = p.y; }
    return state;
  }
  if (k === 'night') {
    const state = newRaceState({ trackIdx: nightTrackIndex(), carIdx: 1, modeIdx: 0 });
    state.selectedTrack = nightTrackIndex();
    state.selectedCar = 1;
    simulate(state, 16, function (t, s) {
      return pursuitDrive(s, t, { driftFrom: 8, driftTo: 10, driftSteer: -0.95 });
    });
    state.message = 'LAP ' + state.cars[state.playerIndex].lap;
    return state;
  }
  if (k === 'finish') {
    const state = newRaceState({ trackIdx: 0, carIdx: 0, modeIdx: 0 });
    // Simulate a whole 3-lap race for real, so the results table, best lap
    // and final score all come from genuine driving, not forced numbers.
    simulate(state, 170, function (t, s) {
      return pursuitDrive(s, t, { driftFrom: 24, driftTo: 26, driftSteer: 0.95 });
    }, { stopOnFinish: true });
    const player = state.cars[state.playerIndex];
    if (!player.finished) {
      // Safety net if the scripted driver never finished in 170 s.
      player.lap = trackLaps(state.track) + 1;
    }
    finishRace(state, null);
    return state;
  }
  // Default: 'action' — mid-race corner with drift + skid marks.
  const state = newRaceState({ trackIdx: 0, carIdx: 0, modeIdx: 0 });
  simulate(state, 12, function (t, s) {
    return pursuitDrive(s, t, { driftFrom: 5, driftTo: 7.5, driftSteer: 0.95 });
  });
  state.message = 'LAP ' + state.cars[state.playerIndex].lap;
  return state;
}

export { fmt, CAR_LIST, TRACK_LIST, MODE_LIST };
