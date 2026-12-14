// Foreground-only alerts. Browsers cannot reliably deliver sounds/notifications
// while the phone is locked, so timers show the correct time when you return.
let ctx: AudioContext | null = null;
let soundOn = true;
let vibrateOn = true;

export function configureAlerts(o: { sound: boolean; vibration: boolean }) {
  soundOn = o.sound;
  vibrateOn = o.vibration;
}

/** Call from a user gesture (e.g. tapping a set's checkbox) to unlock audio on iOS. */
export function primeAudio() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    /* ignore */
  }
}

export function beep(pattern: number[] = [0, 0.25, 0.5], freq = 880) {
  if (!soundOn) return;
  try {
    primeAudio();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    for (const off of pattern) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0 + off);
      g.gain.exponentialRampToValueAtTime(0.4, t0 + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + off);
      o.stop(t0 + off + 0.2);
    }
  } catch {
    /* ignore */
  }
}

export function buzz(pattern: number | number[] = [200, 100, 200]) {
  if (!vibrateOn) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* ignore */
  }
}

export function alertDone() {
  beep();
  buzz();
}
export function alertTick() {
  beep([0], 660);
}

/** Keep the screen awake during timed sessions where supported (Android Chrome, iOS 16.4+). */
let wakeLock: { release: () => Promise<void> } | null = null;
export async function keepAwake(on: boolean) {
  try {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (on && wl && !wakeLock) wakeLock = await wl.request('screen');
    if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    wakeLock = null;
  }
}
