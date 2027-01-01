import type { Game } from './game';
import { sfx } from './audio';
import { burst, drops } from './effects';
import { inside, leaderHp, smithArms, wallBlock } from './buildings';
import { hit } from './combat';
import { killDeer, strikeNode, MAP } from './terrain';
import { circle, clamp, dist, turn, type Target, type Vec } from './state';

// O líder: anda com o dedo, colhe e luta sozinho quando chega perto.
export const REACH = 2;
const HIT = [5, 8, 12, 18];
export function stepLeader(g: Game, dt: number) {
  const p = g.leader;
  if (p.dead > 0) {
    if ((p.dead -= dt) > 0) return;
    Object.assign(p, { dead: 0, max: leaderHp(g.era), hp: leaderHp(g.era), x: 2.6, z: 3.2, safe: 3 });
    burst(g, p.x, 1, p.z, 16, ['#fff', '#ffd23e'], 5);
  }
  p.safe = Math.max(0, p.safe - dt); p.swing = Math.max(0, p.swing - dt * 3); p.cd -= dt; p.hurt += dt; p.flash = Math.max(0, p.flash - dt * 5);
  const R2 = Math.SQRT1_2, sp = 6.9, mx = (g.move.x + g.move.y) * R2, mz = (g.move.y - g.move.x) * R2; // a tela é girada 45° em relação ao mundo
  p.vx += (mx * sp - p.vx) * Math.min(1, dt * 14); p.vz += (mz * sp - p.vz) * Math.min(1, dt * 14);
  p.x = clamp(p.x + p.vx * dt, -MAP.x + 2, MAP.x - 2); p.z = clamp(p.z + p.vz * dt, -MAP.n + 2, MAP.s - 2);
  const v = Math.hypot(p.vx, p.vz); p.walk += v * dt * 1.9;
  if (v > 0.8) { p.ry = turn(p.ry, Math.atan2(p.vx, p.vz), dt * 13); g.faceRy = turn(g.faceRy, p.ry, dt * 3); }
  const k = Math.min(1, dt * 7); g.lean.x += (-p.vx * 0.2 - g.lean.x) * k; g.lean.z += (-p.vz * 0.2 - g.lean.z) * k;
  for (const n of g.nodes) if (n.kind !== 'crop' && n.grow > 0.2 && Math.abs(n.x - p.x) < 1.3 && Math.abs(n.z - p.z) < 1.3) circle(p, n.x, n.z, n.kind === 'tree' ? 0.78 : n.kind === 'bush' ? 0.95 : 1.15);
  for (const s of g.structs) if (s.r && !(s.ruin && !s.foe)) circle(p, s.x, s.z, s.r + 0.4);
  wallBlock(g, p, 0.4, true);
  if (p.hurt > 3 && (!g.biome.cold || !g.has('center') || inside(g, p))) p.hp = Math.min(p.max, p.hp + p.max * 0.12 * dt);
  strike(g, v);
}
function strike(g: Game, v: number) {
  const p = g.leader; if (p.cd > 0) return;
  // inimigos primeiro, depois caça, depois o que há para colher
  const foes: Target[] = g.units.filter(u => u.foe && !u.dead && dist(u, p) < REACH + 0.5);
  if (!foes.length) for (const s of g.structs) if (s.foe && dist(s, p) < s.r + REACH - 0.4) foes.push(s);
  const look = (t: Vec) => { if (v < 2) p.ry = turn(p.ry, Math.atan2(t.x - p.x, t.z - p.z), 1); };
  const swing = (tool: 'axe' | 'pick' | 'sword', cd: number) => { p.tool = tool; p.swing = 1; p.cd = cd; };
  if (foes.length) {
    look(foes.sort((a, b) => dist(a, p) - dist(b, p))[0]); swing('sword', 0.5); sfx('clash', 90);
    for (const f of foes.slice(0, 3)) hit(g, f, HIT[g.era] * smithArms(g), 'leader', 0.6, p);
    return;
  }
  const deer = g.deer.filter(d => !d.dead && dist(d, p) < REACH + 0.6);
  if (deer.length) { look(deer[0]); swing('sword', 0.4); for (const d of deer) { d.hp -= 2; d.scare = 0; burst(g, d.x, 1, d.z, 4, ['#fff', '#d99a5c'], 4, 0.2); sfx('hit'); if (d.hp <= 0) killDeer(g, d); } return; }
  const near = g.nodes.filter(n => n.grow >= 1 && Math.abs(n.x - p.x) < 3 && Math.abs(n.z - p.z) < 3 && dist(n, p) < (n.kind === 'crop' ? 1.3 : n.kind === 'rock' || n.kind === 'gold' ? REACH + 0.25 : REACH)).sort((a, b) => dist(a, p) - dist(b, p)).slice(0, 2);
  if (!near.length) return;
  look(near[0]); swing(near[0].kind === 'rock' || near[0].kind === 'gold' ? 'pick' : 'axe', 0.42);
  for (const n of near) if (strikeNode(g, n)) drops(g, n.res, n.x, n.z, n.give);
}
