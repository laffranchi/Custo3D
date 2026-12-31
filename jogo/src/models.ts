import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Toda a arte é gerada por código: cada modelo vira uma única geometria com cor por vértice.
type V3 = [number, number, number];
interface PartOpts { p?: V3; r?: V3; s?: V3 | number; top?: string }

function part(geo: THREE.BufferGeometry, color: string, o: PartOpts = {}) {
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
const merge = (g: THREE.BufferGeometry[]) => mergeGeometries(g)!;
const box = (w: number, h: number, d: number, r = 0.08) =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const cyl = (r1: number, r2: number, h: number, n = 12) => new THREE.CylinderGeometry(r1, r2, h, n);
const ball = (r: number, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);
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
export const steakGeo = () => merge([
  part(cyl(0.36, 0.36, 0.13, 14), '#fbe3d3', { s: [1.15, 1, 0.9] }),
  part(cyl(0.3, 0.3, 0.17, 14), '#e0475c', { s: [1.15, 1, 0.9] }),
  part(cyl(0.08, 0.08, 0.19, 8), '#fff4e6', { p: [0.14, 0, 0.05] }),
]);
export const gemGeo = () => merge([
  part(new THREE.CylinderGeometry(0.2, 0.32, 0.12, 6), '#9d7bff', { p: [0, 0.07, 0] }),
  part(new THREE.CylinderGeometry(0.32, 0.03, 0.26, 6), '#5b35d6', { p: [0, -0.12, 0], top: '#8a5cff' }),
]);
export const cashGeo = () => merge([
  part(box(0.62, 0.1, 0.36, 0.03), '#35a64a'),
  part(box(0.2, 0.115, 0.37, 0.02), '#d8f5a8'),
]);

// ---------- cenário ----------
export function treeGeo() {
  const tier = (y: number, r: number, h: number, a: string, b: string) => {
    const pts = [[0, h], [r * 0.3, h * 0.86], [r * 0.68, h * 0.42], [r, h * 0.08], [r * 0.93, -0.12], [r * 0.5, 0], [0, 0]]
      .map(([x, yy]) => new THREE.Vector2(x, yy)).reverse();
    return part(new THREE.LatheGeometry(pts, 11), a, { p: [0, y, 0], top: b });
  };
  return merge([
    part(cyl(0.2, 0.28, 0.9, 8), '#a35a38', { p: [0, 0.4, 0] }),
    tier(0.7, 1.15, 1.25, '#14803f', '#2fa548'),
    tier(1.45, 0.92, 1.1, '#1c9444', '#48bb4c'),
    tier(2.15, 0.64, 0.95, '#2aa548', '#84d95a'),
  ]);
}
export const stumpGeo = () => merge([
  part(cyl(0.26, 0.34, 0.36, 9), '#9a5434', { p: [0, 0.16, 0] }),
  part(cyl(0.21, 0.21, 0.04, 9), '#f0b98a', { p: [0, 0.35, 0] }),
]);
export const crystalGeo = () => merge([
  part(new THREE.IcosahedronGeometry(0.75, 0), '#6d7387', { p: [0, 0.1, 0], s: [1.15, 0.6, 1.05] }),
  part(new THREE.CylinderGeometry(0, 0.3, 0.5, 6), '#a98aff', { p: [0, 1.5, 0], top: '#d9caff' }),
  part(new THREE.CylinderGeometry(0.3, 0.24, 1.1, 6), '#5b35d6', { p: [0, 0.7, 0], top: '#a98aff' }),
  part(new THREE.ConeGeometry(0.24, 1.2, 6), '#6b43e6', { p: [0.42, 0.65, 0.1], r: [0.1, 0, -0.5], top: '#c4b0ff' }),
  part(new THREE.ConeGeometry(0.2, 0.95, 6), '#6b43e6', { p: [-0.36, 0.55, 0.25], r: [0.3, 0, 0.5], top: '#c4b0ff' }),
]);
export const fencePost = (x: number, z: number, h: number) => [
  part(cyl(0.25, 0.27, h, 8), '#a85a3a', { p: [x, h / 2, z], top: '#c9764c' }),
  part(new THREE.ConeGeometry(0.25, 0.28, 8), '#e39a68', { p: [x, h + 0.14, z] }),
];
export function fenceGeo(from: [number, number], to: [number, number]) {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.max(1, Math.round(len / 0.52));
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push(...fencePost(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, 1.05 + ((i * 7) % 3) * 0.07));
  }
  return merge(out);
}
/** Portão com o eixo na origem, estendendo-se em +z. */
export const gateGeo = () => merge([
  ...[0.3, 0.95].map(y => part(box(0.14, 0.2, 1.7), '#7c4428', { p: [0, y, 0.85] })),
  part(box(0.12, 0.16, 1.75), '#925233', { p: [0, 0.62, 0.85], r: [0.4, 0, 0] }),
  part(box(0.12, 0.16, 1.75), '#925233', { p: [0, 0.62, 0.85], r: [-0.4, 0, 0] }),
]);
export const railGeo = (len: number) => {
  const out = [part(box(0.12, 0.14, len), '#c98450', { p: [0, 0.6, len / 2] })];
  for (let z = 0; z <= len; z += 2) out.push(part(cyl(0.13, 0.13, 0.85, 7), '#a5633c', { p: [0, 0.42, z] }));
  return merge(out);
};
export const tableGeo = (w: number) => merge([
  part(box(w, 0.2, 1.3), '#7d8296', { p: [0, 0.95, 0], top: '#9aa0b5' }),
  ...[-1, 0, 1].map(i => part(box(0.35, 0.9, 1), '#8c5233', { p: [i * (w / 2 - 0.4), 0.45, 0] })),
]);
export const trayGeo = () => merge([
  part(box(2.1, 0.12, 2.1), '#8d8f9c', { p: [0, 0.03, 0] }),
  part(box(1.8, 0.14, 1.8), '#6b6470', { p: [0, 0.03, 0] }),
]);
export function campfireGeo() {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2;
    out.push(part(new THREE.IcosahedronGeometry(0.27, 0), i % 2 ? '#8b8996' : '#75727f', { p: [Math.cos(a) * 0.8, 0.14, Math.sin(a) * 0.8] }));
  }
  for (let i = 0; i < 3; i++) out.push(part(cyl(0.11, 0.11, 1.05, 7), '#7a4326', { p: [0, 0.25, 0], r: [0, (i * PI) / 3, PI / 2.3] }));
  return merge(out);
}
export function towerGeo() {
  const out: THREE.BufferGeometry[] = [part(box(1.7, 1.5, 1.7, 0.1), '#a06a45', { p: [0, 1, 0], top: '#c98d5f' })];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    out.push(part(box(0.55, 0.95, 0.55), '#777b90', { p: [x * 0.75, 0.45, z * 0.75], top: '#9da2b8' }));
    out.push(part(box(0.5, 0.45, 0.5), '#8a8fa6', { p: [x * 0.72, 1.95, z * 0.72], top: '#b6bbcf' }));
  }
  out.push(part(box(1.5, 0.14, 1.5), '#8a5a3a', { p: [0, 1.78, 0] }));
  return merge(out);
}
export const crossbowGeo = () => merge([
  part(cyl(0.2, 0.28, 0.5, 9), '#585d73', { p: [0, 0.2, 0] }),
  part(box(0.28, 0.24, 1.6), '#1f8a8c', { p: [0, 0.55, 0.1], top: '#35bdb4' }),
  ...[1, -1].flatMap(s => [
    part(box(0.75, 0.16, 0.18), '#f29f2e', { p: [s * 0.36, 0.58, 0.68], r: [0, s * 0.35, 0] }),
    part(box(0.4, 0.14, 0.14), '#ffcb52', { p: [s * 0.82, 0.58, 0.42], r: [0, s * 0.9, 0] }),
  ]),
]);
export const boltGeo = () => merge([
  part(cyl(0.05, 0.05, 0.7, 6), '#7a4326', { r: [PI / 2, 0, 0] }),
  part(new THREE.ConeGeometry(0.13, 0.32, 6), '#dfe6f5', { p: [0, 0, 0.45], r: [PI / 2, 0, 0] }),
]);
export const axeGeo = () => merge([
  part(cyl(0.055, 0.07, 1.05, 7), '#8a4f2c', { r: [PI / 2, 0, 0] }),
  part(box(0.36, 0.14, 0.34, 0.03), '#c33d35', { p: [0.1, 0, 0.4] }),
  part(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 12, 1, false, 0, PI), '#e8eef8', { p: [0.22, 0, 0.4], s: [1, 1, 1.05] }),
]);
export const beltGeo = (len: number) => {
  const out = [part(box(0.95, 0.24, len, 0.04), '#5d6275', { p: [0, 0.12, 0] })];
  for (let z = -len / 2 + 0.2; z < len / 2; z += 0.4) out.push(part(box(0.78, 0.05, 0.22, 0.02), '#8f96ad', { p: [0, 0.26, z] }));
  return merge(out);
};
export const arrowGeo = () => {
  const s = new THREE.Shape();
  s.moveTo(0, 0.75); s.lineTo(0.62, 0); s.lineTo(0.27, 0); s.lineTo(0.27, -0.65); s.lineTo(-0.27, -0.65); s.lineTo(-0.27, 0); s.lineTo(-0.62, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: false });
  g.translate(0, 0, -0.12);
  return merge([part(g, '#ff8a1f', { top: '#ffd23e' })]);
};

