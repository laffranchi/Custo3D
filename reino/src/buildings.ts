import * as THREE from 'three';
import * as A from './models';
import { buildingGeo, campGeo, doorGeo, fortGeo, gateGeo, towerGeo, wallGeo } from './models-buildings';
import { solid } from './models';
import { BAG, BUILDS, CAMPS, CENTER_HP, ECO, ERAS, ERA_PAD, FORT, HALF, RES, SIDE, SIDES, SITES, SMITH_MAX, SMITH_STEP, TOWERS, TRAIN, UNITS, VILLAGER_COST, VILLAGER_PAD, WAR, WALL_HP, build, smithCost, type Build, type Cost, type Res, type Side } from './config';
import type { Game } from './game';
import { burst, fly, pop3, say } from './effects';
import { buzz, sfx } from './audio';
import { banner } from './ui';
import { images } from './icons';
import { buildFloor, clearForest, openNodes, slab } from './terrain';
import { clamp, depth, dist, sideOf, sidePoint, along, type Pad, type PadKind, type Struct, type Vec } from './state';
import { addVillager, backPos, spend } from './economy';
import { addSoldier, retune, rebuildLooks } from './units';

// Placas, construções, muralhas, portões e a passagem de era.
export const GATE = 1.9;
const charred = A.toon.clone(); charred.color.set('#6a6272');

// ---------- o que existe na vila ----------
export const towerSpot = (i: number, H: number) => sidePoint(TOWERS[i][0], TOWERS[i][1], -1.75, H);
export const spotOf = (g: Game, b: Build): Vec => b.tower !== undefined ? towerSpot(b.tower, g.H) : { x: b.at[0], z: b.at[1] };
const geoOf = (g: Game, b: Build) => b.kind === 'tower' ? towerGeo(g.era) : b.kind === 'farm' ? A.fieldGeo(6, 4.9) : buildingGeo(b.kind, g.era, Number(b.id.slice(-1)) || 0);
const hpOf = (g: Game, b: Build) => b.kind === 'center' ? CENTER_HP[g.era] : Math.round(b.hp * (1 + 0.4 * g.era));
export function addStruct(g: Game, b: Build, ruin = false) {
  const { x, z } = spotOf(g, b), root = new THREE.Group(), max = hpOf(g, b);
  root.position.set(x, 0, z); g.scene.add(root);
  const s: Struct = { id: b.id, kind: b.kind, b, foe: false, x, z, r: b.r, hp: ruin ? 0 : max, max, root, mesh: null, ruin, fix: 0, flash: 0, cd: 1, camp: -1, calm: 9 };
  g.structs.push(s); dress(g, s);
  return s;
}
/** Veste a construção com o visual da era atual. */
function dress(g: Game, s: Struct) {
  if (s.mesh) { s.root.remove(s.mesh); s.mesh.traverse(o => (o as THREE.Mesh).geometry?.dispose()); }
  s.mesh = s.ruin ? solid(A.rubbleGeo(Math.max(1.5, s.r * 0.9)), 0.045, charred) : solid(geoOf(g, s.b!), s.kind === 'farm' ? 0.03 : 0.05);
  if (!s.ruin && s.kind !== 'farm') { s.mesh.material = A.toon.clone(); }
  s.root.add(s.mesh);
}
export function ruinStruct(g: Game, s: Struct) {
  s.ruin = true; s.hp = 0; s.fix = 0; dress(g, s); g.lostBuilding = true;
  burst(g, s.x, 1, s.z, 30, ['#3a3440', '#8a8fa4', '#ff8a1f', '#fff'], 7, 0.5); g.shake = Math.max(g.shake, 0.9); sfx('crash'); buzz(90);
  banner(`${s.b!.name}: destruição!`, 'Fique perto com madeira para reconstruir');
  refreshPads(g);
}
function raise(g: Game, s: Struct) {
  s.ruin = false; s.hp = s.max; dress(g, s); pop3(g, s.root); burst(g, s.x, 1.5, s.z, 24, ['#ffd23e', '#fff'], 6); sfx('build'); say(g, 'Reconstruído!', s.x, 3.4, s.z, true); refreshPads(g);
}
/** Acampamentos e a fortaleza rival. */
export function addFoeStructs(g: Game, camps: number[], fort: number) {
  CAMPS.forEach((c, i) => { if (camps[i] > 0) foeStruct(g, 'camp', i, SIDE[c.side].dx * c.d, SIDE[c.side].dz * c.d, 2.3, c.hp * (1 + 0.2 * (g.level - 1)), camps[i], campGeo(), c.side); });
  if (fort > 0) foeStruct(g, 'fort', 9, 0, -FORT.d, 5.4, FORT.hp * (1 + 0.2 * (g.level - 1)), fort, fortGeo(), 'n');
}
function foeStruct(g: Game, kind: 'camp' | 'fort', i: number, x: number, z: number, r: number, max: number, k: number, geo: THREE.BufferGeometry, side: Side) {
  const root = new THREE.Group(), mesh = solid(geo, 0.055); mesh.material = A.toon.clone();
  root.position.set(x, 0, z); mesh.rotation.y = side === 'n' ? 0 : side === 's' ? 0.6 : side === 'e' ? -0.4 : 0.9;
  root.add(mesh, slab(r * 5, r * 4.4, '#6d5a50', 0, 0, 0.016, 2)); g.scene.add(root);
  g.structs.push({ id: kind + i, kind, b: null, foe: true, x, z, r, hp: max * k, max, root, mesh, ruin: false, fix: 0, flash: 0, cd: 1, camp: i, calm: 9 });
}

