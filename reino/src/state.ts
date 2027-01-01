import type * as THREE from 'three';
import { SIDE, type Build, type Cost, type Kind, type Order, type Res, type Side, type UKind } from './config';

// Formas dos dados e contas pequenas usadas por todos os assuntos do jogo.
export interface Vec { x: number; z: number }
export type NodeKind = 'tree' | 'bush' | 'rock' | 'gold' | 'crop';
/** Fonte de recurso no mapa: cresce de novo depois de colhida. */
export interface Node extends Vec { kind: NodeKind; res: Res; hp: number; full: number; give: number; regrow: number; shake: number; grow: number; s: number; ry: number; site?: string; by: Villager | null }
export interface Villager extends Vec { job: string | null; node: Node | null; t: number; carry: number; ry: number; walk: number; hidden: boolean; look: number }
export interface Unit extends Vec {
  foe: boolean; kind: UKind; hp: number; max: number; pow: number; ry: number; walk: number; cd: number; swing: number; flash: number; seen: number; dead: number; kx: number; kz: number;
  think: number; aim: Target | null; side: Side; slot: number;
  /** Guarda de acampamento (índice) ou da fortaleza (9); -1 para quem marcha. */
  camp: number; hx: number; hz: number;
}
export interface Struct extends Vec { id: string; kind: Kind | 'camp' | 'fort'; b: Build | null; foe: boolean; r: number; hp: number; max: number; root: THREE.Group; mesh: THREE.Mesh | null; ruin: boolean; fix: number; flash: number; cd: number; camp: number; calm: number }
export interface Leader extends Vec { ry: number; hp: number; max: number; hurt: number; walk: number; vx: number; vz: number; swing: number; cd: number; dead: number; flash: number; drop: number; safe: number; tool: 'axe' | 'pick' | 'sword' }
export type Target = Unit | Struct | Leader | Villager;
export interface Wall { k: Side; hp: number; broken: boolean; calm: number; pressed: boolean; flash: number; root: THREE.Group; mesh: THREE.Mesh | null; doors: THREE.Object3D[]; open: number }
export interface Shot { x: number; y: number; z: number; sx: number; sz: number; t: number; dur: number; at: Target | Side; ax: number; az: number; foe: boolean; kind: 'arrow' | 'stone'; from: UKind | 'tower'; dmg: number; raze: number; splash: number }
export interface Deer extends Vec { hp: number; ry: number; walk: number; dead: number; scare: number; tx: number; tz: number; rest: number }
export interface Item { k: Res; x: number; y: number; z: number; fx: number; fy: number; fz: number; t: number; dur: number; to: () => [number, number, number]; done?: () => void; ry: number }
export interface Ground extends Vec { k: Res; y: number; vy: number; vx: number; vz: number; age: number }
export interface Chip { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; c: string; g: number }
export type PadKind = 'build' | 'era' | 'villager' | 'train' | 'work' | 'market' | 'smith';
export interface Pad { key: string; kind: PadKind; id: string; name: string; icon: string; cost: Cost; paid: Cost; x: number; z: number; group: THREE.Group; fill: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; shown: string; pop: number; dwell: number; zoom: number }
export interface Wave { n: number; sides: Side[]; foes: { k: UKind; side: Side }[]; last: boolean }

export interface Save {
  v: 1; level: number; era: number; stock: Record<Res, number>; carry: Record<Res, number>; built: string[]; ruins: string[]; paid: Record<string, Cost>;
  jobs: (string | null)[]; army: Partial<Record<UKind, number>>; smith: number; wave: number; next: Wave | null; center: number; walls: number[]; camps: number[]; fort: number; streak: number; finale: boolean; order: Order;
}

export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const pickOf = <T>(l: T[]) => l[(Math.random() * l.length) | 0];
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const turn = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, t);
export const zero = (): Record<Res, number> => ({ food: 0, wood: 0, stone: 0, gold: 0 });
export const nearest = <T extends Vec>(l: T[], p: Vec, ok: (o: T) => boolean = () => true, max = 1e9) => { let b: T | null = null, bd = max; for (const o of l) { const d = Math.abs(o.x - p.x) < bd ? dist(o, p) : 1e9; if (d < bd && ok(o)) { bd = d; b = o; } } return b; };
export const circle = (p: Vec, x: number, z: number, r: number) => {
  const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
  if (d < r) { const k = d < 1e-3 ? 1 : r / d; p.x = x + (d < 1e-3 ? 0 : dx) * k; p.z = z + (d < 1e-3 ? r : dz * k); }
};
export const isUnit = (t: Target): t is Unit => 'pow' in t;
export const isStruct = (t: Target): t is Struct => 'ruin' in t;

// ---------- lados da vila ----------
export const sideOf = (p: Vec): Side => Math.abs(p.x) > Math.abs(p.z) ? (p.x > 0 ? 'e' : 'w') : p.z > 0 ? 's' : 'n';
export const along = (p: Vec, s: Side) => SIDE[s].dx ? p.z : p.x;
/** Quanto passou da linha da muralha: positivo do lado de fora. */
export const depth = (p: Vec, s: Side, H: number) => p.x * SIDE[s].dx + p.z * SIDE[s].dz - H;
export const sidePoint = (s: Side, al: number, d: number, H: number): Vec => ({ x: SIDE[s].dx * (H + d) + (SIDE[s].dx ? 0 : al), z: SIDE[s].dz * (H + d) + (SIDE[s].dz ? 0 : al) });
