import * as THREE from 'three';
import { ball, box, cyl, merge, part } from './models';
import type { UKind } from './config';

// Personagens, sempre de frente para +z. A era muda roupa, capacete e escudo.
type G = THREE.BufferGeometry;
const PI = Math.PI, SKIN = '#f6c497', EYE = '#221b26';
interface Pal { a: string; b: string; trim: string }
const US: Pal = { a: '#2f6fd0', b: '#1f4a94', trim: '#ffc52e' }, THEM: Pal = { a: '#c2333c', b: '#7d1f2c', trim: '#2f2833' };
const METAL = ['#b98a5a', '#a98a62', '#9aa3ba', '#dfe6f5'], MTOP = ['#d6a870', '#cfae7e', '#d5ddf0', '#ffffff'];

const helmet = (e: number, p: Pal, y: number, z = 0): G[] => {
  if (e === 0) return [part(ball(0.33), p.b, { p: [0, y + 0.13, z - 0.03], s: [1, 0.72, 1.05] })];
  const g = [part(ball(0.35), METAL[e], { p: [0, y + 0.12, z - 0.02], s: [1, 0.85, 1], top: MTOP[e] }), part(cyl(e === 1 ? 0.47 : 0.37, e === 1 ? 0.49 : 0.38, 0.07, 12), METAL[e], { p: [0, y + 0.12, z] })];
  if (e > 1) g.push(part(box(0.08, 0.28, 0.1, 0.02), METAL[e], { p: [0, y, z + 0.31] }));
  if (e > 2) g.push(part(box(0.14, 0.34, 0.6, 0.06), p.a, { p: [0, y + 0.5, z - 0.06] }), part(cyl(0.385, 0.385, 0.08, 12), p.trim, { p: [0, y + 0.08, z] }));
  return g;
};
/** Tronco, cabeça e braços. `y` levanta a figura, para quem vai montado. */
function bust(e: number, p: Pal, y = 0, z = 0, cloth = p.a): G[] {
  const g = [
    part(box(0.64, 0.74, 0.46, 0.18), e === 2 ? METAL[2] : e === 3 ? METAL[3] : cloth, { p: [0, y + 0.82, z], top: e > 1 ? MTOP[e] : undefined }),
    part(ball(0.29), SKIN, { p: [0, y + 1.42, z] }),
    ...[1, -1].map(s => part(ball(0.045, 6, 5), EYE, { p: [s * 0.11, y + 1.43, z + 0.265] })),
    ...[1, -1].map(s => part(box(0.18, 0.46, 0.2, 0.07), e > 2 ? METAL[3] : cloth, { p: [s * 0.41, y + 0.85, z + 0.08], r: [-0.4, 0, 0] })),
    part(box(0.67, 0.12, 0.49, 0.04), e > 2 ? p.trim : '#5b3a26', { p: [0, y + 0.62, z] }),
  ];
  if (e > 1) g.push(part(box(0.44, 0.66, 0.5, 0.06), cloth, { p: [0, y + 0.76, z] })); // tabardo sobre a malha
  if (e > 2) for (const s of [1, -1]) g.push(part(ball(0.19, 8, 6), p.trim, { p: [s * 0.4, y + 1.1, z], s: [1, 0.75, 1] }));
  return g;
}
const round = (p: Pal, e: number): G[] => [
  part(cyl(0.42, 0.42, 0.1, 14), e > 1 ? METAL[e] : '#8a4f2c', { p: [-0.5, 0.95, 0.24], r: [PI / 2, 0, 0.35] }), part(cyl(0.33, 0.33, 0.13, 14), p.a, { p: [-0.5, 0.95, 0.24], r: [PI / 2, 0, 0.35] }), part(ball(0.11, 7, 5), p.trim, { p: [-0.52, 0.95, 0.31] })];
