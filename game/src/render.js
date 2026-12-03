// render.js — draws the world (everything except the HUD).
// Works with any standard CanvasRenderingContext2D: browser canvas and
// node-canvas alike. No DOM access here, no network, no fonts loaded.

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

// Deterministic pseudo-random from an integer seed (decorations must be
// identical on every frame and every run).
function hash01(n) {
  let h = (n * 2654435761) >>> 0;
  h ^= h >>> 15; h = (h * 2246822519) >>> 0; h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

function dayOf(state) {
  const d = state && state.track && state.track.def ? state.track.def.day : 'day';
  return d === 'dusk' || d === 'night' ? d : 'day';
}

function trackSamples(state) {
  const t = state && state.track;
  if (!t || !Array.isArray(t.samples) || t.samples.length < 4) return null;
  return t.samples;
}

function playerCar(state) {
  if (!state || !Array.isArray(state.cars) || !state.cars.length) return null;
  return state.cars[state.playerIndex || 0] || state.cars[0];
}

// ---- background ---------------------------------------------------------

function drawBackground(ctx, state, W, H, day) {
  if (day === 'night') {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#070d24'); g.addColorStop(0.6, '#0d1533'); g.addColorStop(1, '#131c3d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Stars: fixed pseudo-random field across the screen.
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 90; i++) {
      const sx = hash01(i * 7 + 1) * W;
      const sy = hash01(i * 7 + 2) * H * 0.7;
      const r = 0.5 + hash01(i * 7 + 3) * 1.4;
      ctx.globalAlpha = 0.35 + hash01(i * 7 + 4) * 0.65;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Moon glow.
    const mg = ctx.createRadialGradient(W * 0.85, H * 0.14, 4, W * 0.85, H * 0.14, 90);
    mg.addColorStop(0, 'rgba(235,240,255,0.9)'); mg.addColorStop(0.25, 'rgba(200,210,255,0.25)');
    mg.addColorStop(1, 'rgba(200,210,255,0)');
    ctx.fillStyle = mg; ctx.fillRect(W * 0.85 - 90, H * 0.14 - 90, 180, 180);
    ctx.fillStyle = '#e8edff';
    ctx.beginPath(); ctx.arc(W * 0.85, H * 0.14, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(180,190,220,0.8)';
    ctx.beginPath(); ctx.arc(W * 0.85 - 7, H * 0.14 - 4, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(W * 0.85 + 8, H * 0.14 + 7, 3, 0, Math.PI * 2); ctx.fill();
  } else if (day === 'dusk') {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2b1e4e'); g.addColorStop(0.45, '#7a3b63'); g.addColorStop(0.75, '#c65f3c');
    g.addColorStop(1, '#3d2b1e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Low sun.
    const sg = ctx.createRadialGradient(W * 0.2, H * 0.3, 4, W * 0.2, H * 0.3, 130);
    sg.addColorStop(0, 'rgba(255,214,130,0.95)'); sg.addColorStop(0.3, 'rgba(255,150,70,0.45)');
    sg.addColorStop(1, 'rgba(255,150,70,0)');
    ctx.fillStyle = sg; ctx.fillRect(W * 0.2 - 130, H * 0.3 - 130, 260, 260);
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(W * 0.2, H * 0.3, 30, 0, Math.PI * 2); ctx.fill();
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#7ec8f2'); g.addColorStop(0.5, '#a8dcf5'); g.addColorStop(1, '#cfeefb');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Soft clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 6; i++) {
      const cx = hash01(i * 11 + 5) * W;
      const cy = hash01(i * 11 + 6) * H * 0.35 + 20;
      const s = 26 + hash01(i * 11 + 7) * 40;
      ctx.beginPath();
      ctx.ellipse(cx, cy, s, s * 0.38, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + s * 0.6, cy + 6, s * 0.7, s * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sun.
    const sg = ctx.createRadialGradient(W * 0.82, H * 0.13, 4, W * 0.82, H * 0.13, 90);
    sg.addColorStop(0, 'rgba(255,246,190,0.95)'); sg.addColorStop(1, 'rgba(255,246,190,0)');
    ctx.fillStyle = sg; ctx.fillRect(W * 0.82 - 90, H * 0.13 - 90, 180, 180);
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(W * 0.82, H * 0.13, 26, 0, Math.PI * 2); ctx.fill();
  }
  // Grass / ground tint over the lower part is painted in world space
  // (drawGround) so the track surroundings read as terrain, not sky.
}

// World-space ground: a big disc of grass around the track centre so the
// camera never shows bare sky colour at the edges.
function drawGround(ctx, state, day) {
  const samples = trackSamples(state);
  if (!samples) {
    ctx.fillStyle = day === 'night' ? '#0a1226' : day === 'dusk' ? '#4a2f33' : '#4f9e4d';
    ctx.fillRect(-4000, -4000, 8000, 8000);
    return;
  }
  let cx = 0, cy = 0;
  for (const s of samples) { cx += s.x; cy += s.y; }
  cx /= samples.length; cy /= samples.length;
  const R = 5200;
  ctx.fillStyle = day === 'night' ? '#0c1a2e' : day === 'dusk' ? '#5a3a2c' : '#57a854';
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  // Mown-grass patches: alternating lighter strips along the track.
  ctx.fillStyle = day === 'night' ? 'rgba(255,255,255,0.02)' : day === 'dusk' ? 'rgba(255,200,120,0.05)' : 'rgba(255,255,255,0.06)';
  for (let i = 0; i < samples.length; i += 6) {
    const s = samples[i];
    ctx.beginPath(); ctx.arc(s.x, s.y, 260, 0, Math.PI * 2); ctx.fill();
  }
}

// ---- track --------------------------------------------------------------

function tracePath(ctx, samples, closed) {
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
  if (closed !== false) ctx.closePath();
}

function drawTrack(ctx, state, day) {
  const samples = trackSamples(state);
  if (!samples) return;
  const track = state.track;
  const width = track.width || 120;
  const half = width / 2;

  // Outer verge (gravel / runoff).
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  tracePath(ctx, samples);
  ctx.strokeStyle = day === 'night' ? '#1c2438' : day === 'dusk' ? '#6b4a3a' : '#8a6f4d';
  ctx.lineWidth = width + 26;
  ctx.stroke();

  // Asphalt ribbon.
  tracePath(ctx, samples);
  ctx.strokeStyle = day === 'night' ? '#232833' : '#33363d';
  ctx.lineWidth = width;
  ctx.stroke();
  // Asphalt shading: inner slightly lighter band.
  tracePath(ctx, samples);
  ctx.strokeStyle = day === 'night' ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.05)';
  ctx.lineWidth = width - 18;
  ctx.stroke();

  // Edge lines, drawn as polylines offset from the centreline.
  drawOffsetLine(ctx, samples, half - 6, '#f2f2f2', 4);
  drawOffsetLine(ctx, samples, -(half - 6), '#f2f2f2', 4);

  // Centre dashes.
  ctx.strokeStyle = day === 'night' ? 'rgba(255,220,90,0.85)' : '#ffd34d';
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 34]);
  tracePath(ctx, samples);
  ctx.stroke();
  ctx.setLineDash([]);

  // Kerbs on corners: wherever the track turns sharply, paint alternating
  // kerb blocks on the outside of the bend. Samples carry signed curvature,
  // so use it directly instead of re-deriving the bend from neighbours.
  drawKerbs(ctx, samples, half);

  // Checkered start / finish line across the ribbon at sample 0.
  drawStartLine(ctx, samples, width);
}

function drawOffsetLine(ctx, samples, offset, color, lw) {
  ctx.beginPath();
  for (let i = 0; i <= samples.length; i++) {
    const s = samples[i % samples.length];
    const nx = s.nx || 0, ny = s.ny || 0;
    const px = s.x + nx * offset, py = s.y + ny * offset;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
}

function cornerAt(samples, i) {
  const n = samples.length;
  const a = samples[(i - 6 + n) % n], b = samples[i], c = samples[(i + 6) % n];
  const v1x = b.x - a.x, v1y = b.y - a.y;
  const v2x = c.x - b.x, v2y = c.y - b.y;
  const l1 = Math.hypot(v1x, v1y) || 1, l2 = Math.hypot(v2x, v2y) || 1;
  const cross = (v1x / l1) * (v2y / l2) - (v1y / l1) * (v2x / l2);
  return cross; // >0 left turn, <0 right turn (screen coords, y down)
}

function drawKerbs(ctx, samples, half) {
  const n = samples.length;
  for (let i = 0; i < n; i += 2) {
    const s = samples[i];
    // curv is signed radians per world unit; a hairpin is ~0.004.
    const turn = s.curv != null ? s.curv : cornerAt(samples, i);
    if (Math.abs(turn) < 0.0012) continue;
    const side = turn > 0 ? -1 : 1; // outside of the bend
    const nx = s.nx || 0, ny = s.ny || 0;
    const cx = s.x + nx * side * (half + 8);
    const cy = s.y + ny * side * (half + 8);
    const block = Math.floor(i / 2) % 2 === 0;
    ctx.fillStyle = block ? '#d8232a' : '#f5f5f5';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(s.ty || 0, s.tx || 1));
    ctx.fillRect(-7, -11, 14, 22);
    ctx.restore();
  }
}

function drawStartLine(ctx, samples, width) {
  const s = samples[0];
  const tx = s.tx || 1, ty = s.ty || 0;
  const nx = s.nx || 0, ny = s.ny || 0;
  const cols = 8, rows = 2;
  const cellW = width / cols;
  const cellH = 12;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(ty, tx));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
      ctx.fillRect(-width / 2 + c * cellW, -cellH + r * cellH, cellW, cellH);
    }
  }
  ctx.restore();
  // "START" painted just past the line is handled by the HUD-free world
  // label below (small, on the asphalt, readable in screenshots).
  ctx.save();
  ctx.translate(s.x + tx * 46, s.y + ty * 46);
  ctx.rotate(Math.atan2(ty, tx));
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('START', 0, 0);
  ctx.restore();
}

