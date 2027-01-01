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

// hold: fração da duração em que o volume fica cheio, antes de sumir (sopros)
function tone(f: number, to: number, dur: number, type: OscillatorType, vol: number, delay = 0, hold = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  if (hold) {
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.06, dur * 0.2));
    g.gain.setValueAtTime(vol, t + dur * hold);
  } else g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur);
}
// Nota de metal: duas ondas levemente desafinadas
function brass(f: number, dur: number, vol: number, delay = 0) {
  tone(f * 0.97, f, dur, 'sawtooth', vol, delay, 0.7);
  tone(f * 1.006, f * 1.006, dur, 'square', vol * 0.35, delay, 0.7);
}
// Estalo curto de ruído, imitado com frequências sorteadas
function rattle(n: number, step: number, f: number, vol: number, delay = 0) {
  for (let i = 0; i < n; i++) tone(f * (0.5 + Math.random()), f * 0.3, step * 1.6, i % 2 ? 'square' : 'sawtooth', vol * (1 - i / n / 2), delay + i * step);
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
  horn: () => { brass(147, 0.45, 0.4); brass(220, 0.75, 0.45, 0.45); },
  clash: () => { [1870, 2790, 4130].forEach((f, i) => tone(f, f * 0.93, 0.13 - i * 0.025, 'square', 0.07)); tone(700, 200, 0.03, 'sawtooth', 0.2); },
  arrow: () => { tone(380, 250, 0.05, 'triangle', 0.1); tone(1500, 420, 0.13, 'sine', 0.07, 0.02); },
  build: () => { [0, 0.14].forEach(d => { tone(210, 80, 0.09, 'square', 0.28, d); tone(800, 300, 0.035, 'triangle', 0.22, d); }); tone(784, 784, 0.16, 'triangle', 0.3, 0.28); tone(1175, 1175, 0.24, 'triangle', 0.24, 0.34); },
  era: () => {
    rattle(10, 0.035, 240, 0.08);
    [[392, 0.35, 0.17], [392, 0.52, 0.12], [392, 0.65, 0.12], [523, 0.78, 0.35], [494, 1.14, 0.17], [587, 1.32, 0.17]].forEach(([f, d, t]) => brass(f, t, 0.22, d));
    [523, 659, 784, 1047].forEach(f => brass(f, 0.9, 0.13, 1.5));
    tone(131, 131, 1, 'triangle', 0.5, 1.5, 0.6);
    [1568, 2093, 2637].forEach((f, i) => tone(f, f, 0.3, 'sine', 0.12, 1.65 + i * 0.1));
  },
  train: () => { [0, 0.07, 0.14, 0.2, 0.25, 0.3].forEach((d, i) => { rattle(3, 0.012, 420, 0.08 + i * 0.012, d); tone(180, 110, 0.06, 'triangle', 0.25, d); }); },
  crash: () => { tone(110, 30, 0.7, 'sawtooth', 0.45); rattle(14, 0.035, 220, 0.2); rattle(5, 0.07, 120, 0.2, 0.4); },
  mine: () => { tone(1900, 1500, 0.06, 'triangle', 0.22); tone(3100, 2600, 0.04, 'sine', 0.12); tone(240, 90, 0.07, 'square', 0.16); },
  coin: () => { tone(988, 988, 0.07, 'square', 0.12); tone(1319, 1319, 0.22, 'square', 0.12, 0.07); tone(2637, 2637, 0.18, 'sine', 0.1, 0.07); },
  lose: () => { [392, 370, 330].forEach((f, i) => brass(f, 0.32, 0.25, i * 0.34)); tone(262, 196, 1.1, 'sawtooth', 0.28, 1.02, 0.5); tone(98, 65, 1.2, 'triangle', 0.4, 1.02, 0.4); },
  order: () => { brass(523, 0.09, 0.22); brass(784, 0.18, 0.25, 0.1); },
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
