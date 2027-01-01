import type { Object3D } from 'three';
import type { Game } from './game';
import type { Res } from './config';
import { rnd } from './state';
import { $ } from './ui';

// Partículas, textos que sobem, itens que voam e o "pulo" das construções.
export function burst(g: Game, x: number, y: number, z: number, n: number, colors: string[], v = 4, s = 0.24) {
  for (let i = 0; i < n && g.chips.length < 420; i++) {
    const a = rnd(0, 6.3), r = rnd(0.3, 1) * v * 0.6;
    g.chips.push({ x, y, z, vx: Math.cos(a) * r, vy: rnd(0.4, 1) * v, vz: Math.sin(a) * r, t: 0, life: rnd(0.4, 0.8), s: rnd(0.5, 1) * s, c: colors[i % colors.length], g: 13 });
  }
}
export function say(g: Game, text: string, x: number, y: number, z: number, big = false) {
  if (g.pops.length > 4) return;
  const el = document.createElement('div');
  el.className = big ? 'pop big' : 'pop'; el.textContent = text;
  $('float').append(el);
  g.pops.push({ el, x, y, z, t: 0 });
}
export function fly(g: Game, k: Res, from: [number, number, number], to: () => [number, number, number], done?: () => void, dur = 0.38) {
  if (g.items.length > 200) { done?.(); return; }
  g.items.push({ k, x: from[0], y: from[1], z: from[2], fx: from[0], fy: from[1], fz: from[2], t: 0, dur, to, done, ry: rnd(0, 6) });
}
export function pop3(g: Game, o: Object3D, delay = 0) { o.scale.setScalar(0.001); g.tweens = g.tweens.filter(t => t.o !== o); g.tweens.push({ o, t: 0, delay }); }
export function drops(g: Game, k: Res, x: number, z: number, n: number) {
  for (let i = 0; i < n; i++) g.ground.push({ k, x, z, y: 0.8, vx: rnd(-3, 3), vz: rnd(-3, 3), vy: rnd(4, 7), age: 0 });
}
export function stepEffects(g: Game, dt: number) {
  for (let i = g.items.length - 1; i >= 0; i--) {
    const f = g.items[i]; f.t += dt / f.dur;
    const k = Math.min(1, f.t), [x, y, z] = f.to(), e = k * k * (3 - 2 * k);
    f.x = f.fx + (x - f.fx) * e; f.z = f.fz + (z - f.fz) * e; f.y = f.fy + (y - f.fy) * e + Math.sin(k * Math.PI) * 1.7;
    if (f.t >= 1) { g.items.splice(i, 1); f.done?.(); }
  }
  for (let i = g.chips.length - 1; i >= 0; i--) {
    const c = g.chips[i]; c.t += dt; c.vy -= c.g * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    if (c.g > 0 && c.y < 0.08) { c.y = 0.08; c.vy *= -0.35; c.vx *= 0.7; c.vz *= 0.7; }
    if (c.t > c.life) g.chips.splice(i, 1);
  }
  const sky = g.biome.weather;
  if (sky && g.chips.length < 260 && Math.random() < dt * 22) {
    const up = g.biome.tree === 'burnt', side = g.biome.tree === 'palm';
    g.chips.push({ x: g.focus.x + rnd(-14, 14), y: up ? 0.2 : side ? rnd(0.3, 4) : 9, z: g.focus.z + rnd(-14, 14), vx: side ? 6 : rnd(-0.6, 0.6), vy: up ? rnd(1, 2.2) : side ? 0 : -2.6, vz: side ? -2 : rnd(-0.6, 0.6), t: 0, life: side ? 1.6 : 3.4, s: rnd(0.14, 0.3), c: sky[(Math.random() * sky.length) | 0], g: 0 });
  }
  for (let i = g.tweens.length - 1; i >= 0; i--) {
    const w = g.tweens[i];
    if ((w.delay -= dt) > 0) continue;
    w.t = Math.min(1, w.t + dt * 2.6);
    const q = w.t - 1; w.o.scale.setScalar(Math.max(0.001, 1 + 2.4 * q * q * q + 1.4 * q * q));
    if (w.t >= 1) g.tweens.splice(i, 1);
  }
}
