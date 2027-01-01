import { FORT, UNITS, type Side, type UKind } from './config';
import type { Game } from './game';
import { burst, fly, say } from './effects';
import { buzz, sfx } from './audio';
import { banner } from './ui';
import { blocked, ruinStruct, smithArmor, wallMax } from './buildings';
import { campFell } from './enemies';
import { loseCarry } from './economy';
import { dist, isStruct, isUnit, sidePoint, turn, type Struct, type Target, type Unit, type Vec } from './state';

// Golpes, flechas, pedras, torres e tudo que tira vida.
const ranged = (k: UKind) => k === 'archer' || k === 'cata';
export const rangeOf = (g: Game, u: Unit) => UNITS[u.kind].range + (u.kind === 'archer' && !u.foe && g.wallLevel && Math.max(Math.abs(u.x), Math.abs(u.z)) < g.H ? 1.5 : 0);
const size = (t: Target) => isStruct(t) ? t.r : isUnit(t) ? 0.35 * UNITS[t.kind].s + (t.kind === 'ram' || t.kind === 'cata' ? 0.7 : 0) : 0.4;
/** Está ao alcance? Por cima do muro, o corpo a corpo estica um pouco. */
export function canReach(g: Game, u: Unit, t: Target) {
  const d = dist(u, t) - size(t), R = rangeOf(g, u);
  if (ranged(u.kind)) return d <= R;
  return d <= R + (blocked(g, u, t) ? 0.75 : 0);
}
export function attack(g: Game, u: Unit, t: Target) {
  if (u.cd > 0) return;
  const d = UNITS[u.kind]; if (d.min && !isStruct(t) && dist(u, t) < d.min) return;
  u.cd = d.cd * (0.92 + Math.random() * 0.16); u.swing = 1;
  if (ranged(u.kind)) {
    const dx = t.x - u.x, dz = t.z - u.z, D = Math.hypot(dx, dz) || 1, stone = u.kind === 'cata';
    shoot(g, u.x + (dx / D) * 0.6, stone ? 1.8 : 1.3, u.z + (dz / D) * 0.6, t, u.foe, stone ? 'stone' : 'arrow', u.kind, d.dmg * u.pow, d.raze, d.splash ?? 0);
    return;
  }
  hit(g, t, d.dmg * u.pow, u.kind, d.raze, u);
  if (d.splash && !isStruct(t)) for (const o of g.units) if (o !== t && o.foe !== u.foe && !o.dead && dist(o, t) < d.splash) hit(g, o, d.dmg * u.pow * 0.5, u.kind, 1, u);
  if (dist(u, g.focus) < 14) sfx('clash', 90);
}
/** Acerta um muro, que não é uma construção comum. */
export function strikeWall(g: Game, u: Unit, side: Side) {
  if (u.cd > 0) return;
  const d = UNITS[u.kind]; u.cd = d.cd; u.swing = 1;
  const at = sidePoint(side, u.slot, 0, g.H);
  if (u.kind === 'cata') shoot(g, u.x, 1.8, u.z, side, true, 'stone', 'cata', d.dmg * u.pow, d.raze, 0, at);
  else { hurtWall(g, side, d.dmg * u.pow * d.raze); if (dist(u, g.focus) < 14) { sfx('chop', 90); burst(g, at.x, 0.9, at.z, 3, ['#fff', '#c9764c'], 3); } }
}
export function shoot(g: Game, x: number, y: number, z: number, at: Target | Side, foe: boolean, kind: 'arrow' | 'stone', from: UKind | 'tower', dmg: number, raze: number, splash: number, spot?: Vec) {
  const t = typeof at === 'string' ? spot! : at, d = Math.hypot(t.x - x, t.z - z);
  g.shots.push({ x, y, z, sx: x, sz: z, t: 0, dur: Math.max(0.16, d / (kind === 'stone' ? 11 : 20)), at, ax: t.x, az: t.z, foe, kind, from, dmg, raze, splash });
  if (Math.hypot(x - g.focus.x, z - g.focus.z) < 16) sfx(kind === 'stone' ? 'shoot' : 'arrow', 80);
}
export function hit(g: Game, t: Target, dmg: number, by: UKind | 'tower' | 'leader', raze: number, src?: Vec) {
  if (isStruct(t)) return hurtStruct(g, t, dmg * raze, by);
  if (!isUnit(t)) { if (t === g.leader) hurtLeader(g, dmg); return; }
  if (t.dead) return;
  const arrow = by === 'archer' || by === 'tower';
  dmg *= by === 'tower' || by === 'leader' ? 1 : UNITS[by].vs[t.kind] ?? 1;
  if (arrow) dmg *= UNITS[t.kind].arrows ?? 1;
  t.hp -= dmg; t.flash = 1; t.seen = 2;
  if (src && !arrow && t.kind !== 'general' && t.kind !== 'ram' && t.kind !== 'cata') { const d = dist(t, src) || 1; t.kx = ((t.x - src.x) / d) * 2.2; t.kz = ((t.z - src.z) / d) * 2.2; }
  const near = dist(t, g.focus) < 16;
  if (near) burst(g, t.x, 1.1, t.z, 3, ['#fff', '#ffe05c'], 4, 0.2);
  if (t.hp > 0) return;
  t.dead = 0.001;
  if (near) burst(g, t.x, 0.8, t.z, 9, ['#fff', '#e8ddd0', t.foe ? '#c2333c' : '#2f6fd0'], 4, 0.4);
  if (!t.foe) { if (near) say(g, `${UNITS[t.kind].name} caiu`, t.x, 2.6, t.z); return; }
  // quem cai deixa um pouco de ouro: defender também rende
  if (t.camp < 0 && g.era > 0) g.stock.gold += t.kind === 'general' ? 40 : 2;
  if (t.kind === 'general') { g.shake = 1.4; sfx('win'); buzz(200); burst(g, t.x, 2, t.z, 50, ['#ffd23e', '#fff', '#ff8a1f', '#2f6fd0'], 10, 0.4); for (let i = 0; i < 8; i++) fly(g, 'gold', [t.x, 1, t.z], () => [g.leader.x, 1.3, g.leader.z], undefined, 0.5 + i * 0.05); }
}
export function hurtStruct(g: Game, s: Struct, dmg: number, by?: UKind | 'tower' | 'leader') {
  if (s.ruin || g.over) return;
  if (s.kind === 'fort') { if (by !== 'ram' && by !== 'cata') dmg *= g.finale ? 0.55 : 0.18; }
  if (g.teach && !s.foe) dmg *= 0.2;
  s.hp -= dmg; s.flash = 1; s.calm = 0;
  if (!s.foe) { g.hurtNow = 1; if (s.kind === 'center') { g.centerHurt = true; if (g.centerWarn <= 0) { g.centerWarn = 14; banner('O centro está sob ataque!', 'Se ele cair, você perde a vila'); sfx('hurt'); buzz(150); } } }
  if (s.hp > 0) return;
  if (!s.foe) { if (s.kind === 'center') return void g.lose(); return ruinStruct(g, s); }
  s.ruin = true; campFell(g, s);
}
export function hurtWall(g: Game, k: Side, dmg: number) {
  const w = g.wall(k); if (w.broken || !g.wallLevel || g.over) return;
  w.calm = 0; w.flash = 1; w.hp -= dmg / wallMax(g); g.wallLow = Math.min(g.wallLow, w.hp);
  if (w.hp > 0) return;
  w.hp = 0; w.broken = true; g.shake = 1.2; buzz(180); sfx('crash');
  for (let a = -g.H; a <= g.H; a += 1.5) { const q = sidePoint(k, a, 0, g.H); burst(g, q.x, 0.8, q.z, 3, ['#a85a3a', '#e39a68', '#fff'], 7, 0.4); }
  banner('A muralha caiu!', g.wallLevel > 1 ? 'Leve pedra até ela para consertar' : 'Leve madeira até ela para consertar');
}
export function hurtLeader(g: Game, dmg: number) {
  const p = g.leader; if (p.dead || p.safe > 0 || g.over || g.cine > 0) return;
  dmg /= 0.7 + 0.3 * smithArmor(g);
  p.hp -= dmg; if (g.teach) p.hp = Math.max(30, p.hp);
  p.hurt = 0; p.flash = 1; g.shake = Math.max(g.shake, 0.25); sfx('hurt', 160); buzz(20);
  if (p.hp > 0) return;
  p.hp = 0; p.dead = 7; p.vx = p.vz = 0; burst(g, p.x, 1, p.z, 24, ['#fff', '#ff8a1f', '#2f6fd0'], 6);
  banner('Você caiu!', loseCarry(g) ? 'Perdeu a carga e volta ao centro em instantes' : 'Você volta ao centro em instantes');
}

