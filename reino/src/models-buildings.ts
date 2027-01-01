import * as THREE from 'three';
import { ball, box, cyl, merge, part, type V3 } from './models';
import type { Kind } from './config';

// Cada era troca os materiais de tudo: palha e barro, madeira e telha, pedra e ardósia, mármore e ouro.
type G = THREE.BufferGeometry;
const PI = Math.PI, INK = '#4a2c1c';
interface Style { wall: string; wallTop: string; roof: string; roofTop: string; beam: string; door: string; thick: number; flag: string }
const STYLE: Style[] = [
  { wall: '#c98f5a', wallTop: '#e0ad74', roof: '#d9982e', roofTop: '#ffd76a', beam: '#7c4428', door: '#5b3420', thick: 0.36, flag: '#2f6fd0' },
  { wall: '#f1dcb6', wallTop: '#fff0d6', roof: '#b8452f', roofTop: '#e8714a', beam: '#7c4428', door: '#7c4428', thick: 0.24, flag: '#2f6fd0' },
  { wall: '#9398ac', wallTop: '#c9cdda', roof: '#2c5a9e', roofTop: '#4f8fdc', beam: '#6f7489', door: '#7c4428', thick: 0.24, flag: '#2f6fd0' },
  { wall: '#e9e3d6', wallTop: '#ffffff', roof: '#4a2f96', roofTop: '#7f5fd6', beam: '#ffb52e', door: '#8a2f3a', thick: 0.24, flag: '#ffc52e' },
];
/** Corpo com telhado de duas águas; a frente é +z. */
function hut(w: number, h: number, d: number, e: number, p: V3 = [0, 0, 0], ry = 0): G[] {
  const s = STYLE[e], a = w / 2, rise = a * 0.82, ov = 0.28, L = Math.hypot(a + ov, rise * (a + ov) / a), ang = Math.atan2(rise, a), t = s.thick, out: G[] = [];
  out.push(part(box(w, h, d, 0.08), s.wall, { p: [0, h / 2, 0], top: s.wallTop }));
  const tri = new THREE.Shape(); tri.moveTo(-a, 0); tri.lineTo(a, 0); tri.lineTo(0, rise);
  out.push(part(new THREE.ExtrudeGeometry(tri, { depth: d - 0.06, bevelEnabled: false }), s.wallTop, { p: [0, h - 0.02, -d / 2 + 0.03] }));
  for (const k of [1, -1]) out.push(part(box(L, t, d + 0.5, t * 0.45), s.roof, { p: [k * (a + ov) / 2, h + (rise - rise * ov / a) / 2 + t * 0.45, 0], r: [0, 0, -k * ang], top: s.roofTop }));
  if (e === 3) out.push(part(box(0.16, 0.16, d + 0.6, 0.05), '#ffc52e', { p: [0, h + rise + 0.24, 0] }));
  if (e === 0) out.push(part(cyl(0.14, 0.14, d + 0.5, 7), '#8a5a2c', { p: [0, h + rise + 0.24, 0], r: [PI / 2, 0, 0] }));
  for (const k of [1, -1]) { // vigas ou pilares nos cantos
    out.push(part(box(0.16, h, 0.14, 0.03), s.beam, { p: [k * (a - 0.06), h / 2, d / 2 + 0.02] }));
    if (e === 1) out.push(part(box(0.1, h * 1.05, 0.1, 0.02), s.beam, { p: [k * a * 0.5, h * 0.55, d / 2 + 0.03], r: [0, 0, k * 0.6] }));
  }
  if (e === 1) out.push(part(box(w, 0.13, 0.12, 0.02), s.beam, { p: [0, h, d / 2 + 0.03] }));
  out.push(part(box(0.58, Math.min(1, h * 0.72), 0.12, 0.05), s.door, { p: [0, Math.min(1, h * 0.72) / 2, d / 2 + 0.05] }));
  if (ry || p.some(Boolean)) { const m = new THREE.Matrix4().makeRotationY(ry).setPosition(...p); for (const g of out) g.applyMatrix4(m); }
  return out;
}
const flag = (x: number, y: number, z: number, e: number, s = 1, color = STYLE[e].flag): G[] => [
  part(cyl(0.05 * s, 0.05 * s, 1.5 * s, 6), e > 2 ? '#ffc52e' : '#7a4326', { p: [x, y + 0.75 * s, z] }),
  part(box(0.8 * s, 0.48 * s, 0.05, 0.02), color, { p: [x + 0.42 * s, y + 1.22 * s, z] }), part(ball(0.08 * s, 6, 5), '#ffc52e', { p: [x, y + 1.54 * s, z] }),
];
/** Torreão redondo ou quadrado com ameias e, quando pedido, telhado em cone. */
function keep(x: number, z: number, r: number, h: number, wall: string, top: string, cone?: [string, string]): G[] {
  const out = [part(cyl(r, r * 1.1, h, 10), wall, { p: [x, h / 2, z], top }), part(cyl(r * 1.22, r * 1.08, 0.36, 10), top, { p: [x, h, z] })];
  if (cone) out.push(part(new THREE.ConeGeometry(r * 1.35, r * 1.9, 10), cone[0], { p: [x, h + 0.16 + r * 0.95, z], top: cone[1] }), part(ball(0.1, 6, 5), '#ffc52e', { p: [x, h + 0.2 + r * 1.9, z] }));
  else for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; out.push(part(box(r * 0.5, 0.36, r * 0.42, 0.05), top, { p: [x + Math.sin(a) * r, h + 0.34, z + Math.cos(a) * r], r: [0, a, 0] })); }
  return out;
}
const house = (e: number, v: number): G[] => {
  const g = e === 0 ? hut(2.3, 1.05, 2.1, 0) : e === 1 ? hut(2.5, 1.45, 2.3, 1) : hut(2.5, 1.7, 2.3, e);
  if (e > 0) g.push(part(box(0.42, 1, 0.42, 0.05), '#8a8fa4', { p: [-0.7, [0, 2.5, 2.8, 2.8][e], -0.5] }));
  for (const k of e > 0 ? [1, -1] : []) g.push(part(box(0.4, 0.4, 0.1, 0.04), e > 2 ? '#ffe9a0' : '#bfe9ff', { p: [k * 0.78, 0.9, 1.19] }));
  if (e > 1) g.push(...hut(1.4, 1.1, 1.3, e, [v % 2 ? 1 : -1, 0, 0.9], 0));
  if (e === 3) g.push(...flag(0.95, 2.4, -0.9, 3, 0.6));
  return g;
};
const center = (e: number): G[] => {
  if (e === 0) return [...hut(4, 1.5, 3.2, 0), ...hut(1.6, 1.1, 1.5, 0, [-2.1, 0, 1.3]), ...flag(0, 3.2, 1.1, 0, 1.15), ...[1, -1].flatMap(k => [part(cyl(0.1, 0.13, 1.5, 6), INK, { p: [k * 0.85, 0.75, 2.15] })]), part(box(2.2, 0.2, 1, 0.08), '#d9982e', { p: [0, 1.55, 2], r: [0.25, 0, 0], top: '#ffd76a' })];
  const s = STYLE[e], h = [0, 2, 2.4, 2.7][e], out = [...hut(4.1, h, 3.3, e), ...flag(0, h + 1.9, 1.3, e, 1.2)];
  if (e === 1) out.push(...hut(1.9, 3.1, 1.9, 1, [-1.75, 0, 0.9]), part(box(4.5, 0.4, 3.7, 0.08), '#8a8fa4', { p: [0, 0.16, 0], top: '#b9bdcd' }));
  else {
    const cone: [string, string] = [s.roof, s.roofTop];
    for (const [x, z] of [[-2, 1.5], [2, 1.5], [-2, -1.5], [2, -1.5]]) out.push(...keep(x, z, e === 3 ? 0.66 : 0.6, h + (z > 0 ? 0.5 : 1.3), s.wall, s.wallTop, cone));
    out.push(part(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 12), '#bfe9ff', { p: [0, h + 0.5, 1.68], r: [PI / 2, 0, 0] }), part(box(4.7, 0.5, 3.9, 0.08), e === 3 ? '#d8cfbd' : '#777c92', { p: [0, 0.2, 0], top: e === 3 ? '#fff' : '#a9aec0' }));
    if (e === 3) for (const k of [1, -1]) out.push(part(box(0.6, 1.5, 0.08, 0.03), '#2f6fd0', { p: [k * 1.15, 1.6, 1.72] }), part(box(0.6, 0.16, 0.1, 0.03), '#ffc52e', { p: [k * 1.15, 0.86, 1.72] }));
  }
  return out;
};
const swords = (x: number, y: number, z: number): G[] => [
  part(cyl(0.55, 0.55, 0.14, 12), '#2f6fd0', { p: [x, y, z], r: [PI / 2, 0, 0] }), part(cyl(0.38, 0.38, 0.16, 12), '#ffc52e', { p: [x, y, z], r: [PI / 2, 0, 0] }),
  ...[1, -1].map(k => part(box(0.12, 1.5, 0.08, 0.03), '#eef3fb', { p: [x, y, z + 0.1], r: [0, 0, k * 0.75] })),
];
const target = (x: number, z: number): G[] => [
  ...[['#fff', 0.55, 0], ['#e8474a', 0.38, 0.03], ['#ffd23e', 0.18, 0.06]].map(([c, r, o]) => part(cyl(r as number, r as number, 0.12, 14), c as string, { p: [x, 1, z + (o as number)], r: [PI / 2 - 0.15, 0, 0] })),
  ...[1, -1].map(k => part(cyl(0.05, 0.06, 1.3, 6), '#7a4326', { p: [x + k * 0.3, 0.6, z - 0.18], r: [-0.15, 0, k * 0.2] })),
];
export function buildingGeo(kind: Kind, e: number, v = 0): THREE.BufferGeometry {
  const s = STYLE[e], h = [1.2, 1.5, 1.8, 2][e];
  const g = ((): G[] => {
    switch (kind) {
      case 'center': return center(e);
      case 'house': return house(e, v);
      case 'sawmill': return [...hut(2.5, h, 2, e, [-0.5, 0, -0.5]), part(cyl(0.6, 0.6, 0.08, 16), '#dfe6f5', { p: [1.25, 0.85, 0.5], r: [PI / 2, 0, 0], top: '#fff' }), part(box(1.3, 0.3, 1.1, 0.05), '#8a4f2c', { p: [1.25, 0.45, 0.5] }),
        ...[[-0.3, 0.2], [0.05, 0.2], [-0.12, 0.5]].map(([z, y]) => part(cyl(0.18, 0.18, 1.6, 8), '#a5633c', { p: [-0.6, y, 1.35 + z], r: [0, 0, PI / 2] }))];
      case 'quarry': return [...hut(1.9, h * 0.85, 1.6, e), ...[[1.15, 0.2, 0.6], [1.3, 0.15, -0.1], [1.2, 0.5, 0.25]].map(([x, y, z]) => part(box(0.55, 0.4, 0.5, 0.06), '#8a8fa4', { p: [x, y, z], top: '#c9cdda' }))];
      case 'mine': return [part(new THREE.IcosahedronGeometry(1.5, 1), '#75644f', { p: [0, 0.35, -0.2], s: [1.1, 0.95, 0.9], top: '#a8906e' }), part(box(1.1, 1.15, 0.5, 0.05), '#241c22', { p: [0, 0.56, 1] }),
        ...[1, -1].map(k => part(box(0.2, 1.3, 0.3, 0.04), e > 1 ? s.wall : '#8a4f2c', { p: [k * 0.62, 0.65, 1.15] })), part(box(1.65, 0.24, 0.36, 0.04), e > 1 ? s.wallTop : '#a5633c', { p: [0, 1.36, 1.15] }),
        ...[[-0.8, 1.05, 0.7], [0.85, 1.2, 0.5], [0.1, 1.75, 0.3]].map(([x, y, z]) => part(new THREE.IcosahedronGeometry(0.2, 0), '#ffb81f', { p: [x, y, z], top: '#ffe873' }))];
      case 'market': return [...[-1, 1].flatMap(k => [
        ...[1, -1].flatMap(j => [part(cyl(0.07, 0.08, 1.8, 6), '#7a4326', { p: [k * 1.05 + j * 0.8, 0.9, 0.9] }), part(cyl(0.07, 0.08, 2.2, 6), '#7a4326', { p: [k * 1.05 + j * 0.8, 1.1, -0.6] })]),
        part(box(1.8, 0.7, 0.7, 0.06), e > 1 ? s.wall : '#a5633c', { p: [k * 1.05, 0.38, 0.75], top: e > 1 ? s.wallTop : '#c98450' }),
        ...[-2, -1, 0, 1, 2].map(i => part(box(0.42, 0.12, 2.1, 0.03), i % 2 ? '#fff4e0' : k > 0 ? '#e8474a' : e === 3 ? '#7f5fd6' : '#2f8fd0', { p: [k * 1.05 + i * 0.4, 2, 0.2], r: [0.24, 0, 0] })),
        ...[-0.5, 0, 0.5].map((x, i) => part(ball(0.2, 7, 5), k > 0 ? ['#e0263c', '#ffb81f', '#58b947'][i] : ['#ffc52e', '#c9cdda', '#a5633c'][i], { p: [k * 1.05 + x, 0.85, 0.75] })),
      ]), ...flag(0, 1.9, -0.6, e, 0.9)];
      case 'barracks': return [...hut(3.3, h + 0.2, 2.5, e, [0, 0, -0.5]), ...swords(0, h + 0.85, 0.9), ...flag(-1.5, h + 0.6, 0.6, e, 0.9), part(box(0.16, 1.2, 0.16, 0.03), '#8c5233', { p: [1.6, 0.6, 1.5] }), part(box(0.9, 0.14, 0.14, 0.03), '#8c5233', { p: [1.6, 0.9, 1.5] }), part(ball(0.24, 8, 6), '#ffd76a', { p: [1.6, 1.35, 1.5] })];
      case 'archery': return [...hut(2.6, h, 1.9, e, [-0.4, 0, -0.9]), ...target(1.1, 1), ...target(-0.9, 1.15), ...flag(-1.5, h + 0.4, 0, e, 0.8, '#3fae55')];
      case 'stable': return [...hut(3.4, h + 0.1, 2.3, e, [0, 0, -0.6]), ...[-1, 0, 1].map(i => part(box(0.75, 0.9, 0.16, 0.05), '#3a2a24', { p: [i * 1.02, 0.5, 0.58] })), ...[-1, 1].map(k => part(box(1.7, 0.1, 0.1, 0.03), '#c9764c', { p: [k * 0.95, 0.6, 1.7] })), ...[-1.8, 0, 1.8].map(x => part(cyl(0.09, 0.1, 0.9, 6), '#a85a3a', { p: [x, 0.45, 1.7] })), part(ball(0.5, 8, 6), '#ffd76a', { p: [1.35, 0.25, 1.15], s: [1, 0.7, 1] })];
      case 'smith': return [...hut(2.5, h, 2, e, [-0.4, 0, -0.5]), part(box(0.7, 2.6, 0.7, 0.06), '#6f7489', { p: [-1.3, 1.5, -0.7], top: '#a9aec0' }), part(box(0.5, 0.16, 0.5, 0.04), '#ff7a1f', { p: [-1.3, 2.83, -0.7] }), part(cyl(0.22, 0.3, 0.5, 8), '#7a4326', { p: [1, 0.25, 0.9] }), part(box(0.85, 0.24, 0.36, 0.06), '#565c74', { p: [1, 0.62, 0.9], top: '#9aa0b5' }), part(box(0.5, 0.5, 0.3, 0.06), '#ff8a1f', { p: [-0.4, 0.45, 0.65], top: '#ffd23e' })];
      case 'siege': return [...hut(3.3, h + 0.3, 2.3, e, [0, 0, -0.7]), ...[1, -1].map(k => part(cyl(0.5, 0.5, 0.18, 12), '#8a4f2c', { p: [k * 1.5, 0.5, 1.2], r: [0, 0, PI / 2], top: '#c98450' })), part(cyl(0.2, 0.2, 2.4, 8), '#a5633c', { p: [0, 0.9, 1.3], r: [0, 0, PI / 2 - 0.12] }), ...flag(-1.5, h + 0.7, 0.4, e, 0.9)];
      case 'castle': {
        const c: [string, string] = [s.roof, s.roofTop], W = s.wall, T = s.wallTop, out = [part(box(4.4, 2.6, 4.4, 0.1), W, { p: [0, 1.3, 0], top: T }), part(box(2.6, 4.6, 2.6, 0.1), W, { p: [0, 2.3, -0.2], top: T }), part(box(1.1, 1.5, 0.3, 0.06), '#4a2c1c', { p: [0, 0.75, 2.2] }), part(box(1.5, 0.3, 0.4, 0.05), T, { p: [0, 1.65, 2.2] })];
        for (let i = -2; i <= 2; i++) for (const k of [1, -1]) out.push(part(box(0.5, 0.42, 0.34, 0.05), T, { p: [i * 0.9, 2.8, k * 2.1] }), part(box(0.34, 0.42, 0.5, 0.05), T, { p: [k * 2.1, 2.8, i * 0.9] }));
        for (const x of [-2.1, 2.1]) for (const z of [-2.1, 2.1]) out.push(...keep(x, z, 0.78, 3.7, W, T, c));
        for (const x of [-0.9, 0, 0.9]) for (const k of [1, -1]) out.push(part(box(0.5, 0.42, 0.4, 0.05), T, { p: [x, 4.75, -0.2 + k * 1.1] }));
        return [...out, ...flag(0, 4.6, -0.2, e, 1.5)];
      }
      default: return [part(box(1, 1, 1), '#fff')];
    }
  })();
  return merge(g);
}
export function towerGeo(e: number) {
  const out: G[] = [];
  if (e < 2) {
    for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) out.push(part(cyl(0.13, 0.17, 2.7, 7), '#8a4f2c', { p: [x, 1.35, z], r: [z * 0.06, 0, -x * 0.06], top: '#c9764c' }));
    out.push(part(box(1.9, 0.2, 1.9, 0.05), '#a5633c', { p: [0, 2.55, 0], top: '#d6935c' }), part(box(1.2, 0.13, 0.13, 0.03), '#a5633c', { p: [0, 1.2, 0.62], r: [0, 0, 0.6] }), part(box(0.13, 0.13, 1.2, 0.03), '#a5633c', { p: [0.62, 1.2, 0], r: [0.6, 0, 0] }));
    for (const k of [1, -1]) out.push(part(box(1.9, 0.5, 0.12, 0.04), '#c9764c', { p: [0, 2.9, k * 0.9] }), part(box(0.12, 0.5, 1.9, 0.04), '#c9764c', { p: [k * 0.9, 2.9, 0] }));
  } else {
    const s = STYLE[e]; out.push(...keep(0, 0, 1.02, 2.5, s.wall, s.wallTop), part(box(0.24, 0.6, 0.12, 0.03), '#2b2430', { p: [0, 1.4, 1.06] }), part(box(0.12, 0.6, 0.24, 0.03), '#2b2430', { p: [1.06, 1.4, 0] }));
    if (e === 3) out.push(part(cyl(1.14, 1.14, 0.16, 10), '#ffb52e', { p: [0, 2.05, 0] }));
  }
  return merge(out);
}
/** Muro reto de um nível: 1 paliçada, 2 pedra, 3 pedra clara com ouro. Com vão para o portão no meio. */
export function wallGeo(half: number, lvl: number, gap: number) {
  const out: G[] = [], step = lvl === 1 ? 0.56 : 1.02;
  for (const k of [1, -1]) {
    const from = gap + 0.35, n = Math.round((half - from) / step);
    for (let i = 0; i <= n; i++) {
      const x = k * (from + ((half - from) * i) / n);
      if (lvl === 1) { const h = 1.35 + ((i * 7) % 3) * 0.1; out.push(part(cyl(0.26, 0.29, h, 7), '#a85a3a', { p: [x, h / 2, 0], top: '#c9764c' }), part(new THREE.ConeGeometry(0.26, 0.34, 7), '#e39a68', { p: [x, h + 0.17, 0] })); }
      else {
        const [a, b, c] = lvl === 2 ? ['#8a8fa4', '#b9bdcd', '#c9cdda'] : ['#cfc6b4', '#f4efe4', '#ffffff'];
        out.push(part(box(1.06, 1.6, 0.74, 0.07), a, { p: [x, 0.8, 0], top: b }));
        if (i % 2 === 0) out.push(part(box(0.74, 0.42, 0.78, 0.06), c, { p: [x, 1.78, 0] }));
        if (lvl === 3) out.push(part(box(1.08, 0.14, 0.8, 0.03), '#ffb52e', { p: [x, 1.25, 0] }));
      }
    }
  }
  return merge(out);
}
/** Batentes do portão. */
export function gateGeo(lvl: number, gap: number) {
  const out: G[] = [], [a, b] = lvl === 1 ? ['#8a4f2c', '#c9764c'] : lvl === 2 ? ['#777c92', '#b9bdcd'] : ['#d8cfbd', '#ffffff'];
  for (const k of [1, -1]) {
    out.push(part(box(0.8, lvl === 1 ? 2.3 : 2.5, 0.95, 0.08), a, { p: [k * (gap + 0.35), 1.2, 0], top: b }));
    if (lvl > 1) for (const j of [1, -1]) out.push(part(box(0.3, 0.32, 0.9, 0.05), b, { p: [k * (gap + 0.35) + j * 0.24, 2.58, 0] }));
    else out.push(part(new THREE.ConeGeometry(0.5, 0.5, 4).rotateY(PI / 4), '#e39a68', { p: [k * (gap + 0.35), 2.6, 0] }));
    out.push(part(box(0.5, 0.9, 0.06, 0.02), '#2f6fd0', { p: [k * (gap + 0.35), 1.5, 0.5] }));
  }
  return merge(out);
}
/** Folha do portão, com o eixo na origem e estendida em +x. */
export const doorGeo = (w: number, lvl: number) => merge([
  ...[0, 1, 2].map(i => part(box(w / 3 - 0.03, 1.5, 0.16, 0.04), i % 2 ? '#8a4f2c' : '#9a5a34', { p: [w * (i + 0.5) / 3, 0.8, 0], top: '#b87542' })),
  ...[0.45, 1.2].map(y => part(box(w, 0.14, 0.2, 0.03), lvl > 2 ? '#ffb52e' : lvl > 1 ? '#565c74' : '#6b3a20', { p: [w / 2, y, 0] })),
]);

