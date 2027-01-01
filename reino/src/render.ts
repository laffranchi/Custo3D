import * as THREE from 'three';
import * as A from './models';
import { Pool, toon } from './models';
import { horseLegGeo } from './models-units';
import { RES, UNITS, type Res } from './config';
import type { Game } from './game';
import { backPos } from './economy';
import { drawPad, path } from './buildings';
import { goal } from './guide';
import { drawUi } from './hud';
import { REACH } from './leader';
import { clamp, dist, sidePoint, type Unit } from './state';

// Câmera e desenho: tudo que se repete vai em lotes, um por tipo de objeto.
const CAM = new THREE.Vector3(1, 1.32, 1).normalize(), R2 = Math.SQRT1_2;
export function makePools(g: Game) {
  const s = g.scene, over = (c: string) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true }), bar = new THREE.PlaneGeometry(1, 1);
  const item = (geo: THREE.BufferGeometry) => new Pool(s, geo, 260, { outline: 0.03 });
  const p = {
    food: item(A.foodGeo()), wood: item(A.logGeo()), stone: item(A.stoneItemGeo()), gold: item(A.goldItemGeo()),
    tree: new Pool(s, A.treeGeo(g.biome.tree), 700, { outline: 0.05, tint: true }), stump: new Pool(s, A.stumpGeo(), 300),
    bush: new Pool(s, A.bushGeo(g.biome.tree === 'snow'), 12), berries: new Pool(s, A.berriesGeo(), 12, { outline: 0.02 }), rock: new Pool(s, A.rockGeo(false), 12), ore: new Pool(s, A.rockGeo(true), 12), crop: new Pool(s, A.cropGeo(), 30, { outline: 0.02 }),
    deer: new Pool(s, A.deerGeo(), 8), leg: new Pool(s, horseLegGeo(), 200, { outline: 0.03 }), foot: new Pool(s, A.smallLegGeo(), 260, { outline: 0.03 }),
    spearW: new Pool(s, A.spearGeo(), 90, { outline: 0.03 }), swordW: new Pool(s, A.swordGeo(), 90, { outline: 0.03 }), bowW: new Pool(s, A.bowGeo(), 90, { outline: 0.03 }), axeW: new Pool(s, A.axeGeo(), 40, { outline: 0.03 }), pickW: new Pool(s, A.pickGeo(), 20, { outline: 0.03 }),
    arrow: new Pool(s, A.boltGeo(), 90, { outline: 0.03 }), ball: new Pool(s, A.shotGeo(), 20, { outline: 0.03 }),
    chip: new Pool(s, new THREE.IcosahedronGeometry(0.5, 0), 500, { outline: 0, mat: new THREE.MeshBasicMaterial({ color: '#fff' }), shadow: false, tint: true }),
    barBg: new Pool(s, bar, 120, { outline: 0, mat: over('#2b2430'), shadow: false }), bar: new Pool(s, bar.clone().translate(0.5, 0, 0), 120, { outline: 0, mat: over('#fff'), shadow: false, tint: true }),
  };
  p.barBg.mesh.renderOrder = 8; p.bar.mesh.renderOrder = 9;
  const folk = [A.folkGeo('#3c9a8c', 'palha', '#f3d27a'), A.folkGeo('#8d5bb0', 'capuz', '#6f4394'), A.folkGeo('#d9823b', 'palha', '#e9bf62'), A.folkGeo('#5f8f3a', 'capuz', '#a5633c')].map(q => new Pool(s, q, 14));
  return { ...p, folk };
}
const V = new THREE.Vector3(), M4 = new THREE.Matrix4(), RIGHT = new THREE.Vector3(), SC = new THREE.Vector3(), COL = new THREE.Color();
export function toScreen(g: Game, x: number, y: number, z: number): [number, number] {
  V.set(x, y, z).project(g.camera); return [((V.x + 1) / 2) * g.view.w, ((1 - V.y) / 2) * g.view.h];
}
const seen = (g: Game, x: number, z: number, m = 3) => {
  const dx = x - g.focus.x, dz = z - g.focus.z, k = g.zoom;
  return Math.abs((dx - dz) * R2) < g.view.hw * k + m && Math.abs((dx + dz) * R2) * CAM.y < g.view.hh * k + m + 1.5;
};
function bar(g: Game, x: number, y: number, z: number, k: number, w: number, c: string) {
  const q = g.camera.quaternion, { bar: b, barBg: bg } = g.pools; if (b.n >= 120) return;
  RIGHT.set(1, 0, 0).applyQuaternion(q);
  bg.mesh.setMatrixAt(bg.n++, M4.compose(V.set(x, y, z), q, SC.set(w + 0.14, 0.32, 1)));
  b.mesh.setMatrixAt(b.n, M4.compose(V.set(x, y, z).addScaledVector(RIGHT, -w / 2), q, SC.set(w * clamp(k, 0.01, 1), 0.19, 1)));
  b.mesh.setColorAt(b.n++, COL.set(c));
}
function drawUnit(g: Game, u: Unit, t: number) {
  const P = g.pools, d = UNITS[u.kind], s = d.s * 1.05, sn = Math.sin(u.ry), cs = Math.cos(u.ry), horse = u.kind === 'cav', siege = u.kind === 'ram' || u.kind === 'cata';
  const roll = u.dead ? Math.min(1, u.dead * 1.6) * 1.5 : 0, k = s * (u.dead > 0.6 ? Math.max(0.01, (1 - u.dead) / 0.4) : 1), w = Math.sin(u.walk), mv = 1, hit = u.swing > 0 ? Math.sin(Math.min(1, u.swing) * Math.PI) : 0;
  const L = u.kind === 'archer' || u.kind === 'cata' ? -0.08 : 0.3, x = u.x + sn * hit * L, z = u.z + cs * hit * L, y = roll * 0.4 + (siege ? 0 : Math.abs(Math.cos(u.walk)) * (horse ? 0.12 : 0.07) * mv) + (horse ? 0.02 : 0);
  const body = g.looks[(u.foe ? 'x' : 'o') + u.kind]; if (!body) return;
  body.add(x, y, z, u.ry, k, siege ? (u.kind === 'cata' ? -hit * 0.25 : hit * 0.05) : hit * 0.12, roll); const f = u.flash * 1.6; body.tint(1 + f, 1 + f, 1 + f);
  if (u.dead) return;
  if (horse) { for (const [lx, lz, q] of [[0.24, 0.5, 1], [-0.24, 0.5, -1], [0.24, -0.62, -1], [-0.24, -0.62, 1]]) P.leg.add(x + (cs * lx + sn * lz) * s, 0.68 * s + y * 0.5, z + (-sn * lx + cs * lz) * s, u.ry, s, w * q * 0.6); }
  else if (!siege) for (const q of [1, -1]) P.foot.add(x + cs * 0.15 * q * s, 0.48 * s, z - sn * 0.15 * q * s, u.ry, s * 1.02, w * q * 0.55);
  // arma na mão direita
  const up = horse ? 0.85 : 0, hx = x + (cs * -0.48 + sn * 0.25) * s, hz = z + (-sn * -0.48 + cs * 0.25) * s, rx = x + (cs * 0.48 + sn * 0.25) * s, rz = z + (-sn * 0.48 + cs * 0.25) * s;
  if (u.kind === 'spear' || horse) P.spearW.add(rx + sn * hit * 0.7, (1.02 + up) * s, rz + cs * hit * 0.7, u.ry, s, u.aim ? -0.06 : -1.15);
  else if (u.kind === 'archer') P.bowW.add(hx + sn * 0.25, 1.1 * s, hz + cs * 0.25, u.ry, s);
  else if (!siege) P.swordW.add(rx, 0.95 * s, rz, u.ry, s * (u.kind === 'general' ? 1.35 : u.kind === 'scout' ? 0.8 : 1), u.aim ? -0.9 + hit * 1.7 : -0.5);
  if (u.hp < u.max - 0.5 && (u.seen > 0 || u.kind === 'general')) bar(g, u.x, (horse ? 3.1 : siege ? 2.7 : 2.35) * s, u.z, u.hp / u.max, u.kind === 'general' ? 2.6 : 1.1, u.foe ? '#ff5247' : '#58d65c');
  void t;
}
export function render(g: Game, dt: number) {
  const p = g.leader, t = g.time, P = g.pools;
  // câmera: segue o líder, antecipa o movimento e se afasta na passagem de era
  const look = g.explain ? g.teach?.show?.(g) ?? (g.view.h < 560 ? [p.x, p.z] as [number, number] : undefined) : g.cine > 0 ? [0, 0] : undefined, lift = g.view.h < 560 ? 3 : 0, wide = g.cine > 0 ? 1 + 0.75 * Math.sin(Math.min(1, (4.4 - g.cine) / 1.1, g.cine / 0.9) * Math.PI / 2) : 1;
  const k = Math.min(1, dt * (look ? 4 : 6));
  g.focus.x += ((look ? look[0] + lift : p.x + p.vx * 0.16) - g.focus.x) * k; g.focus.z += ((look ? look[1] + lift : p.z + p.vz * 0.16) - g.focus.z) * k;
  g.zoom = wide; const { hw, hh } = g.view;
  Object.assign(g.camera, { left: -hw * wide, right: hw * wide, top: hh * wide, bottom: -hh * wide }); g.camera.updateProjectionMatrix();
  g.shake *= Math.exp(-6 * dt);
  g.camera.position.set(g.focus.x + Math.sin(t * 61) * g.shake * 0.25, 1 + Math.cos(t * 53) * g.shake * 0.25, g.focus.z).addScaledVector(CAM, 90);
  g.camera.lookAt(g.camera.position.clone().sub(CAM)); g.camera.updateMatrixWorld();
  const sx = Math.round(g.focus.x * 4) / 4, sz = Math.round(g.focus.z * 4) / 4;
  g.sun.position.set(sx - 9, 26, sz + 7); g.sun.target.position.set(sx, 0, sz);
  const all = [...Object.values(P).flat(), ...Object.values(g.looks)];
  for (const q of all) q.begin();

  // líder
  const run = Math.min(1, Math.hypot(p.vx, p.vz) / 5), sw = Math.sin(p.walk * 1.7) * 0.85 * run, hit = p.swing > 0 ? Math.sin(p.swing * Math.PI) : 0;
  g.hero.visible = !p.dead && (!p.safe || Math.sin(t * 24) > -0.4);
  g.hero.position.set(p.x, Math.abs(Math.cos(p.walk * 1.7)) * 0.13 * run, p.z); g.hero.rotation.set(0.12 * run + hit * 0.1, p.ry, 0, 'YXZ');
  g.hero.scale.set(1.14 + p.flash * 0.1, 1.14 - p.flash * 0.1 + Math.sin(t * 3) * 0.012, 1.14 + p.flash * 0.1);
  if (g.limbs.length) { g.limbs[0].rotation.x = sw; g.limbs[1].rotation.x = -sw; g.limbs[2].rotation.set(-sw, 0, 0.25); g.limbs[3].rotation.set(p.swing > 0 ? -2.5 + (1 - p.swing) * 2.4 : sw * 0.6 - 0.35, 0, -0.2); }
  for (const [n, o] of Object.entries(g.tools)) o.visible = n === p.tool;
  g.ring.visible = !p.dead; g.ring.position.set(p.x, 0.07, p.z); g.ring.scale.setScalar(REACH + 0.2);
  if (!p.dead) {
    for (const r of RES) {
      const n = Math.min(g.stack[r] = Math.min(g.carry[r], g.stack[r]), 30);
      for (let i = 0; i < n; i++) { const [x, y, z] = backPos(g, r, i); P[r].add(x, y + g.hero.position.y, z, p.ry + (r === 'food' ? i * 2.4 : 0), 0.8); }
    }
    if (p.hp < p.max - 1) bar(g, p.x, 3.05, p.z, p.hp / p.max, 1.6, '#58d65c');
  }
  // natureza: só o que aparece na tela
  for (const o of g.nodes) if (seen(g, o.x, o.z)) {
    const q = Math.min(1, o.grow), sq = 1 + Math.sin(o.shake * 9) * o.shake * 0.12, tilt = Math.sin(t * 38) * o.shake * 0.12;
    if (o.kind === 'tree') {
      if (o.grow <= 0.02) { P.stump.add(o.x, 0, o.z, o.ry, o.s); continue; }
      P.tree.add(o.x, 0, o.z, o.ry, o.s * q * sq, 0, tilt + Math.sin(t * 1.3 + o.x) * 0.014, o.s * q * (2 - sq)); const v = 0.93 + 0.1 * Math.sin(o.ry * 5); P.tree.tint(v, v, v);
    } else if (o.kind === 'bush') { P.bush.add(o.x, 0, o.z, o.ry, 1.25 * sq, 0, tilt); if (o.grow > 0) P.berries.add(o.x, 0, o.z, o.ry, 1.25 * q, 0, tilt); }
    else if (o.kind === 'crop') P.crop.add(o.x, 0.08, o.z, o.ry, o.s * (o.grow <= 0 ? 0.25 + 0.5 * (1 + o.grow) : 0.75 + 0.25 * q), 0, tilt + Math.sin(t * 2 + o.x * 2) * 0.05);
    else (o.kind === 'rock' ? P.rock : P.ore).add(o.x, 0, o.z, o.ry, o.s * (o.grow <= 0 ? 0.4 : 0.4 + 0.6 * q), 0, tilt * 0.6);
  }
  for (const d of g.deer) if (seen(g, d.x, d.z)) {
    const s = 0.95 * (d.dead > 0.6 ? Math.max(0.01, (1 - d.dead) / 0.4) : 1), sn = Math.sin(d.ry), cs = Math.cos(d.ry), w = Math.sin(d.walk) * 0.6;
    P.deer.add(d.x, d.dead ? 0.3 : 0, d.z, d.ry, s, 0, d.dead ? 1.5 : 0);
    if (!d.dead) for (const [lx, lz, q] of [[0.17, 0.4, 1], [-0.17, 0.4, -1], [0.17, -0.45, -1], [-0.17, -0.45, 1]]) P.leg.add(d.x + cs * lx + sn * lz, 0.68, d.z - sn * lx + cs * lz, d.ry, 0.9, w * q);
  }
  // aldeões
  for (const v of g.villagers) if (!v.hidden && seen(g, v.x, v.z, 2)) {
    const w = Math.sin(v.walk) * 0.6, sn = Math.sin(v.ry), cs = Math.cos(v.ry);
    P.folk[v.look].add(v.x, Math.abs(Math.cos(v.walk)) * 0.08, v.z, v.ry, 1);
    for (const q of [1, -1]) P.foot.add(v.x + cs * 0.15 * q, 0.48, v.z - sn * 0.15 * q, v.ry, 1, w * q);
    const a = v.t > 0 ? -1.5 + v.t * v.t * 2.2 : -0.6, hx = v.x + Math.sin(v.ry + 0.8) * 0.52, hz = v.z + Math.cos(v.ry + 0.8) * 0.52;
    if (v.job) (v.job === 'quarry' || v.job === 'mine' ? P.pickW : P.axeW).add(hx, 1.05, hz, v.ry, 0.8, a, 1.57);
    const r: Res = v.job === 'sawmill' ? 'wood' : v.job === 'quarry' ? 'stone' : v.job === 'mine' ? 'gold' : 'food';
    for (let i = 0; i < Math.min(3, v.carry / 3); i++) P[r].add(v.x - sn * 0.48, 0.95 + i * 0.24, v.z - cs * 0.48, v.ry, 0.62);
  }
  for (const u of g.units) if (seen(g, u.x, u.z, 3)) drawUnit(g, u, t);
  for (const o of g.shots) {
    const h = (o.kind === 'stone' ? 5 : 1.1) * Math.sin(o.t * Math.PI), y = o.y + (1 - o.y) * o.t + h * Math.min(1, o.dur);
    if (o.kind === 'stone') P.ball.add(o.x, y, o.z, 0, 1.25); else P.arrow.add(o.x, y, o.z, Math.atan2(o.ax - o.sx, o.az - o.sz), 1, 0.5 * (o.t - 0.5));
  }
  // construções e muralha
  for (const s of g.structs) {
    const m = s.mesh?.material as THREE.MeshToonMaterial | undefined;
    if (m && m !== toon && !s.ruin) { const f = s.flash * 0.5; m.emissive.setRGB(f, f * 0.25, f * 0.2); }
    const tall = ({ center: 4.6, castle: 7.2, tower: 4.4, camp: 5.6, fort: 9 } as Record<string, number>)[s.kind] ?? 3.9;
    if (s.ruin && !s.foe) bar(g, s.x, 2.2, s.z, s.fix / 16, 1.9, '#ffd23e');
    else if (s.hp < s.max - 1 && s.hp / s.max < 0.995 && seen(g, s.x, s.z)) bar(g, s.x, tall, s.z, s.hp / s.max, s.r > 2.5 ? 3.4 : 2, s.foe ? '#ff5247' : '#ffd23e');
  }
  for (const w of g.walls) if (w.mesh) {
    if (!g.tweens.some(q => q.o === w.root)) w.mesh.scale.y += ((w.broken ? 0.16 : 0.65 + 0.35 * w.hp) - w.mesh.scale.y) * Math.min(1, dt * 8);
    const f = w.flash * 0.3 + (w.pressed ? 0.12 + 0.1 * Math.sin(t * 9) : 0); (w.mesh.material as THREE.MeshToonMaterial).emissive.setRGB(f, 0, 0);
    w.doors.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * w.open * 1.5; d.visible = !w.broken; });
    if (w.hp < 0.97) { const q = sidePoint(w.k, clamp(w.k === 'n' || w.k === 's' ? p.x : p.z, -g.H + 4, g.H - 4), 0, g.H); if (seen(g, q.x, q.z)) bar(g, q.x, 2.9, q.z, w.hp, 3.8, w.broken ? '#ff5247' : '#ffd23e'); }
  }
  for (const o of g.ground) if (seen(g, o.x, o.z)) P[o.k].add(o.x, o.y + (o.y < 0.2 ? 0.14 + Math.sin(t * 5 + o.x) * 0.06 : 0), o.z, o.age * 2, 1);
  for (const f of g.items) P[f.k].add(f.x, f.y, f.z, f.ry + f.t * 5, 0.85);
  for (const c of g.chips) P.chip.add(c.x, c.y, c.z, c.t * 6, c.s * (c.g ? 1 - (c.t / c.life) ** 2 : 1 - c.t / c.life), c.t * 5, 0, undefined, c.c);
  for (const q of all) q.end();
  for (const q of g.pads) drawPad(g, q);

  // seta-guia: flutua no alvo quando perto; senão, aponta o caminho ao lado do líder
  const a = goal(g), way = path(g, p, a), d = dist(p, a), dw = dist(p, way);
  g.goalText = a.text;
  g.arrow.visible = !p.dead && !g.over && !g.praise && g.cine <= 0 && (g.explain ? !!g.teach?.show : d > 1.5 && !a.still);
  const float = (x: number, z: number, s: number) => { g.arrow.position.set(x, 3.3 + Math.sin(t * 5) * 0.25, z); g.arrow.rotation.set(0, Math.PI / 4, Math.PI, 'YXZ'); g.arrow.scale.setScalar(s); };
  if (look && (!g.explain || g.teach?.show)) float(look[0], look[1], 1.25);
  else if (way === a && d < 5.5) float(a.x, a.z, 1.05);
  else if (dw > 0.1) { const ux = (way.x - p.x) / dw, uz = (way.z - p.z) / dw, r = 3.1 + Math.sin(t * 6) * 0.15; g.arrow.position.set(p.x + ux * r, 0.9, p.z + uz * r); g.arrow.rotation.set(Math.PI / 2, Math.atan2(ux, uz), 0, 'YXZ'); g.arrow.scale.setScalar(0.85); }
  drawUi(g, dt);
}
