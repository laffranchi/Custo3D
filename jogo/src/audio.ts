// Efeitos sintetizados na hora: nenhum arquivo de som para baixar.
let ctx: AudioContext | null = null, out: GainNode;
const last: Record<string, number> = {};
export const audio = { on: true };

export function unlock() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = 0.35;
      out.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { ctx = null; }
}
export const suspend = () => void ctx?.suspend();

function tone(f: number, to: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur);
}
let combo = 0;
const FX = {
  chop: () => { tone(190, 70, 0.09, 'square', 0.25); tone(900, 200, 0.04, 'triangle', 0.2); },
  hit: () => tone(150, 50, 0.12, 'sawtooth', 0.28),
  hurt: () => tone(260, 90, 0.2, 'sawtooth', 0.35),
  pick: () => { combo = performance.now() - (last.pick0 ?? 0) < 400 ? Math.min(combo + 1, 14) : 0; last.pick0 = performance.now(); const f = 420 * 2 ** (combo / 12); tone(f, f * 1.4, 0.07, 'sine', 0.3); },
  drop: () => tone(320, 180, 0.06, 'triangle', 0.3),
  cash: () => { tone(1100, 1150, 0.06, 'triangle', 0.2); tone(1650, 1700, 0.09, 'triangle', 0.16, 0.05); },
  shoot: () => tone(700, 160, 0.1, 'triangle', 0.16),
  up: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.4, i * 0.08)),
  win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.26, 'triangle', 0.4, i * 0.13)),
  roar: () => { tone(130, 45, 0.9, 'sawtooth', 0.5); tone(95, 40, 1, 'square', 0.3); },
};
export function sfx(k: keyof typeof FX, gap = 45) {
  const now = performance.now();
  if (!audio.on || !ctx || now - (last[k] ?? 0) < gap) return;
  last[k] = now;
  FX[k]();
}
export function buzz(ms: number) {
  if (audio.on) try { navigator.vibrate?.(ms); } catch { /* sem vibração */ }
}
