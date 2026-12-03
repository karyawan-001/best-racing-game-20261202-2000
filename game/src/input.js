// input.js — keyboard + mouse input for Ember GP.
// Works in the browser; in node (no canvas / no window) it returns a
// harmless stub so buildScene / smoke tests never crash.

const DRIVE_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D'];

export function makeInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, clicked: false, _cx: 0, _cy: 0, consumeClick() {
    const c = mouse.clicked;
    mouse.clicked = false;
    return c;
  } };
  let paused = false;
  let muted = false;

  function isBrowser() {
    try { return typeof window !== 'undefined' && !!canvas && !!canvas.addEventListener; }
    catch (e) { return false; }
  }

  if (isBrowser()) {
    window.addEventListener('keydown', function (e) {
      const k = e.key;
      if (DRIVE_KEYS.indexOf(k) !== -1 || k === ' ' || k === 'Enter') {
        if (e.preventDefault) e.preventDefault();
      }
      if (k === 'Escape') { paused = !paused; return; }
      if (k === 'm' || k === 'M') { muted = !muted; return; }
      keys.add(k.length === 1 ? k.toLowerCase() : k);
      // Keep the original case too for Enter / arrows.
      keys.add(k);
    });
    window.addEventListener('keyup', function (e) {
      const k = e.key;
      keys.delete(k.length === 1 ? k.toLowerCase() : k);
      keys.delete(k);
    });
    window.addEventListener('blur', function () { keys.clear(); });

    canvas.addEventListener('mousemove', function (e) {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    });
    canvas.addEventListener('mousedown', function (e) {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
      mouse._cx = mouse.x; mouse._cy = mouse.y;
      mouse.clicked = true;
    });
    canvas.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches[0]) {
        const r = canvas.getBoundingClientRect();
        mouse.x = e.touches[0].clientX - r.left;
        mouse.y = e.touches[0].clientY - r.top;
        mouse._cx = mouse.x; mouse._cy = mouse.y;
        mouse.clicked = true;
      }
      if (e.preventDefault) e.preventDefault();
    }, { passive: false });
  }

  function down(k) {
    return keys.has(k) || keys.has(k.toLowerCase());
  }

  function pressed(k) {
    // Edge-triggered reads are handled by main.js (it clears one-shot
    // keys after acting). Here `pressed` is a live-state check so the
    // same helper works for held keys and for menu taps.
    return down(k);
  }

  function consumeKey(k) {
    const hit = down(k);
    if (hit) { keys.delete(k); keys.delete(k.toLowerCase()); }
    return hit;
  }

  function readDrive() {
    const throttle = (down('ArrowUp') || down('w')) ? 1 : 0;
    // Space is a handbrake: full brake, and it also helps drift entries.
    const brake = (down('ArrowDown') || down('s') || down(' ')) ? 1 : 0;
    let steer = 0;
    if (down('ArrowLeft') || down('a')) steer -= 1;
    if (down('ArrowRight') || down('d')) steer += 1;
    return { throttle, brake, steer };
  }

  // Clear all held keys (e.g. after a restart so a stuck key can't
  // accelerate the car through the countdown).
  function clear() { keys.clear(); }

  function isPaused() { return paused; }
  function setPaused(v) { paused = !!v; }
  function togglePause() { paused = !paused; return paused; }
  function isMuted() { return muted; }
  function setMuted(v) { muted = !!v; }

  return {
    keys, mouse, pressed, consumeKey, readDrive, clear,
    isPaused, setPaused, togglePause, isMuted, setMuted,
  };
}

// CLICKABLE regions helper: main.js builds menu rects and tests clicks.
// inRect(x, y, rect) -> boolean. rect = {x, y, w, h}.
export function inRect(x, y, rect) {
  if (!rect) return false;
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.h;
}

export function clickIn(mouse, rect) {
  if (!mouse || !mouse.clicked) return false;
  return inRect(mouse.x, mouse.y, rect);
}
