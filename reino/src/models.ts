import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Toda a arte é gerada por código: cada modelo vira uma única geometria com cor por vértice.
export type V3 = [number, number, number];
export interface PartOpts { p?: V3; r?: V3; s?: V3 | number; top?: string }

export function part(geo: THREE.BufferGeometry, color: string, o: PartOpts = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.clearGroups();
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const a = new THREE.Color(color), b = new THREE.Color(o.top ?? color), c = new THREE.Color();
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    c.lerpColors(a, b, (pos.getY(i) - min.y) / Math.max(1e-4, max.y - min.y));
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const s = o.s ?? 1;
  g.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...(o.p ?? [0, 0, 0])),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r ?? [0, 0, 0]))),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
  ));
  return g;
}
export const merge = (g: THREE.BufferGeometry[]) => mergeGeometries(g)!;
export const box = (w: number, h: number, d: number, r = 0.08) =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
export const cyl = (r1: number, r2: number, h: number, n = 12) => new THREE.CylinderGeometry(r1, r2, h, n);
export const ball = (r: number, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
const PI = Math.PI;

const ramp = new THREE.DataTexture(new Uint8Array([120, 185, 235, 255]), 4, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;
export const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
const ink = new THREE.MeshBasicMaterial({ color: '#2b2430', side: THREE.BackSide });

/** Casca invertida que desenha o contorno de desenho animado. */
function outlineGeo(geo: THREE.BufferGeometry, w: number) {
  const p = new THREE.BufferGeometry();
  p.setAttribute('position', geo.attributes.position.clone());
  const m = mergeVertices(p, 1e-3);
  m.computeVertexNormals();
  const a = m.attributes.position, n = m.attributes.normal;
  for (let i = 0; i < a.count; i++)
    a.setXYZ(i, a.getX(i) + n.getX(i) * w, a.getY(i) + n.getY(i) * w, a.getZ(i) + n.getZ(i) * w);
  return m;
}

export function solid(geo: THREE.BufferGeometry, outline = 0.045, mat: THREE.Material = toon) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  if (outline) m.add(new THREE.Mesh(outlineGeo(geo, outline), ink));
  return m;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
/** Lista de instâncias refeita a cada quadro: um único draw call por tipo de objeto. */
export class Pool {
  n = 0;
  mesh: THREE.InstancedMesh;
  private line?: THREE.InstancedMesh;
  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, private max: number,
    o: { outline?: number; mat?: THREE.Material; shadow?: boolean; tint?: boolean } = {}) {
    this.mesh = new THREE.InstancedMesh(geo, o.mat ?? toon, max);
    this.mesh.castShadow = this.mesh.receiveShadow = o.shadow ?? true;
    this.mesh.frustumCulled = false;
    if (o.tint) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    scene.add(this.mesh);
    const w = o.outline ?? 0.045;
    if (w) {
      this.line = new THREE.InstancedMesh(outlineGeo(geo, w), ink, max);
      this.line.instanceMatrix = this.mesh.instanceMatrix;
      this.line.frustumCulled = false;
      scene.add(this.line);
    }
  }
  dispose(scene: THREE.Scene) { for (const m of [this.mesh, this.line]) if (m) { scene.remove(m); m.geometry.dispose(); m.dispose(); } }
  begin() { this.n = 0; }
  add(x: number, y: number, z: number, ry = 0, s = 1, rx = 0, rz = 0, sy = s, color?: THREE.ColorRepresentation) {
    if (this.n >= this.max) return;
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(s, sy, s));
    this.mesh.setMatrixAt(this.n, M);
    if (this.mesh.instanceColor) this.mesh.setColorAt(this.n, C.set(color ?? '#fff'));
    this.n++;
  }
  /** Tinta acima de 1 (clarão de dano). */
  tint(r: number, g: number, b: number) { this.mesh.setColorAt(this.n - 1, C.setRGB(r, g, b)); }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    if (this.line) this.line.count = this.n;
  }
}