export function stepCombat(g: Game, dt: number) {
  g.centerWarn -= dt; g.hurtNow = Math.max(0, g.hurtNow - dt);
  for (let i = g.units.length - 1; i >= 0; i--) {
    const u = g.units[i]; u.cd -= dt; u.swing = Math.max(0, u.swing - dt * 3.2); u.flash = Math.max(0, u.flash - dt * 6); u.seen -= dt;
    if (u.dead && (u.dead += dt * 1.8) > 1) g.units.splice(i, 1);
  }
  // torres, castelo e defesas inimigas
  for (const s of g.structs) {
    const own = s.kind === 'tower' || s.kind === 'castle', foe = s.kind === 'camp' || s.kind === 'fort';
    if ((!own && !foe) || s.ruin || (s.cd -= dt) > 0) continue;
    const range = s.kind === 'castle' ? 13 : s.kind === 'fort' ? 12 : 10.5;
    const l: Target[] = []; for (const u of g.units) if (!u.dead && u.foe !== s.foe && dist(u, s) < range) l.push(u);
    if (foe && !g.leader.dead && dist(g.leader, s) < range) l.push(g.leader);
    if (!l.length) { s.cd = 0.25; continue; }
    l.sort((a, b) => dist(a, s) - dist(b, s));
    const n = s.kind === 'castle' || s.kind === 'fort' ? 3 : 1, dmg = own ? [4, 5, 7.5, 11][g.era] : s.kind === 'fort' ? 9 : 6;
    s.cd = s.kind === 'castle' ? 1.3 : foe ? 1.5 : 1.05;
    for (let i = 0; i < n; i++) { const t = l[i % l.length]; shoot(g, s.x + (i - (n - 1) / 2) * 0.7, s.kind === 'castle' ? 5 : s.kind === 'fort' ? 5.5 : 3.2, s.z, t, s.foe, 'arrow', 'tower', dmg, 0.4, 0); }
  }
  for (let i = g.shots.length - 1; i >= 0; i--) {
    const o = g.shots[i]; o.t += dt / o.dur;
    const t = typeof o.at === 'string' ? null : o.at;
    if (t && !(isUnit(t) && t.dead) && o.kind === 'arrow') { o.ax = t.x; o.az = t.z; }
    if (o.t < 1) { o.x = o.sx + (o.ax - o.sx) * o.t; o.z = o.sz + (o.az - o.sz) * o.t; continue; }
    g.shots.splice(i, 1);
    if (o.kind === 'stone') {
      const near = Math.hypot(o.ax - g.focus.x, o.az - g.focus.z) < 16;
      if (near) { burst(g, o.ax, 0.6, o.az, 12, ['#8a8fa4', '#fff', '#c98f5a'], 6, 0.35); g.shake = Math.max(g.shake, 0.3); sfx('chop'); }
      if (typeof o.at === 'string') hurtWall(g, o.at, o.dmg * o.raze);
      else if (isStruct(o.at)) hit(g, o.at, o.dmg, 'cata', o.raze);
      for (const u of g.units) if (u.foe !== o.foe && !u.dead && Math.hypot(u.x - o.ax, u.z - o.az) < o.splash) hit(g, u, o.dmg, 'cata', 1, { x: o.ax, z: o.az });
      if (o.foe && Math.hypot(g.leader.x - o.ax, g.leader.z - o.az) < o.splash) hurtLeader(g, o.dmg * 0.7);
    } else if (t && !(isUnit(t) && t.dead)) hit(g, t, o.dmg, o.from, o.raze);
  }
}
export const face = (u: Unit, t: Vec, dt: number) => { u.ry = turn(u.ry, Math.atan2(t.x - u.x, t.z - u.z), dt * 9); };
export const fortAt: Vec = { x: 0, z: -FORT.d };
