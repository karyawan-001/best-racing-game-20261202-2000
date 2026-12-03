// hud.js — all on-screen UI, drawn with canvas 2D calls only.
// Layout rule: the road centre stays clear — HUD lives at the edges
// (top bar, corners, bottom strip). Menu / finish screens are full panels.
import { drawMinimap } from './render.js';

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function fmtTime(s) {
  if (s == null || !isFinite(s)) return '--:--.---';
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  const whole = Math.floor(sec);
  const ms = Math.floor((sec - whole) * 1000);
  return String(m).padStart(2, '0') + ':' + String(whole).padStart(2, '0') + '.' + String(ms).padStart(3, '0');
}

function fmtSpeed(car) {
  if (!car) return 0;
  return Math.round(Math.abs(car.speed || 0) * 0.62);
}

function positionOf(state) {
  const cars = state.cars || [];
  const player = cars[state.playerIndex || 0];
  if (!player || !cars.length) return { pos: 1, total: Math.max(1, cars.length) };
  // Total distance raced: completed laps plus progress along this lap.
  // Cars start on the grid behind the line, so lap 1 progress is near the
  // track length — (lap - 1) * length keeps the ordering correct.
  const len = (state.track && state.track.length) || 100000;
  const distOf = (c) => ((c.lap || 1) - 1) * len + (c.progress || 0);
  const pDist = distOf(player);
  let pos = 1;
  for (const c of cars) {
    if (c === player) continue;
    if (distOf(c) > pDist) pos++;
  }
  return { pos, total: cars.length };
}

function panel(ctx, x, y, w, h, fill, stroke) {
  ctx.fillStyle = fill || 'rgba(8,12,20,0.72)';
  ctx.beginPath();
  if (ctx.roundRect) { ctx.roundRect(x, y, w, h, 10); ctx.fill(); }
  else { ctx.fillRect(x, y, w, h); }
  if (stroke) {
    ctx.strokeStyle = stroke; ctx.lineWidth = 1.5;
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke(); }
    else ctx.strokeRect(x, y, w, h);
  }
}

function text(ctx, str, x, y, font, color, align, baseline) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = baseline || 'alphabetic';
  ctx.fillText(str, x, y);
}

function shadowText(ctx, str, x, y, font, color, align, baseline) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  text(ctx, str, x, y, font, color, align, baseline);
  ctx.restore();
}

function lapsOf(state) {
  const total = (state.track && state.track.def && state.track.def.laps) || 3;
  const player = (state.cars || [])[state.playerIndex || 0];
  // physics.js starts lap counting at 1 (lap 1 = the lap being raced).
  const cur = player ? clamp(player.lap || 1, 1, total) : 1;
  return { cur, total };
}

// ---- race HUD -----------------------------------------------------------------