// ---------- itens ----------
export const logGeo = () => merge([
  part(cyl(0.15, 0.15, 0.95, 9), '#8a4f2c', { r: [0, 0, PI / 2] }),
  part(cyl(0.12, 0.12, 0.99, 9), '#e9b57c', { r: [0, 0, PI / 2] }),
]);
// ---------- cenário ----------
export function treeGeo(kind: 'pine' | 'snow' | 'palm' | 'burnt' = 'pine') {
  if (kind === 'palm') return merge([
    ...[0, 1, 2, 3].map(i => part(cyl(0.2 - i * 0.02, 0.25 - i * 0.02, 0.72, 8), i % 2 ? '#b57a45' : '#a0683a', { p: [i * i * 0.04, 0.34 + i * 0.66, 0], r: [0, 0, -i * 0.07] })),
    ...[0, 1, 2, 3, 4, 5, 6].map(i => { const a = (i / 7) * PI * 2, c = Math.cos(a), n = Math.sin(a); return part(ball(0.5, 7, 5), '#2f9b46', { p: [0.4 + c * 0.72, 2.85, n * 0.72], r: [0, -a, -0.42], s: [1.75, 0.2, 0.5], top: '#8fd658' }); }),
    ...[0, 2, 4].map(i => part(ball(0.16, 7, 6), '#8a4f2c', { p: [0.4 + Math.cos(i) * 0.26, 2.68, Math.sin(i) * 0.26] })),
  ]);
  if (kind === 'burnt') return merge([
    part(cyl(0.12, 0.34, 2.5, 7), '#3a2f38', { p: [0, 1.2, 0], top: '#574650' }),
    ...[[0.45, 1.5, -0.8, 0], [-0.42, 1.9, 0.85, 1], [0.32, 2.35, -0.6, 2], [-0.2, 2.6, 0.35, 0.5]].map(([x, y, z, a]) => part(cyl(0.04, 0.11, 1.05, 6), '#46393f', { p: [x, y, 0], r: [a * 0.3, 0, z], top: '#6a5560' })),
    part(cyl(0.3, 0.37, 0.16, 7), '#ff8a1f', { p: [0, 0.35, 0] }), part(cyl(0.24, 0.28, 0.1, 7), '#ffd23e', { p: [0, 0.85, 0] }),
    part(ball(0.13, 6, 5), '#ff5a1f', { p: [0.82, 1.86, 0] }), part(ball(0.12, 6, 5), '#ff8a1f', { p: [-0.8, 2.24, 0.1] }),
  ]);
  const cold = kind === 'snow';
  const tier = (y: number, r: number, h: number, a: string, b: string) => {
    const pts = [[0, h], [r * 0.3, h * 0.86], [r * 0.68, h * 0.42], [r, h * 0.08], [r * 0.93, -0.12], [r * 0.5, 0], [0, 0]]
      .map(([x, yy]) => new THREE.Vector2(x, yy)).reverse();
    return part(new THREE.LatheGeometry(pts, 11), a, { p: [0, y, 0], top: b });
  };
  return merge([
    part(cyl(0.2, 0.28, 0.9, 8), '#a35a38', { p: [0, 0.4, 0] }),
    tier(0.7, 1.15, 1.25, cold ? '#4f9c8d' : '#14803f', cold ? '#ffffff' : '#2fa548'),
    tier(1.45, 0.92, 1.1, cold ? '#8cc6bd' : '#1c9444', cold ? '#ffffff' : '#48bb4c'),
    tier(2.15, 0.64, 0.95, cold ? '#d3ebf0' : '#2aa548', cold ? '#ffffff' : '#84d95a'),
  ]);
}
export const stumpGeo = () => merge([
  part(cyl(0.26, 0.34, 0.36, 9), '#9a5434', { p: [0, 0.16, 0] }),
  part(cyl(0.21, 0.21, 0.04, 9), '#f0b98a', { p: [0, 0.35, 0] }),
]);
export const shotGeo = () => merge([part(ball(0.24, 10, 8), '#3a3f54')]);
/** Armas dos caçadores, apontando para +z. */
export const bowGeo = () => merge([
  ...[1, -1].flatMap(s => [part(box(0.09, 0.5, 0.1, 0.03), '#b8682f', { p: [0, s * 0.24, 0.1], r: [-s * 0.3, 0, 0] }), part(box(0.08, 0.36, 0.09, 0.03), '#ffb52e', { p: [0, s * 0.6, -0.06], r: [-s * 0.7, 0, 0] })]),
  part(cyl(0.025, 0.025, 1.35, 5), '#fff', { p: [0, 0, -0.18] }),
  part(cyl(0.03, 0.03, 0.8, 5), '#7a4326', { p: [0, 0, 0.12], r: [PI / 2, 0, 0] }),
]);
export const boltGeo = () => merge([
  part(cyl(0.05, 0.05, 0.7, 6), '#7a4326', { r: [PI / 2, 0, 0] }),
  part(new THREE.ConeGeometry(0.13, 0.32, 6), '#dfe6f5', { p: [0, 0, 0.45], r: [PI / 2, 0, 0] }),
]);
export const arrowGeo = () => {
  const s = new THREE.Shape();
  s.moveTo(0, 0.75); s.lineTo(0.62, 0); s.lineTo(0.27, 0); s.lineTo(0.27, -0.65); s.lineTo(-0.27, -0.65); s.lineTo(-0.27, 0); s.lineTo(-0.62, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: false });
  g.translate(0, 0, -0.12);
  return merge([part(g, '#ff8a1f', { top: '#ffd23e' })]);
};

