import { ERA_UNIT, FORT, SIDE, UNITS, type UKind } from './config';
import type { Game } from './game';
import { Pool } from './models';
import { unitGeo } from './models-units';
import { blocked, inside, path, smithArmor, smithArms, wallBlock } from './buildings';
import { attack, canReach, rangeOf } from './combat';
import { circle, clamp, depth, dist, isStruct, along, sideOf, sidePoint, turn, type Struct, type Target, type Unit, type Vec } from './state';

// Soldados da vila: treino, ordens, formação e movimento.
export const KINDS: UKind[] = ['spear', 'archer', 'sword', 'cav', 'ram', 'cata', 'scout', 'general'];
export const soldiers = (g: Game) => g.units.filter(u => !u.foe && !u.dead);
export function makeUnit(kind: UKind, foe: boolean, x: number, z: number, pow: number, armor: number): Unit {
  const hp = UNITS[kind].hp * armor;
  return { kind, foe, x, z, hp, max: hp, pow, ry: 0, walk: Math.random() * 6, cd: Math.random() * 0.5, swing: 0, flash: 0, seen: 0, dead: 0, kx: 0, kz: 0, think: Math.random() * 0.3, aim: null, side: 'n', slot: 0, camp: -1, hx: x, hz: z };
}
export function addSoldier(g: Game, kind: UKind, x: number, z: number) {
  const u = makeUnit(kind, false, x + Math.random() - 0.5, z + 0.5, 1, 1); g.units.push(u); retune(g); u.hp = u.max; return u;
}
/** Era e ferraria mudam a força de todo o exército. */
export function retune(g: Game) {
  const e = ERA_UNIT[g.era], arms = e * smithArms(g), armor = e * smithArmor(g);
  for (const u of g.units) if (!u.foe) { const m = UNITS[u.kind].hp * armor; u.hp *= m / u.max; u.max = m; u.pow = arms; }
}
/** Recria os modelos com as roupas e armas da era. */
export function rebuildLooks(g: Game) {
  for (const k of KINDS) for (const foe of [false, true]) {
    const key = (foe ? 'x' : 'o') + k; if (!foe && (k === 'scout' || k === 'general')) continue;
    g.looks[key]?.dispose(g.scene);
    g.looks[key] = new Pool(g.scene, unitGeo(k, g.era, foe), k === 'general' ? 6 : 60, { outline: 0.045, tint: true });
  }
  g.dressLeader();
}

// ---------- movimento ----------
/** Anda na direção do ponto, desviando das construções. */
export function steer(g: Game, u: Vec & { ry: number }, t: Vec, step: number) {
  let dx = t.x - u.x, dz = t.z - u.z; const d = Math.hypot(dx, dz); if (d < 1e-3) return;
  dx /= d; dz /= d;
  for (const s of g.structs) {
    if (!s.r) continue;
    const ox = s.x - u.x, oz = s.z - u.z, od = Math.hypot(ox, oz), R = s.r + 0.55;
    if (od > R + 0.9 || od > d + s.r * 0.4) continue;
    const ahead = (ox * dx + oz * dz) / (od || 1);
    if (ahead > 0.25) { const k = ox * dz - oz * dx > 0 ? 1 : -1; const px = (oz / od) * -k, pz = (ox / od) * k; dx = px * 0.96 - (ox / od) * 0.25; dz = pz * 0.96 - (oz / od) * 0.25; }
  }
  const m = Math.min(step, d); u.x += dx * m; u.z += dz * m; u.ry = turn(u.ry, Math.atan2(dx, dz), step * 2.4);
  for (const s of g.structs) if (s.r) circle(u, s.x, s.z, s.r + 0.4);
}
export function march(g: Game, u: Unit, t: Vec, stop: number, sp: number, dt: number) {
  if (dist(u, t) <= stop) return true;
  const w = u.foe ? t : path(g, u, t);
  steer(g, u, w, sp * dt); u.walk += sp * dt * 2.6; return false;
}
export function shove(g: Game, u: Unit, dt: number) {
  u.x += u.kx * dt; u.z += u.kz * dt; u.kx *= Math.exp(-8 * dt); u.kz *= Math.exp(-8 * dt);
  const big = (k: UKind) => k === 'ram' || k === 'cata' ? 1.05 : k === 'cav' ? 0.75 : k === 'general' ? 0.8 : 0.47;
  for (const o of g.units) if (o !== u && !o.dead) {
    const ox = u.x - o.x, oz = u.z - o.z; if (Math.abs(ox) > 2.2 || Math.abs(oz) > 2.2) continue;
    const od = Math.hypot(ox, oz), m = big(u.kind) + big(o.kind);
    if (od < m && od > 1e-3) { const k = ((m - od) / od) * 0.5 * Math.min(1, dt * 10); u.x += ox * k; u.z += oz * k; }
  }
  wallBlock(g, u, 0.35, !u.foe);
}
/** Alvo mais perto, com preferência por quem a unidade vence. */
export function choose(g: Game, u: Unit, max: number, ok: (t: Unit) => boolean): Unit | null {
  let best: Unit | null = null, bs = max; const vs = UNITS[u.kind].vs;
  for (const o of g.units) {
    if (o.foe === u.foe || o.dead) continue;
    const d = dist(u, o); if (d > max) continue;
    const s = d - ((vs[o.kind] ?? 1) > 1.2 ? 2.5 : (vs[o.kind] ?? 1) < 0.6 ? -3 : 0) - (o === u.aim ? 0.8 : 0);
    if (s < bs && ok(o)) { bs = s; best = o; }
  }
  return best;
}