// ---------- muralha ----------
export function buildWalls(g: Game, pop = false) {
  const H = g.H, lvl = g.wallLevel;
  for (const w of g.walls) {
    w.root.traverse(o => (o as THREE.Mesh).geometry?.dispose()); w.root.clear(); w.mesh = null; w.doors = [];
    if (!lvl) continue;
    const { dx, dz } = SIDE[w.k];
    w.root.position.set(dx * H, 0, dz * H); w.root.rotation.y = dx ? dx * Math.PI / 2 : dz > 0 ? 0 : Math.PI;
    w.mesh = solid(wallGeo(H, lvl, GATE)); w.mesh.material = A.toon.clone();
    const gate = solid(gateGeo(lvl, GATE)); w.root.add(w.mesh, gate);
    for (const k of [1, -1]) { const d = solid(doorGeo(GATE, lvl), 0.03); d.position.set(-k * GATE, 0, 0); d.scale.x = k; const h = new THREE.Group(); h.position.copy(d.position); d.position.set(0, 0, 0); d.rotation.y = k < 0 ? Math.PI : 0; d.scale.x = 1; h.add(d); w.root.add(h); w.doors.push(h); }
    if (pop) { pop3(g, w.root, 0.1 * SIDES.indexOf(w.k)); for (let a = -H; a <= H; a += 2) { const q = sidePoint(w.k, a, 0, H); burst(g, q.x, 0.5, q.z, 2, ['#fff', '#f3cd8c'], 5, 0.4); } }
  }
}
export const wallMax = (g: Game) => WALL_HP[g.wallLevel];
/** Existe um muro de pé entre os dois pontos? */
export function blocked(g: Game, a: Vec, b: Vec) {
  if (!g.wallLevel) return false;
  const ia = inside(g, a), ib = inside(g, b);
  return ia !== ib && !g.wall(sideOf(ia ? b : a)).broken;
}
export const inside = (g: Game, p: Vec) => Math.abs(p.x) < g.H && Math.abs(p.z) < g.H;
/** Segura quem tenta atravessar o muro. Gente da vila passa pelo portão. */
export function wallBlock(g: Game, p: Vec, r: number, own: boolean) {
  if (!g.wallLevel) return;
  const H = g.H, w = r + 0.3;
  for (const s of g.walls) {
    if (s.broken) continue;
    const d = depth(p, s.k, H), a = Math.abs(along(p, s.k));
    if (Math.abs(d) > w || a > H + 0.4 || (own && a < GATE - 0.25)) continue;
    const t = (d < 0 ? -w : w) - d; p.x += SIDE[s.k].dx * t; p.z += SIDE[s.k].dz * t;
  }
}
/** Próximo ponto do caminho: pelos portões para entrar e sair, contornando a muralha do lado de fora. */
export function path(g: Game, p: Vec, t: Vec): Vec {
  if (!g.wallLevel) return t;
  const H = g.H, a = inside(g, p), b = inside(g, t);
  if (a && b) return t;
  if (a !== b) {
    const s = sideOf(a ? t : p), d = depth(p, s, H), mid = Math.abs(along(p, s)) < 1.2;
    if (g.wall(s).broken) return t;
    if (a) return mid && d > -2.8 ? sidePoint(s, 0, 2.4, H) : sidePoint(s, 0, -2, H);
    return mid && d < 3 ? sidePoint(s, 0, -2.6, H) : d > 7 || Math.abs(along(p, s)) < H ? sidePoint(s, 0, 2.3, H) : t;
  }
  const s = sideOf(p), e = sideOf(t), d = depth(p, s, H);
  if (s === e) return depth(t, s, H) > 7 && d < 6 && Math.abs(along(p, s)) > 4 ? sidePoint(s, 0, 4.5, H) : t;
  if (d > 7) return sidePoint(s, 0, 4.5, H);
  const S = SIDE[s], E = SIDE[e], opp = S.dx === -E.dx && S.dz === -E.dz, k = Math.sign(along(p, s)) || 1;
  const nx = opp ? (S.dx ? 0 : k) : E.dx, nz = opp ? (S.dx ? k : 0) : E.dz; // próximo lado a dobrar
  return { x: nx * (H + 3.4) + S.dx * (H + 1.8), z: nz * (H + 3.4) + S.dz * (H + 1.8) };
}
export function stepWalls(g: Game, dt: number) {
  const p = g.leader, res: Res = g.wallLevel > 1 ? 'stone' : 'wood';
  for (const w of g.walls) {
    w.calm += dt; w.flash = Math.max(0, w.flash - dt * 5);
    if (!w.mesh) continue;
    if (!g.fight && w.calm > 3 && w.hp < 1) w.hp = Math.min(1, w.hp + dt * 0.03);
    // líder por perto com material: conserto rápido
    if (w.hp < 0.97 && !p.dead && depth(p, w.k, g.H) > -3 && depth(p, w.k, g.H) < 3 && Math.abs(along(p, w.k)) < g.H && (p.drop -= dt) <= 0) {
      p.drop = 0.09;
      if (spend(g, { [res]: 1 })) { const q = sidePoint(w.k, clamp(along(p, w.k) + (Math.random() - 0.5) * 4, -g.H, g.H), 0, g.H); fly(g, res, [p.x, 1.4, p.z], () => [q.x, 0.9, q.z], () => { w.hp = Math.min(1, w.hp + 14 / wallMax(g)); sfx('chop'); }, 0.25); }
    }
    if (w.broken && w.hp >= 0.3) { w.broken = false; sfx('build'); const q = sidePoint(w.k, 0, 0, g.H); burst(g, q.x, 1, q.z, 20, ['#fff', '#c9764c'], 6); }
    // portão abre para quem é da casa
    const c = sidePoint(w.k, 0, 0, g.H), want = (!p.dead && dist(p, c) < 3.2) || g.units.some(u => !u.foe && !u.dead && Math.abs(u.x - c.x) < 3 && Math.abs(u.z - c.z) < 3) || g.villagers.some(v => !v.hidden && dist(v, c) < 2.6) ? 1 : 0;
    w.open += (want - w.open) * Math.min(1, dt * 9);
  }
  // reparo de construções: o líder carrega a madeira; sem luta, os danos leves somem sozinhos
  for (const s of g.structs) {
    s.flash = Math.max(0, s.flash - dt * 6); s.calm += dt;
    if (s.foe || s.kind === 'farm') continue;
    if (!g.fight && !s.ruin && s.hp < s.max && s.calm > 4) s.hp = Math.min(s.max, s.hp + s.max * 0.025 * dt);
    if (!s.ruin || p.dead || dist(s, p) > s.r + 1.9 || (p.drop -= dt) > 0) continue;
    p.drop = 0.09;
    if (spend(g, { wood: 1 })) { fly(g, 'wood', [p.x, 1.4, p.z], () => [s.x, 0.8, s.z], undefined, 0.25); sfx('chop'); if (++s.fix >= 16) raise(g, s); }
  }
}