// ---------- personagens (frente = +z) ----------
/** Aldeão, lenhador ou mineiro: mesma forma, cores e chapéu diferentes. */
export function folkGeo(shirt: string, hat: 'capuz' | 'palha' | 'capacete' | 'pena', hatColor: string) {
  const g = [
    part(box(0.62, 0.72, 0.44, 0.18), shirt, { p: [0, 0.82, 0] }),
    part(box(0.64, 0.12, 0.46, 0.04), '#5b3a26', { p: [0, 0.62, 0] }),
    part(ball(0.29), '#f6c497', { p: [0, 1.42, 0] }),
    ...[1, -1].map(s => part(ball(0.045, 6, 5), '#221b26', { p: [s * 0.11, 1.45, 0.265] })),
    ...[1, -1].map(s => part(box(0.17, 0.46, 0.2, 0.07), shirt, { p: [s * 0.4, 0.85, 0.08], r: [-0.4, 0, 0] })),
  ];
  if (hat === 'capuz') g.push(part(ball(0.34), hatColor, { p: [0, 1.5, -0.08] }));
  if (hat === 'pena') g.push(part(ball(0.33), hatColor, { p: [0, 1.56, -0.03], s: [1, 0.75, 1.15] }), part(new THREE.ConeGeometry(0.09, 0.55, 5), '#e8474a', { p: [0.27, 1.85, -0.15], r: [-0.5, 0, -0.35] }), part(cyl(0.13, 0.11, 0.6, 8), '#8a4f2c', { p: [-0.1, 1, -0.3], r: [0, 0, 0.35] }));
  if (hat === 'palha') g.push(part(cyl(0.52, 0.55, 0.07, 14), hatColor, { p: [0, 1.6, 0] }), part(cyl(0.24, 0.3, 0.26, 12), hatColor, { p: [0, 1.74, 0] }));
  if (hat === 'capacete') g.push(part(ball(0.34), hatColor, { p: [0, 1.56, -0.02], s: [1, 0.8, 1] }), part(cyl(0.38, 0.38, 0.05, 12), hatColor, { p: [0, 1.56, 0.05] }), part(ball(0.09), '#fff7b0', { p: [0, 1.68, 0.3] }));
  return merge(g);
}
export const smallLegGeo = () => merge([part(box(0.2, 0.45, 0.24, 0.07), '#4b3a3a', { p: [0, -0.2, 0.02] })]);