// ---------- personagens (frente = +z) ----------
export const hero = {
  body: () => merge([
    part(box(0.72, 0.72, 0.5, 0.2), '#c92f36', { p: [0, 0.95, 0], top: '#e8474a' }),
    part(box(0.74, 0.34, 0.53, 0.14), '#27477d', { p: [0, 0.68, 0] }),
    ...[1, -1].map(s => part(box(0.13, 0.62, 0.54, 0.05), '#27477d', { p: [s * 0.2, 0.98, 0] })),
    part(box(0.6, 0.56, 0.54, 0.22), '#ffcf9f', { p: [0, 1.58, 0] }),
    part(box(0.66, 0.36, 0.42, 0.16), '#e0762b', { p: [0, 1.42, 0.14] }),
    part(ball(0.09, 8, 6), '#f7b27d', { p: [0, 1.6, 0.31] }),
    ...[1, -1].map(s => part(ball(0.055, 8, 6), '#221b26', { p: [s * 0.15, 1.7, 0.27] })),
    part(box(0.68, 0.3, 0.6, 0.12), '#157a73', { p: [0, 1.86, 0] }),
    part(ball(0.31, 12, 8), '#1c958b', { p: [0, 1.94, 0], s: [1, 0.85, 0.95] }),
    part(ball(0.12, 8, 6), '#fff3dc', { p: [0, 2.25, 0] }),
  ]),
  leg: () => merge([
    part(box(0.27, 0.48, 0.3, 0.1), '#27477d', { p: [0, -0.2, 0] }),
    part(box(0.31, 0.2, 0.42, 0.08), '#6b3a20', { p: [0, -0.46, 0.05] }),
  ]),
  arm: () => merge([
    part(box(0.22, 0.5, 0.24, 0.1), '#d93b40', { p: [0, -0.2, 0] }),
    part(ball(0.14, 8, 6), '#ffcf9f', { p: [0, -0.48, 0] }),
  ]),
};
/** Aldeão, lenhador ou mineiro: mesma forma, cores e chapéu diferentes. */
export function folkGeo(shirt: string, hat: 'capuz' | 'palha' | 'capacete', hatColor: string) {
  const g = [
    part(box(0.62, 0.72, 0.44, 0.18), shirt, { p: [0, 0.82, 0] }),
    part(box(0.64, 0.12, 0.46, 0.04), '#5b3a26', { p: [0, 0.62, 0] }),
    part(ball(0.29), '#f6c497', { p: [0, 1.42, 0] }),
    ...[1, -1].map(s => part(ball(0.045, 6, 5), '#221b26', { p: [s * 0.11, 1.45, 0.265] })),
    ...[1, -1].map(s => part(box(0.17, 0.46, 0.2, 0.07), shirt, { p: [s * 0.4, 0.85, 0.08], r: [-0.4, 0, 0] })),
  ];
  if (hat === 'capuz') g.push(part(ball(0.34), hatColor, { p: [0, 1.5, -0.08] }));
  if (hat === 'palha') g.push(part(cyl(0.52, 0.55, 0.07, 14), hatColor, { p: [0, 1.6, 0] }), part(cyl(0.24, 0.3, 0.26, 12), hatColor, { p: [0, 1.74, 0] }));
  if (hat === 'capacete') g.push(part(ball(0.34), hatColor, { p: [0, 1.56, -0.02], s: [1, 0.8, 1] }), part(cyl(0.38, 0.38, 0.05, 12), hatColor, { p: [0, 1.56, 0.05] }), part(ball(0.09), '#fff7b0', { p: [0, 1.68, 0.3] }));
  return merge(g);
}
export const smallLegGeo = () => merge([part(box(0.2, 0.45, 0.24, 0.07), '#4b3a3a', { p: [0, -0.2, 0.02] })]);
export const bearGeo = () => merge([
  part(box(1.15, 1, 1.75, 0.42), '#5e3323', { p: [0, 0.98, -0.1], top: '#8a5036' }),
  part(box(1, 0.6, 0.8, 0.28), '#84492f', { p: [0, 1.28, 0.38] }),
  part(box(0.82, 0.72, 0.7, 0.28), '#7a432c', { p: [0, 1.22, 1], top: '#95583b' }),
  part(box(0.44, 0.34, 0.4, 0.13), '#c99266', { p: [0, 1.08, 1.4] }),
  part(ball(0.1, 8, 6), '#241a1c', { p: [0, 1.2, 1.6] }),
  ...[1, -1].flatMap(s => [
    part(ball(0.17, 8, 6), '#6b3a27', { p: [s * 0.34, 1.62, 0.88] }),
    part(ball(0.09, 6, 5), '#c99266', { p: [s * 0.34, 1.64, 0.97] }),
    part(ball(0.065, 6, 5), '#fff', { p: [s * 0.2, 1.33, 1.34] }),
    part(ball(0.045, 6, 5), '#1c1416', { p: [s * 0.2, 1.33, 1.38] }),
    part(box(0.24, 0.06, 0.08, 0.02), '#3a2018', { p: [s * 0.2, 1.43, 1.33], r: [0, 0, s * 0.35] }),
  ]),
  part(ball(0.15, 8, 6), '#5e3323', { p: [0, 1.15, -1] }),
]);
export const bearLegGeo = () => merge([
  part(box(0.36, 0.66, 0.4, 0.14), '#5a3122', { p: [0, -0.27, 0] }),
  part(box(0.4, 0.18, 0.5, 0.08), '#472519', { p: [0, -0.55, 0.05] }),
]);
export const crownGeo = () => {
  const g = [part(cyl(0.34, 0.32, 0.2, 12), '#ffc52e')];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; g.push(part(new THREE.ConeGeometry(0.11, 0.3, 5), '#ffd95c', { p: [Math.cos(a) * 0.28, 0.2, Math.sin(a) * 0.28] })); }
  return merge(g);
};
