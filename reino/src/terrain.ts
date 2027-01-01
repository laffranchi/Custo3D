import * as THREE from 'three';
import { CAMPS, FORT, SIDE, SIDES, build, type Spot } from './config';
import type { Game } from './game';
import { burst, drops } from './effects';
import { sfx } from './audio';
import { clamp, dist, rnd, turn, type Node, type NodeKind, type Vec } from './state';

// Chão, estradas, floresta, pedras, arbustos, plantações e caça.
export const MAP = { x: 66, n: 86, s: 66 };
/** Placa arredondada rente ao chão. */
export function slab(w: number, d: number, color: string, x: number, z: number, y: number, r = 0.8) {
  const s = new THREE.Shape(), a = w / 2, b = d / 2;
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b);
  s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshLambertMaterial({ color }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true;
  return m;
}
export function buildGround(g: Game) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const q = c.getContext('2d')!;
  q.fillStyle = g.biome.grass[0]; q.fillRect(0, 0, 128, 128);
  q.fillStyle = g.biome.grass[1]; q.fillRect(0, 0, 64, 64); q.fillRect(64, 64, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(75, 75);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshLambertMaterial({ map: t }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
  g.scene.add(m);
}
/** Terra batida da vila e estradas até o inimigo; refeita quando a vila cresce. */
export function buildFloor(g: Game) {
  const G = g.floorG, H = g.H, [edge, floor] = g.biome.floor;
  for (const o of G.children) (o as THREE.Mesh).geometry.dispose();
  G.clear();
  if (!g.has('center')) return;
  G.add(slab(H * 2 + 0.6, H * 2 + 0.6, edge, 0, 0, 0.02, g.wallLevel ? 0.5 : 4), slab(H * 2 - 1, H * 2 - 1, floor, 0, 0, 0.03, g.wallLevel ? 2 : 3.6));
  for (const s of SIDES) {
    const end = s === 'n' ? FORT.d : 54, len = end - H + 1, mid = H + len / 2 - 1, { dx, dz } = SIDE[s];
    G.add(slab(dx ? len : 4.4, dz ? len : 4.4, edge, dx * mid, dz * mid, 0.012, 1.6));
  }
  G.add(slab(4.2, H * 2 - 2, edge, 0, 0, 0.034, 1), slab(H * 2 - 2, 4.2, edge, 0, 0, 0.034, 1)); // ruas em cruz
}
const KINDS: Record<NodeKind, Pick<Node, 'res' | 'full' | 'give' | 'regrow'>> = {
  tree: { res: 'wood', full: 2, give: 4, regrow: 24 }, bush: { res: 'food', full: 2, give: 4, regrow: 20 }, rock: { res: 'stone', full: 4, give: 4, regrow: 10 }, gold: { res: 'gold', full: 4, give: 3, regrow: 10 }, crop: { res: 'food', full: 2, give: 3, regrow: 12 },
};
export function addNode(g: Game, kind: NodeKind, x: number, z: number, site?: string, s = 1, grow = 1) {
  const k = KINDS[kind];
  g.nodes.push({ kind, ...k, hp: k.full, x, z, shake: 0, grow, s, ry: rnd(0, 6.3), site, by: null });
}
/** Bosque dentro da vila, no canto perto da serraria. */
const inGrove = (x: number, z: number, H: number) => x < -12.6 && z > 6.2 && x > -H + 1.4 && z < H - 1.4 && !(z > H - 5 && x > -7);
function open(g: Game, x: number, z: number) {
  const H = g.H, ax = Math.abs(x), az = Math.abs(z), m = Math.max(ax, az), walls = g.era > 0;
  if (m < H + 0.9) return !(walls && inGrove(x, z, H)); // dentro da vila
  if (walls && m < H + 6) return true; // campo de batalha em volta da muralha
  if (!walls && m < H + 6 && Math.min(ax, az) < 6) return true;
  if (Math.min(ax, az) < 3.4) return true; // estradas
  if (CAMPS.some(c => Math.hypot(x - SIDE[c.side].dx * c.d, z - SIDE[c.side].dz * c.d) < 10)) return true;
  return Math.hypot(x, z + FORT.d) < 14;
}
export function plantForest(g: Game) {
  for (let gx = -MAP.x; gx <= MAP.x; gx += 2.2) for (let gz = -MAP.n; gz <= MAP.s; gz += 2.2) {
    const x = gx + rnd(-0.55, 0.55), z = gz + rnd(-0.55, 0.55);
    if (!open(g, x, z)) addNode(g, 'tree', x, z, undefined, rnd(0.88, 1.16));
  }
  for (const [x, z] of [[-7.4, 12.9], [-5, 13.9], [-3, 12.8], [-6.6, 15.4], [-3.6, 15.8]]) addNode(g, 'bush', x, z);
}
/** Derruba as árvores por onde a vila cresceu. */
export function clearForest(g: Game) {
  g.nodes = g.nodes.filter(n => n.kind !== 'tree' || !open(g, n.x, n.z));
  for (const b of g.structs) if (b.b && !b.foe) g.nodes = g.nodes.filter(n => n.kind !== 'tree' || dist(n, b) > b.r + 1.4);
}
const ROCKS: Spot[] = [[-12.5, -8.8], [-12.3, -6.5], [-14.7, -5.5], [-16.6, -5.6], [-12.9, -4.9]];
/** Abre pedra, ouro e plantações conforme a vila cresce. */
export function openNodes(g: Game) {
  const has = (k: NodeKind, site?: string) => g.nodes.some(n => n.kind === k && n.site === site);
  if (g.era >= 1 && !has('rock', 'quarry')) for (const [x, z] of ROCKS) addNode(g, 'rock', x, z, 'quarry', rnd(0.9, 1.05), g.time ? -rnd(0, 0.05) : 1);
  if (g.has('mine') && !has('gold', 'mine')) for (const [x, z] of ROCKS) addNode(g, 'gold', -x, z, 'mine', rnd(0.9, 1.05), g.time ? -rnd(0, 0.05) : 1);
  for (const id of ['farm1', 'farm2']) if (g.has(id) && !has('crop', id)) {
    const [x, z] = build(id).at;
    for (let i = 0; i < 12; i++) addNode(g, 'crop', x - 2.3 + (i % 4) * 1.5, z - 1.5 + Math.floor(i / 4) * 1.5, id, rnd(0.9, 1.1), g.time ? 0.1 : 1);
  }
}
/** Um golpe em uma fonte. Devolve verdadeiro quando ela foi colhida. */
export function strikeNode(g: Game, n: Node) {
  n.hp--; n.shake = 1; n.ry += n.kind === 'crop' ? 0.4 : 0;
  const near = dist(n, g.leader) < 14;
  const c = n.kind === 'tree' ? [...g.biome.leaf, '#c98450'] : n.kind === 'bush' ? ['#e0263c', '#5cc34f'] : n.kind === 'crop' ? ['#f2b62c', '#ffe06a'] : n.kind === 'rock' ? ['#c6cad8', '#8a8fa4'] : ['#ffb81f', '#ffe873', '#b09a78'];
  if (near) { sfx(n.kind === 'rock' || n.kind === 'gold' ? 'mine' : 'chop', 70); burst(g, n.x, n.kind === 'crop' ? 0.5 : 1, n.z, 4, c, 4, 0.2); }
  if (n.hp > 0) return false;
  n.hp = n.full; n.grow = -1;
  if (near) burst(g, n.x, n.kind === 'tree' ? 1.4 : 0.7, n.z, 7, c, 5, 0.32);
  return true;
}
export function stepTerrain(g: Game, dt: number) {
  for (const n of g.nodes) {
    if (n.shake > 0.01) n.shake *= Math.exp(-9 * dt);
    if (n.grow < 1) {
      const slow = n.kind === 'tree' ? g.biome.regrow : n.kind === 'crop' ? g.biome.farm : 1;
      n.grow += n.grow < 0 ? (dt / n.regrow) * slow : dt * 2.5;
      if (n.kind !== 'crop' && n.grow >= 0 && n.grow < 0.1 && dist(n, g.leader) < 1.7) n.grow = -0.03;
    }
  }
  const p = g.leader;
  // caça: alguns cervos pastam na beira da floresta
  if ((g.deerCd -= dt) <= 0) {
    g.deerCd = 9;
    if (g.deer.length < 4 && !(g.teach && !g.teach.deer)) {
      const k = Math.random() < 0.5 ? 1 : -1, a = rnd(g.H + 3, g.H + 6), b = rnd(7, g.H) * (Math.random() < 0.5 ? -1 : 1), [x, z] = Math.random() < 0.5 ? [a * k, b] : [b, a * k];
      if (dist({ x, z }, p) > 9) g.deer.push({ x, z, hp: 5, ry: rnd(0, 6), walk: 0, dead: 0, scare: 0, tx: x, tz: z, rest: rnd(1, 4) });
    }
  }
  for (let i = g.deer.length - 1; i >= 0; i--) {
    const d = g.deer[i];
    if (d.dead) { if ((d.dead += dt * 2) > 1) g.deer.splice(i, 1); continue; }
    d.scare -= dt; d.rest -= dt;
    if (!p.dead && dist(d, p) < 3.4 && d.scare < 0.4) { d.scare = 1.5; const a = Math.atan2(d.x - p.x, d.z - p.z) + rnd(-0.9, 0.9); d.tx = d.x + Math.sin(a) * 7; d.tz = d.z + Math.cos(a) * 7; }
    else if (d.scare < 0 && d.rest < 0) { d.rest = rnd(3, 7); d.tx = d.x + rnd(-4, 4); d.tz = d.z + rnd(-4, 4); }
    d.tx = clamp(d.tx, -40, 40); d.tz = clamp(d.tz, -40, 40);
    const m = g.H + 1.6; if (Math.max(Math.abs(d.tx), Math.abs(d.tz)) < m) { if (Math.abs(d.x) > Math.abs(d.z)) d.tx = Math.sign(d.x) * (m + 1); else d.tz = Math.sign(d.z) * (m + 1); } // não entra na vila
    const dx = d.tx - d.x, dz = d.tz - d.z, l = Math.hypot(dx, dz);
    if (l > 0.3) { const v = (d.scare > 0 ? 5.6 : 1.3) * dt; d.x += (dx / l) * v; d.z += (dz / l) * v; d.walk += v * 2.6; d.ry = turn(d.ry, Math.atan2(dx, dz), dt * 8); }
  }
}
export function killDeer(g: Game, d: Vec & { dead: number }) { d.dead = 0.01; drops(g, 'food', d.x, d.z, 10); burst(g, d.x, 0.9, d.z, 10, ['#fff', '#d99a5c'], 4, 0.4); }