// ---------- ordens ----------
const siege = (u: Unit) => u.kind === 'ram' || u.kind === 'cata';
/** Próximo alvo da ordem "atacar": o acampamento mais perto ou, sem eles, a fortaleza. */
export function prize(g: Game): Struct | null {
  const l = g.structs.filter(s => s.foe && s.kind === 'camp'), lead = soldiers(g)[0] ?? g.leader;
  const camp = l.sort((a, b) => dist(a, lead) - dist(b, lead))[0];
  const fort = g.structs.find(s => s.kind === 'fort') ?? null;
  return g.finale ? fort : g.era < 2 ? null : camp && !(g.era > 2 && dist(lead, { x: 0, z: -FORT.d }) < 30) ? camp : g.era > 2 ? fort : null;
}
/** Ponto de dentro da muralha mais perto de um alvo do lado de fora. */
const behind = (g: Game, t: Vec, d: number) => { const s = sideOf(t); return sidePoint(s, clamp(along(t, s), -g.H + 1.2, g.H - 1.2), -d, g.H); };
function rest(g: Game, u: Unit, i: number, n: number): Vec {
  const back = u.kind === 'archer' ? 1 : siege(u) ? 2 : 0;
  if (g.order === 'follow') {
    const p = g.leader, col = i % 5 - 2, row = Math.floor(i / 5), a = g.faceRy, bx = -(1.9 + row * 1.25 + back * 0.4), sx = col * 1.2;
    return { x: p.x + Math.sin(a) * bx + Math.cos(a) * sx, z: p.z + Math.cos(a) * bx - Math.sin(a) * sx };
  }
  // defesa: perto do portão do lado que será atacado
  const sides = g.fight ? g.hot() : g.next?.sides ?? ['n' as const], s = sides[i % sides.length], m = Math.ceil(n / sides.length), j = Math.floor(i / sides.length), per = 8, row = Math.floor(j / per), col = j % per, w = Math.min(per, m - row * per);
  const off = (col - (w - 1) / 2) * 1.5;
  return sidePoint(s, off, -(g.wallLevel ? 2.1 : 1) - row * 1.4 - back * 1.5, g.H);
}
export function stepSoldiers(g: Game, dt: number) {
  const army = soldiers(g).sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind)), p = g.leader, goal = g.order === 'attack' ? prize(g) : null;
  const slow = army.reduce((m, u) => Math.min(m, UNITS[u.kind].sp), 9);
  army.forEach((u, i) => {
    const d = UNITS[u.kind], R = rangeOf(g, u);
    if (!g.fight && inside(g, u)) u.hp = Math.min(u.max, u.hp + u.max * 0.05 * dt);
    if ((u.think -= dt) <= 0 || (u.aim && ('dead' in u.aim ? u.aim.dead : (u.aim as Struct).ruin))) {
      u.think = 0.3; u.aim = null;
      const far = u.kind === 'archer' || u.kind === 'cata';
      if (g.order === 'defend') {
        const lim = g.wallLevel ? (u.kind === 'cav' ? 11 : 0) : 10;
        u.aim = choose(g, u, 40, o => { const s = sideOf(o), dd = depth(o, s, g.H); return dd < lim || (far ? dist(u, o) < R + 4 : dd < 2.1); });
      } else if (g.order === 'follow') u.aim = choose(g, u, 12, o => (dist(p, o) < 8 || dist(u, o) < 4) && !(blocked(g, u, o) && inside(g, p) && !far && depth(o, sideOf(o), g.H) > 2.1));
      else {
        u.aim = g.fight ? choose(g, u, 90, o => o.camp < 0) : null;
        u.aim = choose(g, u, 10, () => true) ?? u.aim;
      }
      if (siege(u) || !u.aim) { const s = g.structs.filter(o => o.foe).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (s && dist(s, u) < (g.order === 'attack' ? 16 : g.order === 'follow' && dist(p, s) < s.r + 11 ? 18 : 0)) u.aim = s; }
    }
    const t = u.aim as Target | null;
    if (t && canReach(g, u, t)) { u.ry = turn(u.ry, Math.atan2(t.x - u.x, t.z - u.z), dt * 10); attack(g, u, t); }
    else if (t) {
      const hold = blocked(g, u, t) && u.kind !== 'cav' && g.order !== 'attack' && (g.order === 'defend' || inside(g, p));
      const at = hold ? behind(g, t, u.kind === 'archer' || u.kind === 'cata' ? 1.5 : 0.9) : t;
      march(g, u, at, hold ? 0.25 : isStruct(t) ? t.r + 0.4 : 0.5, d.sp * 1.08, dt);
    } else if (goal) march(g, u, goal, goal.r + 6, Math.max(2.1, slow), dt);
    else {
      const q = rest(g, u, i, army.length), D = dist(u, q);
      if (!march(g, u, q, 0.35, D > 6 ? Math.max(d.sp * 1.25, 4.4) : d.sp, dt)) { /* a caminho */ }
      else if (g.order === 'follow') u.ry = turn(u.ry, g.faceRy, dt * 6);
      else { const s = SIDE[sideOf(q)]; u.ry = turn(u.ry, Math.atan2(s.dx, s.dz), dt * 6); }
      if (!g.fight && g.order === 'defend') for (const o of g.pads) circle(u, o.x, o.z, 1.9); // não tapa a placa
    }
    shove(g, u, dt);
  });
}