// ---- decorations ----------------------------------------------------------

function drawDecorations(ctx, state, day) {
  const samples = trackSamples(state);
  if (!samples) return;
  const n = samples.length;
  for (let i = 0; i < n; i += 5) {
    const r = hash01(i * 3 + 11);
    const s = samples[i];
    const side = r < 0.5 ? -1 : 1;
    const dist = 190 + hash01(i * 3 + 12) * 320;
    const nx = s.nx || 0, ny = s.ny || 0;
    const x = s.x + nx * side * dist + (hash01(i * 3 + 13) - 0.5) * 90;
    const y = s.y + ny * side * dist + (hash01(i * 3 + 14) - 0.5) * 90;
    const kind = hash01(i * 3 + 15);
    if (kind < 0.55) drawTree(ctx, x, y, 16 + hash01(i * 3 + 16) * 14, day);
    else if (kind < 0.72) drawTyreStack(ctx, x, y, day);
    else if (kind < 0.82) drawGrandstand(ctx, x, y, s, day);
    else if (kind < 0.9) drawBush(ctx, x, y, day);
    // else: leave open grass.
  }
  // Floodlights at night / dusk near the start straight.
  if (day !== 'day') {
    for (let k = 0; k < 4; k++) {
      const s = samples[(k * 17) % n];
      const nx = s.nx || 0, ny = s.ny || 0;
      const side = k % 2 === 0 ? -1 : 1;
      const x = s.x + nx * side * 200, y = s.y + ny * side * 200;
      ctx.strokeStyle = '#3a4152'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(x, y + 34); ctx.lineTo(x, y - 34); ctx.stroke();
      const glow = ctx.createRadialGradient(x, y - 40, 2, x, y - 40, 70);
      glow.addColorStop(0, 'rgba(255,240,180,0.55)'); glow.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y - 40, 70, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(x, y - 40, 7, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawTree(ctx, x, y, r, day) {
  ctx.fillStyle = day === 'night' ? '#0e2a18' : day === 'dusk' ? '#274d2a' : '#2e7d32';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = day === 'night' ? '#12351f' : day === 'dusk' ? '#2f5c33' : '#388e3c';
  ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.25, r * 0.7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = day === 'night' ? '#1a3a24' : '#43a047';
  ctx.beginPath(); ctx.arc(x + r * 0.25, y - r * 0.3, r * 0.45, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5d4037';
  ctx.beginPath(); ctx.arc(x, y, r * 0.18, 0, Math.PI * 2); ctx.fill();
}

function drawBush(ctx, x, y, day) {
  ctx.fillStyle = day === 'night' ? '#122e1c' : '#2f7d3a';
  ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 10, y + 4, 9, 0, Math.PI * 2); ctx.fill();
}

function drawTyreStack(ctx, x, y, day) {
  for (let k = 0; k < 3; k++) {
    ctx.fillStyle = k % 2 === 0 ? '#1b1b1e' : '#26262b';
    ctx.beginPath(); ctx.arc(x, y - k * 7, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = day === 'night' ? '#2c2f36' : '#3d3d44';
    ctx.beginPath(); ctx.arc(x, y - k * 7, 6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawGrandstand(ctx, x, y, sample, day) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(sample.ty || 0, sample.tx || 1));
  ctx.fillStyle = day === 'night' ? '#2a2f3d' : '#546e7a';
  ctx.fillRect(-46, -26, 92, 52);
  ctx.fillStyle = day === 'night' ? '#39404f' : '#78909c';
  for (let r = 0; r < 3; r++) ctx.fillRect(-42, -22 + r * 16, 84, 10);
  // Tiny crowd dots.
  for (let i = 0; i < 24; i++) {
    const cols = ['#ff5252', '#ffd740', '#40c4ff', '#69f0ae', '#ff8a65', '#e1bee7'];
    ctx.fillStyle = cols[i % cols.length];
    ctx.fillRect(-40 + (i % 12) * 7, -20 + Math.floor(i / 12) * 16, 4, 4);
  }
  ctx.fillStyle = day === 'night' ? '#1e2431' : '#37474f';
  ctx.fillRect(-50, -32, 100, 8);
  ctx.restore();
}

// ---- cars, skids, particles ------------------------------------------------

function drawSkids(ctx, state) {
  const skids = (state && state.skids) || [];
  ctx.lineCap = 'round';
  for (const s of skids) {
    const a = clamp((s.life || 0) / 1, 0, 1);
    if (a <= 0) continue;
    ctx.strokeStyle = 'rgba(15,15,18,' + (0.55 * a).toFixed(3) + ')';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x - Math.cos(s.angle) * 14, s.y - Math.sin(s.angle) * 14);
    ctx.lineTo(s.x + Math.cos(s.angle) * 14, s.y + Math.sin(s.angle) * 14);
    ctx.stroke();
  }
}

function drawParticles(ctx, state) {
  const ps = (state && state.particles) || [];
  for (const p of ps) {
    const a = clamp((p.life || 0), 0, 1);
    ctx.globalAlpha = a * 0.7;
    ctx.fillStyle = p.color || '#ffcf5c';
    ctx.beginPath(); ctx.arc(p.x, p.y, 3 + (1 - a) * 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCar(ctx, car, isPlayer, day) {
  if (!car) return;
  const L = 46, Wd = 24;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle || 0);
  // Player highlight ring under the car.
  if (isPlayer) {
    ctx.strokeStyle = 'rgba(255,215,0,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 0, L / 2 + 8, Wd / 2 + 9, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(3, 4, L / 2 + 2, Wd / 2 + 2, 0, 0, Math.PI * 2); ctx.fill();
  // Body: rounded silhouette, distinct per car colour.
  ctx.fillStyle = car.color || '#e53935';
  roundRect(ctx, -L / 2, -Wd / 2, L, Wd, 8);
  ctx.fill();
  // Nose + spoiler.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.moveTo(L / 2, -Wd / 2 + 4); ctx.lineTo(L / 2 + 7, -Wd / 2 + 8);
  ctx.lineTo(L / 2 + 7, Wd / 2 - 8); ctx.lineTo(L / 2, Wd / 2 - 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(-L / 2 - 4, -Wd / 2 - 2, 6, Wd + 4);
  // Windshield + rear window.
  ctx.fillStyle = 'rgba(20,30,45,0.85)';
  roundRect(ctx, 2, -Wd / 2 + 4, 13, Wd - 8, 3); ctx.fill();
  ctx.fillStyle = 'rgba(20,30,45,0.7)';
  roundRect(ctx, -16, -Wd / 2 + 4, 9, Wd - 8, 3); ctx.fill();
  // Racing stripe.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(-L / 2 + 2, -3, L - 4, 6);
  // Wheels.
  ctx.fillStyle = '#111111';
  ctx.fillRect(-15, -Wd / 2 - 3, 10, 5); ctx.fillRect(-15, Wd / 2 - 2, 10, 5);
  ctx.fillRect(9, -Wd / 2 - 3, 10, 5); ctx.fillRect(9, Wd / 2 - 2, 10, 5);
  // Number on the roof.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const num = car.gridSlot != null ? String(car.gridSlot + 1) : '1';
  ctx.fillText(num, -4, 0);
  ctx.restore();

  // Player arrow above the car (drawn unrotated, in world space).
  if (isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y - 42);
    ctx.fillStyle = '#ffd700';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 12); ctx.lineTo(-9, -4); ctx.lineTo(-3, -4); ctx.lineTo(-3, -10);
    ctx.lineTo(3, -10); ctx.lineTo(3, -4); ctx.lineTo(9, -4); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // Headlight cones at night / dusk.
  if (day !== 'day') {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle || 0);
    const cone = ctx.createLinearGradient(L / 2, 0, L / 2 + 130, 0);
    cone.addColorStop(0, 'rgba(255,240,170,0.30)');
    cone.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(L / 2, -8); ctx.lineTo(L / 2 + 130, -34);
    ctx.lineTo(L / 2 + 130, 34); ctx.lineTo(L / 2, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- speed lines + shake ---------------------------------------------------

function drawSpeedLines(ctx, state, W, H, speed01) {
  if (speed01 < 0.55) return;
  const n = Math.floor((speed01 - 0.5) * 22);
  ctx.strokeStyle = 'rgba(255,255,255,' + (0.10 + speed01 * 0.25).toFixed(3) + ')';
  ctx.lineWidth = 2;
  for (let i = 0; i < n; i++) {
    const edge = i % 4;
    const t = hash01(i * 13 + Math.floor((state.raceTime || 0) * 24));
    const len = 40 + speed01 * 90;
    ctx.beginPath();
    if (edge === 0) { ctx.moveTo(t * W, 0); ctx.lineTo(t * W, len); }
    else if (edge === 1) { ctx.moveTo(t * W, H); ctx.lineTo(t * W, H - len); }
    else if (edge === 2) { ctx.moveTo(0, t * H); ctx.lineTo(len, t * H); }
    else { ctx.moveTo(W, t * H); ctx.lineTo(W - len, t * H); }
    ctx.stroke();
  }
}

// ---- main scene ------------------------------------------------------------

export function drawScene(ctx, state, W, H) {
  if (!ctx || !state) return;
  const day = dayOf(state);
  const player = playerCar(state);
  // Physics top speed is ~520 world units/s; normalise against that.
  const speed01 = player ? clamp(Math.abs(player.speed || 0) / 520, 0, 1) : 0;

  // Camera: centre on the player, zoom ~0.85, north-up (no rotation).
  // A gentle shake grows with speed so velocity is visible in stills.
  const zoom = (state.camera && state.camera.zoom) || 0.85;
  const camX = (state.camera && state.camera.x != null) ? state.camera.x : (player ? player.x : 0);
  const camY = (state.camera && state.camera.y != null) ? state.camera.y : (player ? player.y : 0);
  const shakeAmp = speed01 * speed01 * 5;
  const tNow = (state.raceTime || 0) * 31;
  const shX = Math.sin(tNow * 1.7) * shakeAmp;
  const shY = Math.cos(tNow * 2.3) * shakeAmp;

  drawBackground(ctx, state, W, H, day);

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX + shX, -camY + shY);

  drawGround(ctx, state, day);
  drawDecorations(ctx, state, day);
  drawTrack(ctx, state, day);
  drawSkids(ctx, state);
  // Cars furthest first is unnecessary top-down; draw AI first, player last.
  const cars = state.cars || [];
  for (let i = 0; i < cars.length; i++) {
    if (i === (state.playerIndex || 0)) continue;
    drawCar(ctx, cars[i], false, day);
  }
  if (player) drawCar(ctx, player, true, day);
  drawParticles(ctx, state);

  ctx.restore();

  // Night vignette + speed lines live in screen space.
  if (day === 'night') {
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,10,0)'); v.addColorStop(1, 'rgba(0,0,10,0.45)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }
  drawSpeedLines(ctx, state, W, H, speed01);

  // Off-track warning flash at the screen edge when the player is off road.
  if (player && player.offTrack && state.phase === 'race') {
    ctx.strokeStyle = 'rgba(255,60,40,0.8)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, W - 8, H - 8);
  }
}

// ---- minimap -----------------------------------------------------------------

export function drawMinimap(ctx, state, x, y, w, h) {
  const samples = trackSamples(state);
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,20,0.72)';
  roundRect(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 8); ctx.stroke();
  if (!samples) { ctx.restore(); return; }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of samples) {
    if (s.x < minX) minX = s.x; if (s.y < minY) minY = s.y;
    if (s.x > maxX) maxX = s.x; if (s.y > maxY) maxY = s.y;
  }
  const pad = 10;
  const sx = (w - pad * 2) / Math.max(1, maxX - minX);
  const sy = (h - pad * 2) / Math.max(1, maxY - minY);
  const sc = Math.min(sx, sy);
  const ox = x + (w - (maxX - minX) * sc) / 2 - minX * sc;
  const oy = y + (h - (maxY - minY) * sc) / 2 - minY * sc;
  const px = (vx) => ox + vx * sc;
  const py = (vy) => oy + vy * sc;

  ctx.beginPath();
  ctx.moveTo(px(samples[0].x), py(samples[0].y));
  for (let i = 1; i < samples.length; i++) ctx.lineTo(px(samples[i].x), py(samples[i].y));
  ctx.closePath();
  ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.stroke();

  // Start marker.
  ctx.fillStyle = '#ffd700';
  ctx.beginPath(); ctx.arc(px(samples[0].x), py(samples[0].y), 3.5, 0, Math.PI * 2); ctx.fill();

  const cars = state.cars || [];
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    const isP = i === (state.playerIndex || 0);
    ctx.fillStyle = isP ? '#ffd700' : (c.color || '#ffffff');
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(px(c.x), py(c.y), isP ? 5 : 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

export { clamp };