// ---------- placas ----------
interface PadSpec { key: string; kind: PadKind; id: string; name: string; icon: string; cost: Cost; at: Vec }
function openPads(g: Game): PadSpec[] {
  const l: PadSpec[] = [], at = (s: readonly number[]): Vec => ({ x: s[0], z: s[1] }), t = g.teach;
  const pad = (b: Build) => l.push({ key: 'b-' + b.id, kind: 'build', id: b.id, name: b.name, icon: b.kind, cost: b.cost, at: b.tower !== undefined ? spotOf(g, b) : at(b.pad) });
  if (t) { for (const b of BUILDS) if (b.id === t.pad && !g.has(b.id)) pad(b); }
  else if (!g.has('center')) pad(ECO[0]);
  else for (const track of [ECO, WAR]) { const b = track.find(o => !g.has(o.id)); if (b && b.era <= g.era && (b.after ?? []).every(g.has)) pad(b); }
  if (!g.has('center')) return l;
  if ((!t && g.has('farm1')) || t?.pad === 'villager') l.push({ key: 'villager', kind: 'villager', id: 'villager', name: 'Novo aldeão', icon: 'villager', cost: VILLAGER_COST, at: at(VILLAGER_PAD) });
  const e = ERAS[g.era + 1];
  if (e && (t ? t.pad === 'era' : e.need.every(g.has))) l.push({ key: 'era' + (g.era + 1), kind: 'era', id: 'era', name: 'Era: ' + e.name, icon: 'era', cost: t ? { food: 20, wood: 20 } : e.cost, at: at(ERA_PAD) });
  const live = (id: string) => g.structs.some(s => s.id === id && !s.ruin);
  for (const r of TRAIN) if (live(r.at) && g.era >= r.era && (!t || t.pad === r.unit)) l.push({ key: 't-' + r.unit, kind: 'train', id: r.unit, name: UNITS[r.unit].name, icon: UNITS[r.unit].icon, cost: r.cost, at: at(r.pad) });
  for (const id of Object.keys(SITES)) if (live(id) && (!t || t.pad === 'work')) { const b = build(id); l.push({ key: 'w-' + id, kind: 'work', id, name: b.name, icon: b.kind, cost: {}, at: at(b.pad) }); }
  if (live('market') && !t) l.push({ key: 'market', kind: 'market', id: 'market', name: 'Mercado', icon: 'market', cost: {}, at: at(build('market').pad) });
  if (live('smith') && g.smith < SMITH_MAX[g.era]) l.push({ key: 's-' + g.smith, kind: 'smith', id: 'smith', name: g.smith % 2 ? 'Armaduras melhores' : 'Armas melhores', icon: g.smith % 2 ? 'defend' : 'anvil', cost: smithCost(g.smith), at: at(build('smith').pad) });
  return l;
}
export function refreshPads(g: Game) {
  const open = openPads(g);
  for (const p of [...g.pads]) { const o = open.find(q => q.key === p.key); if (!o || o.at.x !== p.x || o.at.z !== p.z) dropPad(g, p); }
  for (const o of open) if (!g.pads.some(p => p.key === o.key)) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const group = new THREE.Group(); group.position.set(o.at.x, 0.06, o.at.z);
    const tone = o.kind === 'build' ? '#6f6a55' : o.kind === 'era' ? '#a8741a' : o.kind === 'work' || o.kind === 'market' ? '#3d7a4c' : '#3f5f95';
    const fill = slab(2.36, 2.36, o.kind === 'era' ? '#ffc52e' : '#2fa8f0', 0, 0, 0.02, 0.28);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    face.rotation.x = -Math.PI / 2; face.position.y = 0.03;
    group.add(slab(2.6, 2.6, '#ffffff', 0, 0, 0, 0.35), slab(2.36, 2.36, tone, 0, 0, 0.01, 0.28), fill, face);
    const b = o.kind === 'build' ? build(o.id) : null;
    if (b && b.r && b.tower === undefined && b.kind !== 'house' && b.kind !== 'center') { const lot = solid(A.lotGeo(b.r * 0.85), 0.03); lot.position.set(b.at[0] - o.at.x, -0.04, b.at[1] - o.at.z); group.add(lot); }
    group.scale.setScalar(0.01); g.scene.add(group);
    g.pads.push({ ...o, paid: g.paid[o.key] ??= {}, x: o.at.x, z: o.at.z, group, fill, canvas, tex, shown: '', pop: 0, dwell: 0, zoom: 1 });
  }
}
function dropPad(g: Game, p: Pad) {
  g.scene.remove(p.group); p.tex.dispose(); g.pads.splice(g.pads.indexOf(p), 1);
}
export const left = (p: Pad): Cost => Object.fromEntries(RES.map(r => [r, (p.cost[r] ?? 0) - (p.paid[r] ?? 0)]).filter(([, n]) => (n as number) > 0));
export function drawPad(g: Game, p: Pad) {
  const rest = left(p), full = p.kind === 'train' || p.kind === 'villager' ? g.pop >= g.popMax : false;
  const site = p.kind === 'work' ? `${g.villagers.filter(v => v.job === p.id).length}/${SITES[p.id].slots}` : '';
  const list = RES.filter(r => rest[r]), key = site + full + list.map(r => rest[r]).join();
  if (p.shown === key) return;
  p.shown = key;
  const q = p.canvas.getContext('2d')!; q.clearRect(0, 0, 256, 256);
  const lines: [string, string][] = full ? [['pop', 'cheio']] : site ? [['villager', site]] : list.map(r => [r, String(rest[r])]);
  const wide = lines.length > 2, size = lines.length > 1 ? 50 : 68, big = lines.length > 1 ? 138 : 152;
  q.drawImage(images[p.icon], 128 - big / 2, lines.length ? 8 : 50, big, big);
  q.font = `${size}px "Lilita One", sans-serif`; q.textAlign = 'left'; q.textBaseline = 'middle'; q.lineJoin = 'round'; q.lineWidth = 11; q.strokeStyle = '#2b2430'; q.fillStyle = '#fff';
  const ic = size * 0.84, widths = lines.map(([, t]) => ic + 4 + q.measureText(t).width), row = widths.reduce((a, b) => a + b, 0) + (lines.length - 1) * 12;
  const fits = Math.min(1, 236 / row); q.save(); q.translate(128, wide ? 204 : 200); q.scale(fits, fits);
  let x = -row / 2;
  lines.forEach(([i, t], n) => { q.drawImage(images[i], x, -ic / 2, ic, ic); q.strokeText(t, x + ic + 4, 2); q.fillText(t, x + ic + 4, 2); x += widths[n] + 12; });
  q.restore(); p.tex.needsUpdate = true;
  const total = RES.reduce((a, r) => a + (p.cost[r] ?? 0), 0), due = RES.reduce((a, r) => a + (rest[r] ?? 0), 0), k = total ? 1 - due / total : 0;
  p.fill.scale.y = Math.max(0.001, k); p.fill.position.z = 1.18 * (1 - k); p.fill.visible = k > 0;
}
export const canPay = (g: Game, c: Cost) => RES.every(r => (c[r] ?? 0) <= g.stock[r] + g.carry[r]);
export const ready = (g: Game, p: Pad) => p.kind !== 'work' && p.kind !== 'market' && canPay(g, left(p)) && !((p.kind === 'train' || p.kind === 'villager') && g.pop >= g.popMax);
export function stepPads(g: Game, dt: number) {
  const p = g.leader;
  for (const q of g.pads) {
    const ok = q.pop >= 1; q.pop = Math.min(1, q.pop + dt * 3);
    const dx = Math.abs(p.x - q.x), dz = Math.abs(p.z - q.z), on = !p.dead && dx < 1.35 && dz < 1.35, service = q.kind !== 'build' && q.kind !== 'era';
    // placas de serviço encolhem de longe: a tela fica limpa
    q.zoom += ((service && Math.max(dx, dz) > 6.5 ? 0.62 : 1) - q.zoom) * Math.min(1, dt * 7);
    q.group.scale.setScalar(Math.max(0.01, q.pop) * q.zoom * (on ? 1.06 : !service && ready(g, q) ? 1.06 + 0.09 * Math.sin(g.time * 7) : 1));
    q.dwell = on ? q.dwell + dt : 0;
    if (!ok || !on || q.dwell < 0.55 || q.kind === 'work' || q.kind === 'market') continue;
    const rest = left(q);
    if (service && !ready(g, q)) continue;
    let paid = false;
    for (const r of RES) if (rest[r]) {
      const n = Math.min(rest[r]!, g.carry[r] + g.stock[r], Math.max(1, Math.ceil((q.cost[r]! * dt) / 0.9)));
      if (n <= 0) continue;
      const from = g.carry[r] > 0 ? backPos(g, r, Math.min(g.carry[r], 20)) : [p.x, 1.4, p.z] as [number, number, number];
      spend(g, { [r]: n }); q.paid[r] = (q.paid[r] ?? 0) + n; paid = true;
      if (Math.random() < 0.5) fly(g, r, from, () => [q.x, 0.2, q.z], undefined, 0.25);
    }
    if (paid) sfx('drop', 60);
    if (!RES.some(r => left(q)[r])) { complete(g, q); return; }
  }
}
function complete(g: Game, q: Pad) {
  delete g.paid[q.key];
  buzz(30);
  if (q.kind === 'train') { q.paid = g.paid[q.key] = {}; q.dwell = 0.3; addSoldier(g, q.id as never, q.x, q.z); sfx('train'); burst(g, q.x, 0.8, q.z, 10, ['#ffd23e', '#fff'], 5); return; }
  if (q.kind === 'villager') { q.paid = g.paid[q.key] = {}; q.dwell = 0.3; addVillager(g); sfx('train'); burst(g, q.x, 0.8, q.z, 10, ['#ffd23e', '#fff'], 5); return; }
  if (q.kind === 'smith') { g.smith++; retune(g); sfx('build'); say(g, q.name + '!', q.x, 3.2, q.z, true); for (const u of g.units) if (!u.foe) burst(g, u.x, 1.4, u.z, 5, ['#ffd23e', '#fff'], 4); refreshPads(g); return; }
  if (q.kind === 'era') { advance(g); return; }
  raiseNew(g, build(q.id));
}
/** Uma construção nova fica pronta. */
function raiseNew(g: Game, b: Build) {
  const { x, z } = spotOf(g, b); g.owned.add(b.id); g.shake = Math.max(g.shake, 0.4); sfx('build');
  burst(g, x, 0.6, z, 26, ['#ffd23e', '#fff', '#ff8a1f'], 7); say(g, b.name + '!', x, 3.6, z, true);
  if (b.kind === 'wall') { for (const w of g.walls) { w.hp = 1; w.broken = false; } buildWalls(g, true); buildFloor(g); g.shake = 0.9; }
  else { pop3(g, addStruct(g, b).root); g.nodes = g.nodes.filter(n => n.kind === 'crop' || n.site || dist(n, { x, z }) > b.r + 1.3); }
  if (b.kind === 'center') { buildFloor(g); g.floorG.children.forEach((c, i) => pop3(g, c, i * 0.05)); addVillager(g); addVillager(g); g.onFounded(); }
  openNodes(g); refreshPads(g);
}
/** Passagem de era: a câmera se afasta e a vila inteira renasce, prédio por prédio. */
export function advance(g: Game) {
  g.era++; g.cine = 4.4; sfx('era'); buzz(250); g.shake = 1.4;
  const grew = HALF[g.era] !== HALF[g.era - 1];
  for (const w of g.walls) { w.hp = 1; w.broken = false; }
  const own = g.structs.filter(s => !s.foe).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  own.forEach((s, i) => {
    const q = spotOf(g, s.b!); s.x = q.x; s.z = q.z; s.root.position.set(q.x, 0, q.z); s.max = hpOf(g, s.b!); if (!s.ruin) s.hp = s.max;
    dress(g, s); pop3(g, s.root, 0.5 + i * 0.13); burst(g, s.x, 1.4, s.z, 12, ['#ffd23e', '#fff', '#2f6fd0'], 7, 0.35);
  });
  buildWalls(g, true); buildFloor(g); clearForest(g); openNodes(g); rebuildLooks(g); retune(g);
  g.leader.max = leaderHp(g.era); g.leader.hp = g.leader.max; refreshPads(g);
  g.onEra(g.era, grew);
}
export const leaderHp = (e: number) => [110, 150, 200, 260][e];
export const bag = (g: Game) => BAG[g.era];
export const smithArms = (g: Game) => 1 + SMITH_STEP * Math.ceil(g.smith / 2);
export const smithArmor = (g: Game) => 1 + SMITH_STEP * Math.floor(g.smith / 2);