const kite = (p: Pal, e: number): G[] => [part(box(0.62, 0.85, 0.1, 0.05), e > 2 ? p.trim : METAL[2], { p: [-0.5, 0.95, 0.26], r: [0, -0.3, 0] }), part(box(0.5, 0.73, 0.13, 0.05), p.a, { p: [-0.5, 0.95, 0.27], r: [0, -0.3, 0] }), part(box(0.1, 0.72, 0.15, 0.02), '#fff', { p: [-0.5, 0.95, 0.27], r: [0, -0.3, 0] }), part(box(0.5, 0.1, 0.15, 0.02), '#fff', { p: [-0.5, 1.02, 0.27], r: [0, -0.3, 0] })];
const cape = (c: string, y = 0, z = 0): G => part(box(0.66, 1, 0.1, 0.04), c, { p: [0, y + 0.72, z - 0.32], r: [0.14, 0, 0] });

export function unitGeo(kind: UKind, e: number, foe: boolean): THREE.BufferGeometry {
  const p = foe ? THEM : US;
  switch (kind) {
    case 'spear': return merge([...bust(e, p), ...helmet(e, p, 1.42), ...round(p, e)]);
    case 'sword': return merge([...bust(Math.max(2, e), p), ...kite(p, e), part(cyl(0.34, 0.33, 0.52, 10), METAL[Math.max(2, e)], { p: [0, 1.46, 0], top: MTOP[3] }), part(box(0.44, 0.07, 0.1, 0.02), '#221b26', { p: [0, 1.5, 0.3] }), part(box(0.12, 0.4, 0.5, 0.05), p.a, { p: [0, 1.82, -0.05] })]);
    case 'archer': {
      const hood = foe ? '#6b2a34' : '#2f8a4a', tunic = foe ? '#8f3540' : '#3fa05a';
      return merge([...bust(Math.min(1, e), p, 0, 0, tunic), part(ball(0.35), hood, { p: [0, 1.5, -0.08] }), part(new THREE.ConeGeometry(0.2, 0.42, 7), hood, { p: [0, 1.72, -0.32], r: [-1, 0, 0] }), part(cyl(0.14, 0.11, 0.66, 8), e > 2 ? p.trim : '#8a4f2c', { p: [-0.1, 1, -0.32], r: [0, 0, 0.35] }), ...[0, 1, 2].map(i => part(cyl(0.02, 0.02, 0.3, 4), '#fff', { p: [-0.28 + i * 0.07, 1.42, -0.32], r: [0, 0, 0.35] })), ...(e > 1 ? [part(box(0.5, 0.4, 0.5, 0.08), METAL[e], { p: [0, 0.95, 0], top: MTOP[e] })] : [])]);
    }
    case 'scout': return merge([...bust(0, p, 0, 0, '#8a6a4a'), part(ball(0.34), '#5b3a3a', { p: [0, 1.5, -0.06] }), part(box(0.6, 0.16, 0.54, 0.06), p.a, { p: [0, 1.17, 0] }), part(box(0.16, 0.4, 0.08, 0.03), p.a, { p: [0.14, 0.98, -0.28], r: [0.3, 0, 0.2] }), part(cyl(0.3, 0.3, 0.09, 10), '#7a4326', { p: [-0.46, 0.9, 0.2], r: [PI / 2, 0, 0.3] })]);
    case 'general': return merge([...bust(3, { ...p, trim: '#ffc52e' }), cape('#8a1f2c'), ...helmet(3, { ...p, a: '#e02f3a', trim: '#ffc52e' }, 1.42), ...[1, -1].map(s => part(new THREE.ConeGeometry(0.1, 0.5, 6), '#fff4dc', { p: [s * 0.42, 1.78, 0], r: [0, 0, -s * 0.7] })), ...kite({ ...p, trim: '#ffc52e' }, 3)]);
    case 'cav': {
      const coat = foe ? '#4a3a44' : '#b9743f', top = foe ? '#75606c' : '#d99a5c';
      return merge([
        part(box(0.72, 0.72, 1.55, 0.3), coat, { p: [0, 1.02, -0.1], top }), part(box(0.4, 0.95, 0.46, 0.16), coat, { p: [0, 1.5, 0.72], r: [0.45, 0, 0], top }), part(box(0.38, 0.38, 0.72, 0.14), top, { p: [0, 1.95, 1.05], r: [0.3, 0, 0] }),
        part(box(0.14, 0.9, 0.3, 0.05), '#2f242b', { p: [0, 1.72, 0.45], r: [0.45, 0, 0] }), part(box(0.16, 0.7, 0.2, 0.07), '#2f242b', { p: [0, 0.95, -0.98], r: [-0.35, 0, 0] }),
        ...[1, -1].flatMap(s => [part(ball(0.05, 6, 5), EYE, { p: [s * 0.2, 2.04, 1.1] }), part(new THREE.ConeGeometry(0.08, 0.22, 5), coat, { p: [s * 0.12, 2.22, 0.82] })]),
        part(box(0.8, e > 1 ? 0.75 : 0.2, 0.85, 0.08), p.a, { p: [0, e > 1 ? 1.08 : 1.34, -0.15] }), ...(e > 2 ? [part(box(0.44, 0.34, 0.5, 0.1), METAL[3], { p: [0, 2.05, 1], r: [0.3, 0, 0], top: '#fff' }), part(box(0.84, 0.1, 0.9, 0.03), p.trim, { p: [0, 0.75, -0.15] })] : []),
        ...bust(Math.max(1, e), p, 0.85, -0.15), ...helmet(Math.max(1, e), p, 2.27, -0.15), ...[1, -1].map(s => part(box(0.2, 0.5, 0.26, 0.07), '#4b3a3a', { p: [s * 0.42, 1.16, 0] })),
      ]);
    }
    case 'ram': return merge([
      part(cyl(0.24, 0.24, 2.7, 9), '#8a4f2c', { p: [0, 0.75, 0.35], r: [PI / 2, 0, 0], top: '#a5633c' }), part(cyl(0.3, 0.2, 0.5, 9), '#565c74', { p: [0, 0.75, 1.75], r: [PI / 2, 0, 0], top: '#a9aec0' }),
      ...[1, -1].flatMap(s => [part(box(1.05, 0.16, 2.2, 0.05), e > 2 ? p.a : '#a5633c', { p: [s * 0.42, 1.68, 0], r: [0, 0, -s * 0.75], top: e > 2 ? undefined : '#d6935c' }), ...[0.75, -0.75].flatMap(z => [part(cyl(0.38, 0.38, 0.16, 12), '#7a4326', { p: [s * 0.82, 0.38, z], r: [0, 0, PI / 2] }), part(cyl(0.12, 0.12, 0.2, 8), p.trim, { p: [s * 0.84, 0.38, z], r: [0, 0, PI / 2] }), part(box(0.14, 1.2, 0.14, 0.03), '#7a4326', { p: [s * 0.66, 0.9, z] })])]),
      part(box(0.5, 0.5, 0.05, 0.02), p.a, { p: [0, 2.35, -0.9] }), part(cyl(0.04, 0.04, 0.9, 5), '#3a2a24', { p: [-0.25, 2.15, -0.9] }),
    ]);
    case 'cata': return merge([
      ...[1, -1].flatMap(s => [part(box(0.18, 0.24, 2.2, 0.05), '#8a4f2c', { p: [s * 0.55, 0.5, 0], top: '#c98450' }), ...[0.8, -0.8].map(z => part(cyl(0.4, 0.4, 0.16, 12), '#7a4326', { p: [s * 0.76, 0.4, z], r: [0, 0, PI / 2] })), part(box(0.18, 1.3, 0.18, 0.04), '#a5633c', { p: [s * 0.55, 1.1, 0.3], r: [-0.2, 0, 0] })]),
      part(cyl(0.1, 0.1, 1.3, 8), '#565c74', { p: [0, 1.6, 0.42], r: [0, 0, PI / 2] }), part(box(0.16, 0.16, 2.1, 0.04), '#c98450', { p: [0, 1.25, -0.4], r: [-0.42, 0, 0] }), part(ball(0.34, 9, 7), '#7a4326', { p: [0, 0.95, -1.35], s: [1, 0.6, 1] }), part(ball(0.27, 8, 6), '#8a8fa4', { p: [0, 1.15, -1.35], top: '#c9cdda' }), part(box(1.2, 0.2, 0.2, 0.05), p.a, { p: [0, 0.55, 1.1] }),
    ]);
  }
}
export const horseLegGeo = () => merge([part(box(0.22, 0.66, 0.26, 0.08), '#5b3a2c', { p: [0, -0.3, 0] }), part(box(0.24, 0.16, 0.3, 0.05), '#2b2024', { p: [0, -0.6, 0.02] })]);

