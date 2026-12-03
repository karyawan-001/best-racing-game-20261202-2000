// car.js — car state: creation on the starting grid + readable stat bars.
// Pure data/state. No DOM, no canvas, no imports.

import { startPose, nearestSample } from './track.js';

// Create a car state on the starting grid, behind the start/finish line.
// gridSlot 0 = pole (front), higher slots start further back. Slots are
// placed in two columns so 6 cars fit neatly across the track width.
export function makeCar(carDef, track, opts = {}) {
  const gridSlot = opts.gridSlot ?? 0;
  const isPlayer = opts.isPlayer ?? false;
  const pose = startPose(track);
  const halfWidth = track.width / 2;

  // Grid: 2 columns, 3 rows. Row behind the line, columns left/right of
  // centre. Pole sits closest to the line on the inside (left) column.
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2; // 0 = left, 1 = right
  const backOffset = 70 + row * 90;
  const lateral = col === 0 ? -halfWidth * 0.45 : halfWidth * 0.45;

  const x = pose.x - Math.cos(pose.angle) * backOffset + -Math.sin(pose.angle) * lateral;
  const y = pose.y - Math.sin(pose.angle) * backOffset + Math.cos(pose.angle) * lateral;

  // Progress at the grid slot, not 0: the grid sits BEHIND the line, so the
  // nearest centreline point is just before the end of the lap (progress
  // near track.length). Starting progress at 0 would make the first line
  // crossing look like a lap wrap and falsely increment the lap counter.
  const spawn = nearestSample(track, x, y, 0);

  return {
    id: carDef.id,
    name: carDef.name,
    color: carDef.color,
    x,
    y,
    angle: pose.angle,
    speed: 0,
    lap: 1,
    progress: spawn.progress,
    lastProgress: spawn.progress,
    finished: false,
    finishTime: null,
    isPlayer,
    drift: false,
    offTrack: false,
    skidTimer: 0,
    lapStart: 0,
    bestLap: null,
    lapTimes: [],
    score: 0,
    gridSlot,
    // Physics tuning derived from the car definition; physics.js reads these.
    accel: carDef.accel,
    topSpeed: carDef.topSpeed,
    grip: carDef.grip,
    driftStat: carDef.drift,
    // Runtime helpers (not part of the spec, used by physics/ai).
    _hint: spawn.index,
    _lateral: 0,
    _lapClean: true,
    _crossedStart: false,
  };
}

// Reset a car back to its grid slot (used for restarts / respawns).
export function resetCar(car, track) {
  const fresh = makeCar(
    { id: car.id, name: car.name, color: car.color, accel: car.accel, topSpeed: car.topSpeed, grip: car.grip, drift: car.driftStat },
    track,
    { gridSlot: car.gridSlot, isPlayer: car.isPlayer },
  );
  Object.assign(car, fresh);
  return car;
}

// Convert 0..1 handling numbers into 0..100 stat bars for the car-select UI.
export function carStats(carDef) {
  const pct = (v) => Math.round(Math.max(0, Math.min(1, v)) * 100);
  return {
    accel: pct(carDef.accel),
    topSpeed: pct(carDef.topSpeed),
    grip: pct(carDef.grip),
    drift: pct(carDef.drift),
  };
}