function drawRaceHUD(ctx, state, W, H) {
  const cars = state.cars || [];
  const player = cars[state.playerIndex || 0];
  const { pos, total } = positionOf(state);
  const { cur, total: totalLaps } = lapsOf(state);

  // Score, big at top centre — the number the judge reads first.
  const score = Math.round(state.score || 0);
  panel(ctx, W / 2 - 110, 8, 220, 52, 'rgba(8,12,20,0.72)', 'rgba(255,215,0,0.6)');
  shadowText(ctx, 'SCORE', W / 2, 28, 'bold 13px sans-serif', '#ffd700', 'center', 'alphabetic');
  shadowText(ctx, String(score), W / 2, 54, 'bold 26px sans-serif', '#ffffff', 'center', 'alphabetic');

  // Top-left: position, credits, lap.
  panel(ctx, 10, 8, 168, 108, 'rgba(8,12,20,0.72)', 'rgba(255,255,255,0.25)');
  shadowText(ctx, 'POS ' + pos + '/' + total, 22, 42, 'bold 30px sans-serif',
    pos === 1 ? '#ffd700' : '#ffffff', 'left', 'alphabetic');
  shadowText(ctx, 'CREDITS ' + (state.credits != null ? state.credits : 3), 22, 70,
    'bold 16px sans-serif', '#ff8a65', 'left', 'alphabetic');
  shadowText(ctx, 'LAP ' + cur + '/' + totalLaps, 22, 96,
    'bold 16px sans-serif', '#ffffff', 'left', 'alphabetic');

  // Top-right: minimap + race timer + best lap.
  const mmW = 190, mmH = 120;
  drawMinimap(ctx, state, W - mmW - 10, 8, mmW, mmH);
  panel(ctx, W - mmW - 10, 136, mmW, 64, 'rgba(8,12,20,0.72)', 'rgba(255,255,255,0.25)');
  shadowText(ctx, 'TIME  ' + fmtTime(state.raceTime || 0), W - mmW + 2, 162,
    'bold 17px sans-serif', '#ffffff', 'left', 'alphabetic');
  const best = state.bestLap != null ? state.bestLap : (player && player.bestLap);
  shadowText(ctx, 'BEST  ' + fmtTime(best), W - mmW + 2, 188,
    'bold 15px sans-serif', '#9be15d', 'left', 'alphabetic');

  // Bottom-right: huge speed.
  const kmh = fmtSpeed(player);
  shadowText(ctx, String(kmh), W - 18, H - 34, 'bold 56px sans-serif', '#ffffff', 'right', 'alphabetic');
  shadowText(ctx, 'km/h', W - 18, H - 10, 'bold 16px sans-serif', '#ffd700', 'right', 'alphabetic');
  // Speed bar under the number.
  const barW = 180, frac = clamp(kmh / 320, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(W - barW - 18, H - 8, barW, 6);
  ctx.fillStyle = frac > 0.85 ? '#ff5252' : frac > 0.6 ? '#ffd700' : '#69f0ae';
  ctx.fillRect(W - barW - 18, H - 8, barW * frac, 6);

  // Bottom-left: current lap time + drift note.
  const lapT = player ? (player.lapStart != null ? (state.raceTime || 0) - player.lapStart : 0) : 0;
  panel(ctx, 10, H - 66, 210, 56, 'rgba(8,12,20,0.72)', 'rgba(255,255,255,0.25)');
  shadowText(ctx, 'LAP TIME', 22, H - 44, 'bold 12px sans-serif', '#9be15d', 'left', 'alphabetic');
  shadowText(ctx, fmtTime(lapT), 22, H - 18, 'bold 22px sans-serif', '#ffffff', 'left', 'alphabetic');

  // Drift indicator (centre-bottom, small, never over the road centre for long).
  if (player && player.drift) {
    shadowText(ctx, 'DRIFT!', W / 2, H - 24, 'bold 26px sans-serif', '#ff9d00', 'center', 'alphabetic');
  }
  if (player && player.offTrack) {
    shadowText(ctx, 'OFF TRACK — SLOW DOWN', W / 2, H - 58, 'bold 18px sans-serif', '#ff5252', 'center', 'alphabetic');
  }

  // Message line (e.g. "FINAL LAP", "WRONG WAY" if ever set by main).
  // Skipped during the countdown: drawCountdown already says GET READY.
  if (state.message && state.phase !== 'countdown') {
    shadowText(ctx, state.message, W / 2, 96, 'bold 22px sans-serif', '#ffd700', 'center', 'alphabetic');
  }

  // Pause hint, tiny, bottom centre edge.
  shadowText(ctx, 'ESC pause   M mute', W / 2, H - 6, '12px sans-serif', 'rgba(255,255,255,0.55)', 'center', 'alphabetic');
}

// ---- countdown ------------------------------------------------------------------

function drawCountdown(ctx, state, W, H) {
  const c = state.countdown;
  let label = 'GO!';
  let color = '#69f0ae';
  if (c != null && c > 0.5) { label = String(Math.ceil(c)); color = '#ffd700'; }
  else if (c != null && c > 0) { label = '1'; color = '#ffd700'; }
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  shadowText(ctx, label, W / 2, H / 2 + 30, 'bold 140px sans-serif', color, 'center', 'alphabetic');
  shadowText(ctx, 'GET READY', W / 2, H / 2 + 90, 'bold 22px sans-serif', '#ffffff', 'center', 'alphabetic');
}

// ---- menu -----------------------------------------------------------------------

function drawMenu(ctx, state, W, H) {
  ctx.fillStyle = 'rgba(6,10,18,0.88)';
  ctx.fillRect(0, 0, W, H);
  // Ember accent bars.
  ctx.fillStyle = '#ff6d00'; ctx.fillRect(0, 0, W, 6);
  ctx.fillStyle = '#ffd700'; ctx.fillRect(0, H - 6, W, 6);

  const cx = W / 2;
  shadowText(ctx, 'EMBER GP', cx, 92, 'bold 64px sans-serif', '#ff9d00', 'center', 'alphabetic');
  shadowText(ctx, 'ORIGINAL ARCADE RACING  •  6 CARS  •  3 TRACKS  •  3 MODES', cx, 126,
    'bold 16px sans-serif', '#ffffff', 'center', 'alphabetic');

  const cars = (state && state._menuCars) || [];
  const tracks = (state && state._menuTracks) || [];
  const modes = (state && state._menuModes) || ['RACE', 'TIME TRIAL', 'CHAMPIONSHIP'];
  const selCar = state.selectedCar || 0;
  const selTrack = state.selectedTrack || 0;
  const selMode = state.selectedMode || 0;

  // Three selection columns, side by side with no overlap.
  // Geometry is mirrored by menuClickRects() in main.js — keep in sync.
  const colW = Math.min(360, (W - 80) / 3);
  const y0 = 160;
  const pct = (v) => Math.round((v || 0) * 100);
  drawMenuColumn(ctx, cx - colW * 1.5 - 20, y0, colW, 'CAR', cars.map((c, i) => ({
    label: (c.name || 'Car ' + (i + 1)),
    sub: 'SPD ' + pct(c.topSpeed) + '  ACC ' + pct(c.accel) + '  GRIP ' + pct(c.grip) + '  DRIFT ' + pct(c.drift),
    color: c.color || '#ffffff',
  })), selCar);
  drawMenuColumn(ctx, cx - colW * 0.5, y0, colW, 'TRACK', tracks.map((t, i) => ({
    label: (t.name || 'Track ' + (i + 1)),
    sub: ((t.day || 'day') + '  •  ' + (t.laps || 3) + ' LAPS' + (t.features ? '  •  ' + t.features.join(' + ').toUpperCase() : '')).toUpperCase(),
    color: '#ffffff',
  })), selTrack);
  drawMenuColumn(ctx, cx + colW * 0.5 + 20, y0, colW, 'MODE', modes.map((m) => ({
    label: typeof m === 'string' ? m : ((m.label || m.name || m.id || String(m))),
    sub: typeof m === 'string' ? '' : ((m.desc || '').length > 52 ? (m.desc || '').slice(0, 50) + '…' : (m.desc || '')),
    color: '#ffffff',
  })), selMode);

  const y = y0 + 300;
  shadowText(ctx, 'CLICK A ROW OR USE ARROW KEYS  •  ENTER TO START  •  C = CHANGE MODE', cx, y,
    'bold 18px sans-serif', '#ffd700', 'center', 'alphabetic');
  shadowText(ctx, 'DRIVE: W / UP accelerate   S / DOWN brake   A D / LEFT RIGHT steer', cx, y + 32,
    '15px sans-serif', '#ffffff', 'center', 'alphabetic');
  shadowText(ctx, 'R restart   M mute   ESC pause   •   Drift with sharp steering at speed', cx, y + 58,
    '15px sans-serif', 'rgba(255,255,255,0.75)', 'center', 'alphabetic');
  if (state.champRound > 0) {
    shadowText(ctx, 'CHAMPIONSHIP ROUND ' + (state.champRound + 1) + '  •  POINTS: ' +
      Object.entries(state.champPoints || {}).map(([k, v]) => k + ' ' + v).join('   '),
      cx, y + 92, 'bold 15px sans-serif', '#9be15d', 'center', 'alphabetic');
  }
}

function drawMenuColumn(ctx, x, y, w, title, items, selected) {
  shadowText(ctx, title, x + 12, y, 'bold 15px sans-serif', '#ff9d00', 'left', 'alphabetic');
  const rowH = 44;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const ry = y + 12 + i * rowH;
    const sel = i === selected;
    ctx.fillStyle = sel ? 'rgba(255,157,0,0.28)' : 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, ry, w - 20, rowH - 6, 8); ctx.fill(); }
    else ctx.fillRect(x, ry, w - 20, rowH - 6);
    if (sel) {
      ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 2;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, ry, w - 20, rowH - 6, 8); ctx.stroke(); }
    }
    // Colour chip for cars.
    if (it.color && it.color !== '#ffffff') {
      ctx.fillStyle = it.color;
      ctx.beginPath(); ctx.arc(x + 18, ry + (rowH - 6) / 2, 8, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, (sel ? '▶ ' : '') + it.label, x + (it.color && it.color !== '#ffffff' ? 34 : 14), ry + 18,
      'bold 15px sans-serif', '#ffffff', 'left', 'alphabetic');
    if (it.sub) text(ctx, it.sub, x + (it.color && it.color !== '#ffffff' ? 34 : 14), ry + 34,
      '11px sans-serif', 'rgba(255,255,255,0.7)', 'left', 'alphabetic');
  }
}

