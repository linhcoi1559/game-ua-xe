// Ghost Replay recorder & playback for Time Trial laps.
// Persists best-lap telemetry to %APPDATA%\VongPho-HaNoi\ghosts\ in Electron PC app
// or localStorage in browser.

const GHOST_PREFIX = 'vongpho.ghost.v1.';

export class GhostRecorder {
  constructor() {
    this.frames = [];
    this.nextSample = 0;
  }
  reset() {
    this.frames.length = 0;
    this.nextSample = 0;
  }
  record(elapsed, state) {
    if (elapsed < this.nextSample) return;
    this.nextSample = elapsed + 0.05; // 20 Hz lightweight telemetry
    this.frames.push([
      +elapsed.toFixed(3),
      +state.d.toFixed(2),
      +state.l.toFixed(3),
      +state.yaw.toFixed(4),
      +state.steer.toFixed(3),
    ]);
  }
}

export function sampleGhost(frames, elapsed) {
  if (!frames || frames.length < 2) return null;
  if (elapsed <= frames[0][0]) {
    const [, d, l, yaw, steer] = frames[0];
    return { d, l, yaw, steer, done: false };
  }
  const last = frames[frames.length - 1];
  if (elapsed >= last[0]) {
    const [, d, l, yaw, steer] = last;
    return { d, l, yaw, steer, done: true };
  }
  // Binary search for current time interval
  let lo = 0, hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid][0] <= elapsed) lo = mid;
    else hi = mid;
  }
  const a = frames[lo], b = frames[hi];
  const span = Math.max(1e-4, b[0] - a[0]);
  const t = (elapsed - a[0]) / span;
  const dy = Math.atan2(Math.sin(b[3] - a[3]), Math.cos(b[3] - a[3]));
  return {
    d: a[1] + (b[1] - a[1]) * t,
    l: a[2] + (b[2] - a[2]) * t,
    yaw: a[3] + dy * t,
    steer: a[4] + (b[4] - a[4]) * t,
    done: false,
  };
}

export async function loadGhostData(routeKey) {
  if (globalThis.window?.vongPhoDesktop?.readGhost) {
    const disk = await globalThis.window.vongPhoDesktop.readGhost(routeKey).catch(() => null);
    if (disk?.frames?.length) return disk;
  }
  try {
    const txt = globalThis.localStorage?.getItem(GHOST_PREFIX + routeKey);
    if (txt) {
      const parsed = JSON.parse(txt);
      if (parsed?.frames?.length) return parsed;
    }
  } catch { /* ignore */ }
  return null;
}

export async function saveGhostData(routeKey, time, carId, frames) {
  const payload = { time, carId, frames };
  try {
    globalThis.localStorage?.setItem(GHOST_PREFIX + routeKey, JSON.stringify(payload));
  } catch { /* ignore quota */ }
  if (globalThis.window?.vongPhoDesktop?.writeGhost) {
    await globalThis.window.vongPhoDesktop.writeGhost(routeKey, payload).catch(() => false);
  }
}