const lordCloth = ['#2f6fd0', '#2f6fd0', '#2f6fd0', '#3a4fc4'];
/** Líder da vila: começa como chefe de aldeia e termina como imperador. */
export const lord = {
  body: (e: number) => {
    const c = lordCloth[e], g = [
      part(box(0.74, 0.74, 0.5, 0.2), c, { p: [0, 0.95, 0], top: '#4f8fe8' }), part(box(0.77, 0.14, 0.54, 0.05), e > 1 ? '#ffc52e' : '#6b3a20', { p: [0, 0.72, 0] }),
      part(box(0.6, 0.56, 0.54, 0.22), '#ffcf9f', { p: [0, 1.58, 0] }), part(box(0.66, 0.34, 0.42, 0.16), '#8a5a34', { p: [0, 1.41, 0.14] }), part(ball(0.09, 8, 6), '#f7b27d', { p: [0, 1.6, 0.31] }),
      ...[1, -1].map(s => part(ball(0.055, 8, 6), EYE, { p: [s * 0.15, 1.7, 0.27] })),
      part(box(0.86, 1.15, 0.12, 0.05), ['#8a5a34', '#c2333c', '#c2333c', '#7a2fb0'][e], { p: [0, 0.85, -0.33], r: [0.12, 0, 0] }),
      part(ball(0.33, 12, 8), '#8a5a34', { p: [0, 1.86, -0.05], s: [1, 0.7, 1] }),
    ];
    if (e === 0) g.push(part(cyl(0.34, 0.34, 0.1, 12), '#d9982e', { p: [0, 1.86, 0] }), part(new THREE.ConeGeometry(0.08, 0.5, 5), '#fff', { p: [0.3, 2.1, -0.1], r: [-0.3, 0, -0.35] }));
    if (e === 1) g.push(part(ball(0.36, 12, 8), '#9aa3ba', { p: [0, 1.9, -0.02], s: [1, 0.8, 1], top: '#eef3fb' }), part(cyl(0.38, 0.38, 0.09, 12), '#ffc52e', { p: [0, 1.88, 0] }));
    if (e > 1) {
      g.push(part(cyl(0.36, 0.33, 0.24, 12), '#ffb52e', { p: [0, 2, 0], top: '#ffe066' }), ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * PI * 2; return part(new THREE.ConeGeometry(0.1, 0.28, 5), '#ffd95c', { p: [Math.sin(a) * 0.3, 2.22, Math.cos(a) * 0.3] }); }), part(ball(0.07, 6, 5), '#e0263c', { p: [0, 2, 0.35] }));
      for (const s of [1, -1]) g.push(part(ball(0.23, 9, 7), e > 2 ? '#ffc52e' : '#c9cfe0', { p: [s * 0.44, 1.26, 0], s: [1, 0.7, 1], top: '#fff' }));
    }
    if (e > 2) g.push(part(box(0.9, 0.2, 0.5, 0.09), '#fff4e6', { p: [0, 1.3, -0.1] }));
    return merge(g);
  },
  leg: (e: number) => merge([part(box(0.27, 0.48, 0.3, 0.1), e > 1 ? '#9aa3ba' : '#5b3a26', { p: [0, -0.2, 0] }), part(box(0.31, 0.2, 0.42, 0.08), '#4a2c1c', { p: [0, -0.46, 0.05] })]),
  arm: (e: number) => merge([part(box(0.22, 0.5, 0.24, 0.1), e > 1 ? '#c9cfe0' : lordCloth[e], { p: [0, -0.2, 0] }), part(ball(0.14, 8, 6), '#ffcf9f', { p: [0, -0.48, 0] })]),
};
