// track.js — turns a track definition into a drivable centreline spline.
// Pure math: Catmull-Rom through the control points, sampled evenly.
// No DOM, no canvas, no imports.

// Distance between samples along the spline, in world units.
const SAMPLE_STEP = 12;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function dist(a, b) {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

// Build a track from a config definition (see config.js TRACKS).
// Returns { def, samples, length, width, totalSamples } where each sample is
// { x, y, tx, ty, nx, ny, curv } — position plus unit tangent, left normal,
// and signed curvature (rad per world unit).
export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  // Dense raw samples first, so we can resample at even arc-length spacing.
  const raw = [];
  const SEG_STEPS = 24;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SEG_STEPS; s++) {
      raw.push(catmullRom(p0, p1, p2, p3, s / SEG_STEPS));
    }
  }
  // Cumulative arc length of the dense polyline.
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    cum.push(cum[i - 1] + dist(raw[i - 1], raw[i % raw.length]));
  }
  const totalLength = cum[raw.length];

  // Walk the dense polyline at even SAMPLE_STEP intervals.
  const samples = [];
  let target = 0;
  let j = 0;
  while (target < totalLength) {
    while (j < raw.length && cum[j + 1] < target) j++;
    const a = raw[j % raw.length];
    const b = raw[(j + 1) % raw.length];
    const segLen = cum[j + 1] - cum[j] || 1;
    const f = (target - cum[j]) / segLen;
    samples.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    target += SAMPLE_STEP;
  }

  // Tangents (central difference), left normals, and per-sample curvature
  // (radians of heading change per world unit — AI and the renderer use it
  // to spot hairpins and chicanes without re-deriving the spline).
  const count = samples.length;
  const tangents = samples.map((p, i) => {
    const prev = samples[(i - 1 + count) % count];
    const next = samples[(i + 1) % count];
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty) || 1;
    return [tx / len, ty / len];
  });
  const out = samples.map((p, i) => {
    const [tx, ty] = tangents[i];
    const [px, py] = tangents[(i - 1 + count) % count];
    const [nx2, ny2] = tangents[(i + 1) % count];
    // Signed heading change across this sample, normalised to [-PI, PI].
    let dPrev = Math.atan2(ty, tx) - Math.atan2(py, px);
    let dNext = Math.atan2(ny2, nx2) - Math.atan2(ty, tx);
    while (dPrev > Math.PI) dPrev -= Math.PI * 2;
    while (dPrev < -Math.PI) dPrev += Math.PI * 2;
    while (dNext > Math.PI) dNext -= Math.PI * 2;
    while (dNext < -Math.PI) dNext += Math.PI * 2;
    const curv = (dPrev + dNext) / 2 / SAMPLE_STEP;
    return { x: p[0], y: p[1], tx, ty, nx: -ty, ny: tx, curv };
  });

  return {
    def,
    samples: out,
    length: count * SAMPLE_STEP,
    width: def.width,
    totalSamples: count,
  };
}

// Find the nearest centreline sample to (x, y). hintIndex is the index found
// last frame: search a small window around it first (cheap), and only scan
// the whole track if the car is far from the hint (teleport / respawn).
// Returns { index, dist, progress } where progress is arc length 0..length.
export function nearestSample(track, x, y, hintIndex = 0) {
  const { samples, totalSamples, length } = track;
  const step = length / totalSamples;
  let best = 0;
  let bestD2 = Infinity;

  const check = (i) => {
    const s = samples[i];
    const dx = s.x - x;
    const dy = s.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  };

  // Local window: +-40 samples around the hint (~480 world units each way).
  const WINDOW = 40;
  for (let k = -WINDOW; k <= WINDOW; k++) {
    check(((hintIndex + k) % totalSamples + totalSamples) % totalSamples);
  }
  // If nothing in the window is close, fall back to a full scan.
  if (bestD2 > (track.width * 2) * (track.width * 2)) {
    for (let i = 0; i < totalSamples; i++) check(i);
  }
  return { index: best, dist: Math.sqrt(bestD2), progress: best * step };
}

// Position + heading at a given distance along the track (wraps around).
export function pointAt(track, progress) {
  const { samples, totalSamples, length } = track;
  const step = length / totalSamples;
  const wrapped = ((progress % length) + length) % length;
  const f = wrapped / step;
  const i0 = Math.floor(f) % totalSamples;
  const i1 = (i0 + 1) % totalSamples;
  const t = f - Math.floor(f);
  const a = samples[i0];
  const b = samples[i1];
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  const angle = Math.atan2(a.ty + (b.ty - a.ty) * t, a.tx + (b.tx - a.tx) * t);
  return { x, y, angle };
}

// Pose on the start/finish line, facing along the track.
export function startPose(track) {
  const p = pointAt(track, 0);
  return { x: p.x, y: p.y, angle: p.angle };
}