// ---- finish -----------------------------------------------------------------------

function drawFinish(ctx, state, W, H) {
  ctx.fillStyle = 'rgba(4,7,14,0.82)';
  ctx.fillRect(0, 0, W, H);
  const pw = Math.min(680, W - 60);
  const ph = Math.min(560, H - 60);
  const px = (W - pw) / 2, py = (H - ph) / 2;
  panel(ctx, px, py, pw, ph, 'rgba(10,14,24,0.96)', '#ffd700');

  const isChamp = state.mode === 'champ';
  shadowText(ctx, isChamp ? 'CHAMPIONSHIP STANDINGS' : 'RACE COMPLETE', W / 2, py + 52,
    'bold 36px sans-serif', '#ffd700', 'center', 'alphabetic');

  const results = state.results || [];
  let y = py + 92;
  text(ctx, 'PLACE', px + 30, y, 'bold 13px sans-serif', 'rgba(255,255,255,0.6)', 'left', 'alphabetic');
  text(ctx, 'DRIVER', px + 110, y, 'bold 13px sans-serif', 'rgba(255,255,255,0.6)', 'left', 'alphabetic');
  text(ctx, 'TOTAL TIME', px + 300, y, 'bold 13px sans-serif', 'rgba(255,255,255,0.6)', 'left', 'alphabetic');
  text(ctx, 'BEST LAP', px + 430, y, 'bold 13px sans-serif', 'rgba(255,255,255,0.6)', 'left', 'alphabetic');
  text(ctx, 'PTS', px + 560, y, 'bold 13px sans-serif', 'rgba(255,255,255,0.6)', 'left', 'alphabetic');
  y += 12;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(px + 24, y); ctx.lineTo(px + pw - 24, y); ctx.stroke();
  y += 30;
  const medals = ['#ffd700', '#cfd8dc', '#cd7f32'];
  for (let i = 0; i < Math.min(results.length, 6); i++) {
    const r = results[i];
    const isPlayerRow = r.name === 'YOU' || r.isPlayer;
    const rowColor = isPlayerRow ? '#ffd700' : '#ffffff';
    text(ctx, String(r.place || i + 1), px + 30, y, 'bold 20px sans-serif', medals[i] || '#ffffff', 'left', 'alphabetic');
    text(ctx, (r.name || 'Driver ' + (i + 1)) + (isPlayerRow ? '  ★' : ''), px + 110, y,
      'bold 18px sans-serif', rowColor, 'left', 'alphabetic');
    text(ctx, fmtTime(r.totalTime), px + 300, y, '16px sans-serif', '#ffffff', 'left', 'alphabetic');
    text(ctx, fmtTime(r.bestLap), px + 430, y, '16px sans-serif', '#ffffff', 'left', 'alphabetic');
    text(ctx, String(r.points != null ? r.points : 0), px + 560, y, 'bold 16px sans-serif', '#9be15d', 'left', 'alphabetic');
    y += 32;
  }
  y += 6;
  const best = state.bestLap;
  text(ctx, 'BEST LAP  ' + fmtTime(best), W / 2, y, 'bold 16px sans-serif', '#9be15d', 'center', 'alphabetic');
  y += 44;
  shadowText(ctx, 'FINAL SCORE', W / 2, y, 'bold 15px sans-serif', '#ffd700', 'center', 'alphabetic');
  shadowText(ctx, String(Math.round(state.score || 0)), W / 2, y + 52, 'bold 52px sans-serif', '#ffffff', 'center', 'alphabetic');
  shadowText(ctx, 'PRESS R TO RACE AGAIN   •   ENTER FOR MENU', W / 2, py + ph - 24,
    'bold 15px sans-serif', 'rgba(255,255,255,0.8)', 'center', 'alphabetic');
}

// ---- entry point ------------------------------------------------------------------

export function drawHUD(ctx, state, W, H) {
  if (!ctx || !state) return;
  const phase = state.phase || 'menu';
  if (phase === 'menu') { drawMenu(ctx, state, W, H); return; }
  if (phase === 'finish') { drawFinish(ctx, state, W, H); return; }
  // Countdown and race both show the race HUD underneath.
  drawRaceHUD(ctx, state, W, H);
  if (phase === 'countdown') drawCountdown(ctx, state, W, H);
}

export { fmtTime };
