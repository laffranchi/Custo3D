import { POP_BASE, POP_CASTLE, POP_HOUSE, RES, SELL, SELL_DROP, SELL_LOT, SITES, YIELD, build, type Cost, type Res } from './config';
import type { Game } from './game';
import { burst, fly, say } from './effects';
import { buzz, sfx } from './audio';
import { bag, path, wallBlock } from './buildings';
import { strikeNode } from './terrain';
import { steer } from './units';
import { dist, nearest, turn, type Vec, type Villager } from './state';

// Estoque, carga nas costas, aldeões e mercado.
export const held = (g: Game) => RES.reduce((a, r) => a + g.carry[r], 0);
/** Gasta primeiro o que está nas costas, depois o estoque. */
export function spend(g: Game, c: Cost) {
  if (!RES.every(r => (c[r] ?? 0) <= g.carry[r] + g.stock[r])) return false;
  for (const r of RES) { const n = c[r] ?? 0, k = Math.min(n, g.carry[r]); g.carry[r] -= k; g.stock[r] -= n - k; g.stack[r] = Math.min(g.stack[r], g.carry[r]); }
  return true;
}
const STEP: Record<Res, number> = { wood: 0.255, food: 0.3, stone: 0.24, gold: 0.23 };
/** Posição do item i na pilha das costas. */
export function backPos(g: Game, r: Res, i: number): [number, number, number] {
  const cols = RES.filter(k => g.stack[k] > 0 || g.carry[k] > 0), c = Math.max(0, cols.indexOf(r)), p = g.leader;
  const side = (c - (cols.length - 1) / 2) * 0.72, b = -0.78, k = (i / 22) ** 1.5;
  return [p.x + Math.sin(p.ry) * b + Math.cos(p.ry) * side + g.lean.x * k, 0.62 + i * STEP[r], p.z + Math.cos(p.ry) * b - Math.sin(p.ry) * side + g.lean.z * k];
}
function take(g: Game, r: Res, from: [number, number, number]) {
  g.carry[r]++; sfx('pick');
  fly(g, r, from, () => backPos(g, r, Math.min(g.carry[r], 30)), () => { g.stack[r] = Math.min(g.carry[r], g.stack[r] + 1); }, 0.28);
}
export const centerHit = (g: Game, p: Vec) => g.has('center') && Math.hypot(p.x, p.z) < 4.7;

export function stepEconomy(g: Game, dt: number) {
  const p = g.leader;
  g.fullCd -= dt;
  // itens soltos voam para as costas, até o limite de carga
  for (let i = g.ground.length - 1; i >= 0; i--) {
    const o = g.ground[i]; o.age += dt;
    if (o.y > 0.12 || o.vy > 0) { o.vy -= 24 * dt; o.y = Math.max(0.12, o.y + o.vy * dt); o.x += o.vx * dt; o.z += o.vz * dt; }
    if (o.age > 40) { g.ground.splice(i, 1); continue; }
    if (o.age < 0.4 || p.dead) continue;
    const d = dist(o, p), room = held(g) < bag(g);
    if (!room && d < 1.5 && g.fullCd <= 0) { g.fullCd = 5; say(g, 'Carga cheia!', p.x, 3.1, p.z); }
    if (room && d < 3.4) { g.ground.splice(i, 1); take(g, o.k, [o.x, o.y, o.z]); }
  }
  // perto do centro, a carga vai para o estoque
  if (!p.dead && centerHit(g, p) && (p.drop -= dt) <= 0) for (const r of RES) if (g.carry[r] > 0) {
    p.drop = 0.03; const from = backPos(g, r, Math.min(g.carry[r], 30));
    g.carry[r]--; g.stack[r] = Math.min(g.stack[r], g.carry[r]); g.moved++;
    fly(g, r, from, () => [0, 1.6, 1.2], () => { g.stock[r]++; }, 0.3); sfx('drop'); break;
  }
  for (const r of RES) g.demand[r] += (1 - g.demand[r]) * Math.min(1, dt / 55);
  for (const v of g.villagers) stepVillager(g, v, dt);
}