// ---------- reino rival ----------
export const campGeo = () => merge([
  ...[[-2.3, -0.6, 1.15, '#7d2733', '#c9404a'], [2.2, -1, 1, '#4a3a4e', '#7a6080']].flatMap(([x, z, s, a, b]) => [
    part(new THREE.ConeGeometry(1.6 * (s as number), 2.2 * (s as number), 8), a as string, { p: [x as number, 1.1 * (s as number), z as number], top: b as string }), part(new THREE.ConeGeometry(0.5, 1.2, 3), '#1f181f', { p: [x as number, 0.6, (z as number) + 1.15 * (s as number)], r: [-0.5, PI, 0] })]),
  part(box(1.5, 3, 1.5, 0.08), '#6b4a38', { p: [0, 1.5, 0], top: '#96694a' }), part(box(2, 0.3, 2, 0.06), '#4a3a34', { p: [0, 3.05, 0], top: '#7a5a48' }),
  ...[-0.8, 0, 0.8].flatMap(x => [1, -1].map(k => part(new THREE.ConeGeometry(0.16, 0.7, 6), '#c98450', { p: [x, 3.5, k * 0.85] }))),
  part(cyl(0.07, 0.07, 2.2, 6), '#3a2a24', { p: [0, 4.2, 0] }), part(box(1.3, 0.8, 0.06, 0.02), '#e02f3a', { p: [0.68, 4.8, 0] }), part(ball(0.2, 7, 6), '#fff4e0', { p: [0.68, 4.84, 0.05] }),
  ...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * PI * 1.5 + PI * 0.75; return part(new THREE.ConeGeometry(0.2, 1.5, 6), '#8a5a3c', { p: [Math.sin(a) * 4.1, 0.6, Math.cos(a) * 4.1], r: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], top: '#e0b080' }); }),
]);
export const fortGeo = () => {
  const W = '#4b4658', T = '#7c7590', R: [string, string] = ['#8a1f2c', '#d83a44'], out: G[] = [part(box(9, 2.8, 7, 0.1), W, { p: [0, 1.4, 0], top: T }), part(box(4.6, 5.4, 4, 0.1), W, { p: [0, 2.7, -0.8], top: T }), part(box(1.9, 2.1, 0.4, 0.06), '#241c22', { p: [0, 1.05, 3.5] }), ...[-0.55, 0, 0.55].map(x => part(box(0.12, 2, 0.1, 0.02), '#8a8fa4', { p: [x, 1, 3.72] }))];
  for (let i = -4; i <= 4; i++) for (const k of [1, -1]) out.push(part(box(0.58, 0.5, 0.45, 0.05), T, { p: [i, 3.02, k * 3.3] }));
  for (const [x, z, h] of [[-4.4, 3.3, 4.4], [4.4, 3.3, 4.4], [-4.4, -3.3, 5], [4.4, -3.3, 5]]) out.push(...keep(x, z, 1.2, h, W, T, R));
  out.push(...keep(0, -0.9, 1.5, 7, W, T, R), ...flag(-1.9, 5.3, 0.9, 1, 1.5, '#e02f3a'), ...flag(1.9, 5.3, 0.9, 1, 1.5, '#e02f3a'));
  for (const k of [1, -1]) out.push(part(box(1, 1.8, 0.08, 0.02), '#e02f3a', { p: [k * 2.4, 1.6, 3.54] }), part(ball(0.26, 7, 6), '#fff4e0', { p: [k * 2.4, 1.8, 3.6] }));
  return merge(out);
};