// ---------- recursos ----------
export const foodGeo = () => merge([
  part(ball(0.26, 10, 8), '#d92f3a', { s: [1, 0.92, 1], top: '#ff6a5a' }),
  part(cyl(0.03, 0.03, 0.16, 5), '#6b3a20', { p: [0, 0.27, 0], r: [0, 0, 0.3] }),
  part(ball(0.1, 6, 4), '#58b947', { p: [0.1, 0.28, 0], s: [1.3, 0.4, 0.8] }),
]);
export const stoneItemGeo = () => merge([part(box(0.62, 0.26, 0.44, 0.08), '#8a8fa4', { top: '#c3c7d6' })]);
export const goldItemGeo = () => merge([part(new THREE.CylinderGeometry(0.2, 0.31, 0.24, 4, 1).rotateY(PI / 4), '#e89a18', { s: [1.25, 1, 0.8], top: '#ffe066' })]);
export const bushGeo = (snow = false) => merge([
  part(ball(0.62, 9, 7), '#2b8f3f', { p: [0, 0.48, 0], s: [1.1, 0.85, 1], top: snow ? '#f4fbff' : '#5cc34f' }),
  part(ball(0.42, 8, 6), '#2b8f3f', { p: [0.5, 0.36, 0.2], top: snow ? '#f4fbff' : '#6fce55' }),
  part(ball(0.4, 8, 6), '#2b8f3f', { p: [-0.45, 0.34, 0.28], top: snow ? '#f4fbff' : '#6fce55' }),
]);
export const berriesGeo = () => merge([[0.25, 0.75, 0.55], [-0.3, 0.72, 0.5], [0.72, 0.5, 0.48], [-0.66, 0.5, 0.52], [0.02, 0.45, 0.72], [0.55, 0.85, 0.1], [-0.1, 1, 0.2], [0.85, 0.42, -0.1]].map(([x, y, z]) => part(ball(0.13, 7, 5), '#e0263c', { p: [x, y, z], top: '#ff6d78' })));
export const rockGeo = (gold: boolean) => merge([
  part(new THREE.IcosahedronGeometry(0.8, 0), gold ? '#7d6a52' : '#777c92', { p: [0, 0.38, 0], s: [1.15, 0.85, 1], r: [0.2, 0.4, 0], top: gold ? '#b09a78' : '#c6cad8' }),
  part(new THREE.IcosahedronGeometry(0.5, 0), gold ? '#7d6a52' : '#777c92', { p: [0.66, 0.26, 0.32], r: [0.6, 0, 0.3], top: gold ? '#b09a78' : '#b9bdcd' }),
  ...(gold ? [[0.1, 0.95, 0.35], [-0.5, 0.6, 0.5], [0.45, 0.7, 0.6], [0.9, 0.45, 0.55], [0, 0.45, 0.82]] : []).map(([x, y, z]) => part(new THREE.IcosahedronGeometry(0.2, 0), '#ffb81f', { p: [x, y, z], top: '#ffe873' })),
]);
export const cropGeo = () => merge([
  ...[[-0.18, 0.1], [0.16, -0.08], [0, 0.2], [0.05, -0.24], [-0.22, -0.14]].flatMap(([x, z], i) => [
    part(cyl(0.035, 0.045, 0.62, 5), '#b8a032', { p: [x, 0.31, z], r: [z * 0.6, 0, -x * 0.6] }),
    part(ball(0.1, 6, 5), '#f2b62c', { p: [x * 1.45, 0.7 + (i % 2) * 0.08, z * 1.45], s: [0.9, 1.9, 0.9], top: '#ffe06a' }),
  ]),
]);
export const fieldGeo = (w: number, d: number) => merge([
  part(box(w, 0.1, d, 0.04), '#8f5a34', { p: [0, 0.04, 0], top: '#a86d40' }),
  ...[-1, 0, 1].map(i => part(box(w - 0.5, 0.1, 0.5, 0.04), '#75462a', { p: [0, 0.1, i * (d / 3.1)] })),
  ...[1, -1].flatMap(sx => [1, -1].map(sz => part(cyl(0.1, 0.12, 0.7, 6), '#a85a3a', { p: [sx * (w / 2), 0.35, sz * (d / 2)], top: '#e39a68' }))),
  part(box(w, 0.1, 0.09, 0.03), '#c9764c', { p: [0, 0.5, -d / 2] }), part(box(0.09, 0.1, d, 0.03), '#c9764c', { p: [w / 2, 0.5, 0] }),
]);
/** Lote reservado: quatro estacas e terra batida, antes de a construção existir. */
export const lotGeo = (r: number) => merge([
  part(box(r * 2, 0.06, r * 2, 0.02), '#b98a55', { p: [0, 0.01, 0] }),
  ...[1, -1].flatMap(sx => [1, -1].map(sz => part(cyl(0.07, 0.09, 0.6, 6), '#a85a3a', { p: [sx * r, 0.28, sz * r], top: '#fff4e0' }))),
]);
export const deerGeo = () => merge([
  part(box(0.56, 0.6, 1.2, 0.24), '#b8743c', { p: [0, 0.98, -0.05], top: '#d99a5c' }),
  part(box(0.3, 0.75, 0.32, 0.12), '#c98448', { p: [0, 1.4, 0.55], r: [0.35, 0, 0] }),
  part(box(0.34, 0.32, 0.5, 0.12), '#d4935a', { p: [0, 1.76, 0.8] }), part(ball(0.07, 6, 5), '#2b2430', { p: [0, 1.76, 1.07] }),
  part(ball(0.14, 7, 5), '#fff4e0', { p: [0, 1.15, -0.66] }),
  ...[1, -1].flatMap(s => [
    part(ball(0.045, 6, 5), '#221b26', { p: [s * 0.17, 1.84, 0.92] }),
    part(cyl(0.035, 0.05, 0.55, 5), '#fff0d0', { p: [s * 0.2, 2.15, 0.62], r: [-0.2, 0, -s * 0.5] }),
    part(cyl(0.03, 0.03, 0.28, 5), '#fff0d0', { p: [s * 0.32, 2.2, 0.72], r: [0.8, 0, -s * 0.2] }),
  ]),
]);
/** Ferramentas e armas, com o cabo ao longo de z e a ponta em +z. */
export const axeGeo = () => merge([
  part(cyl(0.055, 0.07, 1.05, 7), '#8a4f2c', { r: [PI / 2, 0, 0] }),
  part(box(0.36, 0.14, 0.34, 0.03), '#c33d35', { p: [0.1, 0, 0.4] }),
  part(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 12, 1, false, 0, PI), '#e8eef8', { p: [0.22, 0, 0.4], s: [1, 1, 1.05] }),
]);
export const pickGeo = () => merge([
  part(cyl(0.055, 0.07, 1.05, 7), '#8a4f2c', { r: [PI / 2, 0, 0] }),
  ...[1, -1].map(s => part(new THREE.ConeGeometry(0.1, 0.6, 6), '#c9cfe0', { p: [s * 0.3, 0, 0.4], r: [0, 0, -s * (PI / 2 - 0.25)] })),
]);
export const spearGeo = () => merge([
  part(cyl(0.05, 0.05, 1.9, 6), '#8a4f2c', { r: [PI / 2, 0, 0] }),
  part(new THREE.ConeGeometry(0.14, 0.42, 6), '#eef3fb', { p: [0, 0, 1.12], r: [PI / 2, 0, 0] }),
]);
export const swordGeo = (gold = false) => merge([
  part(box(0.13, 0.06, 0.95, 0.03), '#dfe6f5', { p: [0, 0, 0.55], top: '#fff' }),
  part(box(0.42, 0.1, 0.1, 0.03), '#ffb52e', { p: [0, 0, 0.08] }),
  part(cyl(0.05, 0.05, 0.24, 6), gold ? '#7a3fb0' : '#6b3a20', { p: [0, 0, -0.08], r: [PI / 2, 0, 0] }), part(ball(0.08, 6, 5), '#ffb52e', { p: [0, 0, -0.22] }),
]);
export const rubbleGeo = (r: number) => merge([[0, 0, 0.7], [0.5, 0.3, 0.5], [-0.5, 0.4, 0.55], [0.2, -0.55, 0.45], [-0.45, -0.4, 0.6], [0.7, -0.3, 0.4]].map(([x, z, s], i) => part(box(s * r, s * r * 0.5, s * r * 0.8, 0.06), i % 2 ? '#5a5262' : '#6b4a38', { p: [x * r, s * r * 0.18, z * r], r: [i * 0.3, i, 0.25], top: i % 2 ? '#8a8294' : '#8a6248' })));
