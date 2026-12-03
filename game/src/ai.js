// ai.js — rival driver brains: follow the racing line, brake for corners,
// rubber-band gently, and spread out so cars don't bunch up.
// Returns input { throttle, brake, steer } in the same shape physics.js
// takes, so the main loop feeds AI cars through updateCar unchanged.
// No DOM, no canvas, no imports.

import { pointAt, nearestSample } from './track.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Per-car personality, seeded once from the car's grid slot so every rival
// drives a little differently but deterministically.
function personality(car) {
  if (!car._ai) {
    const seed = (car.gridSlot + 1) * 0.6180339887;
    const frac = seed - Math.floor(seed);
    car._ai = {
      // Preferred lateral offset from the centreline (world units).
      lane: (frac - 0.5) * 2 * 90,
      // How much the lane wobbles over time (world units).
      wobbleAmp: 25 + frac * 45,
      wobbleFreq: 0.12 + frac * 0.18,
      // Reaction / skill: higher = later braking, tighter line.
      skill: 0.55 + frac * 0.45,
      // Rubber-band strength.
      rubber: 0.5 + frac * 0.5,
    };
  }
  return car._ai;
}

// Max |curvature| over the road ahead, using the per-sample curvature
// baked in by buildTrack — cheaper and smoother than re-deriving angles.
function maxCurvatureAhead(track, progress, distance) {
  const step = track.length / track.totalSamples;
  const count = Math.max(1, Math.round(distance / step));
  const i0 = Math.floor((((progress % track.length) + track.length) % track.length) / step);
  let max = 0;
  for (let k = 0; k < count; k++) {
    const c = Math.abs(track.samples[(i0 + k) % track.totalSamples].curv || 0);
    if (c > max) max = c;
  }
  return max;
}

export function updateAI(car, track, dt, race = {}) {
  const p = personality(car);
  const now = car._raceTime ?? 0;

  // Lookahead grows with speed so the car aims further down the road.
  const speed = Math.abs(car.speed);
  const lookahead = 180 + speed * 0.85;

  // Wobbling lane target: the car drifts across its lane over time, which
  // also keeps rivals from driving in a perfect single file.
  const wobble = Math.sin(now * p.wobbleFreq * Math.PI * 2) * p.wobbleAmp;
  const target = pointAt(track, car.progress + lookahead);
  const tx = target.x + -Math.sin(target.angle) * (p.lane + wobble);
  const ty = target.y + Math.cos(target.angle) * (p.lane + wobble);

  // Steer toward the target point.
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const angleDiff = wrapAngle(desired - car.angle);
  let steer = clamp(angleDiff * 2.2, -1, 1);

  // --- Corner braking: if the road bends hard ahead, slow down ---
  // Curvature is rad per world unit; a hairpin is ~0.004, a gentle
  // sweeper ~0.0006. Safe speed falls as curvature rises; skill pushes it up.
  const corner = maxCurvatureAhead(track, car.progress, lookahead);
  const cornerSpeed = 520 - corner * 95000 * (1.15 - p.skill * 0.3);
  const safeSpeed = Math.max(140, cornerSpeed);

  let throttle = 1;
  let brake = 0;
  if (speed > safeSpeed) {
    brake = clamp((speed - safeSpeed) / 120, 0, 1);
    throttle = 0.25;
  }
  // If the target point is far off to the side, we are pointing the wrong
  // way (spin / wrong line): lift off so we don't plough into the wall.
  if (Math.abs(angleDiff) > 0.9) {
    throttle = Math.min(throttle, 0.4);
    if (speed > 200) brake = Math.max(brake, 0.5);
  }

  // --- Rubber-banding: keep the race close without making it fake ---
  const player = race.player;
  if (player && player !== car && !player.finished) {
    const gap = player.progress + (player.lap - 1) * track.length
      - (car.progress + (car.lap - 1) * track.length);
    if (gap > 300) {
      // Behind the player: a touch more throttle, a touch later braking.
      throttle = 1;
      brake *= 0.55 * p.rubber + 0.45;
    } else if (gap < -800) {
      // Far ahead of the player: ease off slightly so the player can catch up.
      throttle = Math.min(throttle, 0.82);
    }
  }

  // --- Avoid bunching: if another car is right ahead, shift lane ---
  const others = race.cars || [];
  for (const other of others) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < 120 * 120) {
      // Car ahead in roughly the same direction: steer away from it.
      const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      if (ahead > 0) {
        const side = dx * -Math.sin(car.angle) + dy * Math.cos(car.angle);
        steer = clamp(steer - Math.sign(side || 1) * 0.45, -1, 1);
      }
    }
  }

  // Off-track recovery: steer back toward the centreline hard.
  if (car.offTrack) {
    const near = nearestSample(track, car.x, car.y, car._hint || 0);
    const centre = track.samples[near.index];
    const back = Math.atan2(centre.y - car.y, centre.x - car.x);
    steer = clamp(wrapAngle(back - car.angle) * 2.5, -1, 1);
    throttle = Math.min(throttle, 0.7);
  }

  return { throttle, brake, steer };
}