// ---------- população ----------
export const popMax = (g: Game) => POP_BASE + g.structs.reduce((a, s) => a + (s.ruin ? 0 : s.kind === 'house' ? POP_HOUSE : s.kind === 'castle' ? POP_CASTLE : 0), 0);
const working = (g: Game, id: string) => g.villagers.filter(v => v.job === id).length;
const siteUp = (g: Game, id: string) => g.structs.some(s => s.id === id && !s.ruin);
export function addVillager(g: Game, job?: string | null) {
  const v: Villager = { x: 1.2 - g.villagers.length % 3, z: 3.4, job: null, node: null, t: 0, carry: 0, ry: 0, walk: 0, hidden: false, look: g.villagers.length % 4 };
  // sem ordem, vai para o lugar mais vazio
  v.job = job !== undefined ? job : Object.keys(SITES).filter(id => siteUp(g, id) && working(g, id) < SITES[id].slots).sort((a, b) => working(g, a) / SITES[a].slots - working(g, b) / SITES[b].slots)[0] ?? null;
  g.villagers.push(v);
}
export const crew = (g: Game, id: string) => ({ on: working(g, id), max: SITES[id].slots, free: g.villagers.filter(v => !v.job).length });
/** Lugar que pode ceder um aldeão: o que tem mais sobra no estoque. */
export const donor = (g: Game, id: string) => Object.keys(SITES).filter(k => k !== id && SITES[k].res !== SITES[id].res && working(g, k)).sort((a, b) => g.stock[SITES[b].res] - g.stock[SITES[a].res])[0];
/** Mais ou menos gente em um local de trabalho. Sem gente livre, puxa de onde há sobra. */
export function staff(g: Game, id: string, d: 1 | -1) {
  const n = working(g, id);
  if (d < 0) { const v = g.villagers.find(o => o.job === id); if (v) { v.job = null; v.node = null; } return !!v; }
  if (n >= SITES[id].slots) return false;
  let v = g.villagers.find(o => !o.job);
  if (!v) { const from = donor(g, id); if (from) v = g.villagers.find(o => o.job === from); }
  if (!v) return false;
  v.job = id; v.node = null; v.carry = 0; return true;
}
function stepVillager(g: Game, v: Villager, dt: number) {
  const go = (t: Vec, stop: number, sp = 3.4) => {
    const d = dist(v, t);
    if (d <= stop) { v.ry = turn(v.ry, Math.atan2(t.x - v.x, t.z - v.z), dt * 9); return true; }
    steer(g, v, path(g, v, t), sp * dt); v.walk += dt * (sp > 4 ? 15 : 10); wallBlock(g, v, 0.3, true);
    return false;
  };
  if (g.alarmed) { v.node = null; if (!v.hidden && go({ x: 0, z: 0 }, 4.3, 5.6)) { v.hidden = true; burst(g, v.x, 0.8, v.z, 4, ['#fff'], 3); } return; }
  if (v.hidden) { v.hidden = false; const a = Math.random() * 6.3; v.x = Math.sin(a) * 3.5; v.z = Math.cos(a) * 3.5; }
  const site = v.job && siteUp(g, v.job) ? SITES[v.job] : null;
  if (!site) { const i = g.villagers.indexOf(v), a = i * 1.1 + 0.5; go({ x: Math.sin(a) * 4, z: Math.cos(a) * 4 }, 0.6); return; }
  const b = build(v.job!), drop = { x: b.pad[0] + (b.at[0] - b.pad[0]) * 0.25, z: b.pad[1] + (b.at[1] - b.pad[1]) * 0.25 }, cap = site.res === 'wood' ? 12 : site.res === 'food' ? 9 : 6;
  if (v.carry >= cap) {
    if (!go(drop, 1.2)) return;
    const n = v.carry * YIELD[g.era] * (site.res === 'food' ? g.biome.farm : site.res === 'gold' ? g.biome.gold : 1); v.carry = 0; g.stock[site.res] += n; g.made += n;
    for (let i = 0; i < 2; i++) fly(g, site.res, [v.x, 1, v.z], () => [b.at[0], 1.2, b.at[1]], undefined, 0.35 + i * 0.1);
    return;
  }
  if (!v.node || v.node.grow < 1 || (v.node.by && v.node.by !== v)) {
    if (v.node?.by === v) v.node.by = null;
    v.t -= dt; if (v.t > 0) return;
    const tree = v.job === 'sawmill', home = tree ? { x: b.at[0] - 2, z: b.at[1] + 1 } : v;
    v.node = nearest(g.nodes, home, n => (tree ? n.kind === 'tree' && Math.max(Math.abs(n.x), Math.abs(n.z)) < g.H + 12 : n.site === v.job) && n.grow >= 1 && (!n.by || n.by === v || !g.villagers.includes(n.by) || n.by.node !== n));
    if (!v.node) { v.t = 0.5; go(drop, 1.6); return; }
    v.node.by = v; v.t = 0;
  }
  if (!go(v.node, v.node.kind === 'crop' ? 0.75 : v.node.kind === 'tree' ? 1.05 : 1.4)) { v.t = 0; return; }
  if ((v.t += dt * 1.45) < 1) return;
  v.t = 0.001;
  if (strikeNode(g, v.node)) { v.carry += v.node.give; v.node.by = null; v.node = null; v.t = 0; }
}

// ---------- mercado ----------
export const offer = (g: Game, r: Res) => Math.max(1, Math.round(SELL_LOT * (SELL[r] ?? 0) * g.demand[r]));
/** Vende um lote. Vender muito do mesmo derruba o preço dele, que volta aos poucos. */
export function sell(g: Game, r: Res) {
  const got = offer(g, r);
  if (!spend(g, { [r]: SELL_LOT })) return false;
  g.stock.gold += got; g.demand[r] *= SELL_DROP; sfx('coin'); buzz(15);
  const m = build('market').at, p = g.leader;
  for (let i = 0; i < 5; i++) { fly(g, r, [p.x, 1.4, p.z], () => [m[0], 1, m[1]], undefined, 0.3 + i * 0.05); fly(g, 'gold', [m[0], 1, m[1]], () => [p.x, 1.4, p.z], undefined, 0.5 + i * 0.06); }
  return true;
}
/** O líder caiu: tudo o que ele carregava se espalha e se perde. */
export function loseCarry(g: Game) {
  const p = g.leader; let any = false;
  for (const r of RES) { if (g.carry[r]) any = true; for (let i = 0; i < Math.min(10, g.carry[r]); i++) { const a = Math.random() * 6.3, d = 1.5 + Math.random() * 2.5; fly(g, r, [p.x, 1, p.z], () => [p.x + Math.sin(a) * d, -0.6, p.z + Math.cos(a) * d], undefined, 0.6); } g.carry[r] = g.stack[r] = 0; }
  return any;
}
export const scatter = (g: Game, c: Cost, at: Vec) => { for (const r of RES) if (c[r]) { g.stock[r] += c[r]!; for (let i = 0; i < 4; i++) fly(g, r, [at.x, 1, at.z], () => [g.leader.x, 1, g.leader.z], undefined, 0.5 + i * 0.1); } };
