// physics.js — arcade car physics + lap tracking + time formatting.
// Pure math and state updates. No DOM, no canvas, no imports.

import { nearestSample } from './track.js';
import { SCORE } from './config.js';

// NOTE: the main loop must set car._raceTime = elapsed race seconds before
// calling updateCar each frame; lap times are measured against that clock.

// World units per second at top speed 1.0. A ~12,000-unit lap at full chat
// takes roughly 25-30 seconds; slower cars and corners stretch it out.
const MAX_SPEED = 520;
const ACCEL_RATE = 340;
const BRAKE_RATE = 620;
const REVERSE_MAX = 150;
const DRAG = 0.35;

// Format seconds as "M:SS.mmm" (e.g. 75.432 -> "1:15.432").
export function formatTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '--:--.---';
  const total = Math.max(0, seconds);
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  const ms = Math.floor((total - Math.floor(total)) * 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

// Advance one car by dt seconds.
// input: { throttle: 0..1, brake: 0..1, steer: -1..1 }
export function updateCar(car, input, track, dt) {
  if (car.finished) return car;
  if (dt <= 0) return car;

  const throttle = Math.max(0, Math.min(1, input.throttle || 0));
  const brake = Math.max(0, Math.min(1, input.brake || 0));
  const steer = Math.max(-1, Math.min(1, input.steer || 0));

  const topSpeed = MAX_SPEED * (0.55 + 0.45 * car.topSpeed);

  // --- Longitudinal: throttle, brake, reverse, drag ---
  if (throttle > 0) {
    const accel = ACCEL_RATE * (0.5 + 0.5 * car.accel) * throttle;
    // Acceleration fades as we approach top speed (arcade feel).
    const headroom = Math.max(0, 1 - car.speed / topSpeed);
    car.speed += accel * headroom * dt;
  }
  if (brake > 0) {
    if (car.speed > 5) {
      car.speed -= BRAKE_RATE * brake * dt;
    } else {
      // Stopped (or nearly): brake becomes reverse.
      car.speed -= ACCEL_RATE * 0.45 * brake * dt;
      if (car.speed < -REVERSE_MAX) car.speed = -REVERSE_MAX;
    }
  }
  // Rolling drag + a little extra when coasting.
  car.speed -= car.speed * DRAG * dt;
  if (throttle === 0 && brake === 0 && Math.abs(car.speed) < 4) car.speed = 0;

  // --- Steering: sharper at low speed, damped at high speed, scaled by grip ---
  const speedFactor = Math.min(1, Math.abs(car.speed) / 220);
  const steerRate = 2.6 * (0.6 + 0.4 * car.grip) * (1 - 0.45 * speedFactor);
  const direction = car.speed >= 0 ? 1 : -1;
  car.angle += steer * steerRate * speedFactor * direction * dt;

  // --- Drift: hard steering at speed slides the car sideways ---
  const drifting = Math.abs(steer) > 0.75 && Math.abs(car.speed) > 240 && car.driftStat > 0.35;
  car.drift = drifting;
  if (drifting) {
    car.skidTimer += dt;
    // Lateral slide: velocity gains a sideways component; a touch of
    // speed is scrubbed off, but a high-drift car keeps most of it.
    const slide = (car.driftStat - 0.35) * 90 * Math.sign(steer);
    car.x += -Math.sin(car.angle) * slide * dt * 0.35;
    car.y += Math.cos(car.angle) * slide * dt * 0.35;
    car.speed *= 1 - 0.12 * (1 - car.driftStat) * dt;
    // Drifting earns style points while it lasts (only counts on tarmac).
    if (!car.offTrack) car.score += SCORE.driftPoint * 12 * dt;
  } else if (car.skidTimer > 0) {
    car.skidTimer = Math.max(0, car.skidTimer - dt * 2);
  }

  // --- Move ---
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  // --- Off-track check: distance from centreline vs half width ---
  const near = nearestSample(track, car.x, car.y, car._hint || 0);
  car._hint = near.index;
  car.offTrack = near.dist > track.width / 2;
  if (car.offTrack) {
    car._lapClean = false; // this lap can no longer earn the clean bonus
    // Gravel / grass drag: speed bleeds hard, steering gets mushy.
    car.speed *= Math.max(0, 1 - 1.6 * dt);
    if (Math.abs(car.speed) > 160) car.speed = Math.sign(car.speed) * 160;
  }

  // --- Progress + lap detection ---
  car.lastProgress = car.progress;
  car.progress = near.progress;
  const wrapped = car.progress - car.lastProgress;
  // Crossing the line forward: progress jumps from ~length down to ~0.
  if (wrapped < -track.length * 0.5 && car.speed > 0) {
    const now = car._raceTime ?? 0;
    if (!car._crossedStart) {
      // First crossing is the race START, not a completed lap: the grid
      // sits behind the line, so lap 1 timing starts here. No lap, no score.
      car._crossedStart = true;
      car.lapStart = now;
    } else {
      const lapTime = now - car.lapStart;
      if (lapTime > 5) {
        car.lapTimes.push(lapTime);
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      }
      car.lap += 1;
      car.lapStart = now;
      car.score += SCORE.perLap;
      // Clean lap: no off-track excursions during that lap.
      if (car._lapClean) car.score += SCORE.cleanLapBonus;
      car._lapClean = true;
    }
  }

  return car;
}
