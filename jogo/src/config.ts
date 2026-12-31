export type Res = 'wood' | 'meat' | 'gem';
export const RES: Res[] = ['wood', 'meat', 'gem'];
/** Metade do lado da vila. */
export const H = 9;
export const GATE_Z = 3, GATE_W = 1.7;
export const LANE: Record<Res, number> = { wood: -2.5, meat: 0.5, gem: 3.5 };
export const PRICE: Record<Res, number> = { wood: 1, meat: 2, gem: 4 };
export const PILE: Record<Res, [number, number]> = { wood: [-7.2, -7.2], meat: [0.5, -7.2], gem: [7.4, -1.6] };
export const CASH: [number, number] = [7, 6.6];
export const FIRE: [number, number] = [-3, 0];
/** Avanço da linha de frente (norte) a cada expansão. */
export const FRONT = [H, 16, 23];
export const TOWER_X = [-3.2, 4.2, -7, 7.2, 0.5];
export const CALM = 45, HORDE_MAX = 80;
export const BELTS: Record<Res, [number, number][]> = {
  wood: [[-7.2, -6], [-7.2, 7.2], [-3.2, 7.2]],
  meat: [[0.5, -6], [0.5, 7.9]],
  gem: [[7.4, -0.6], [7.4, 1.2], [3.5, 1.2], [3.5, 7.9]],
};
export const MINE = { x0: H + 1.6, x1: H + 12, z0: -8, z1: 7 };

export interface Upgrade {
  id: string; name: string; icon: string; cost: number; at: [number, number];
  after?: string[]; pay?: 'wood';
  /** z contado a partir da muralha norte, que muda de lugar nas expansões. */
  front?: boolean;
  /** Pode ser comprada sem limite, cada vez mais cara. */
  repeat?: boolean;
}
const AXE: [number, number] = [6, 3.3], EAST: [number, number] = [4.8, -1.4], ARMY: [number, number] = [2.7, -4.2];
/** Duas trilhas: só a próxima melhoria de cada uma fica na tela. */
export const ECONOMY: Upgrade[] = [
  { id: 'base', name: 'Construir a vila', icon: 'expand', cost: 9, at: [0, 0], pay: 'wood' },
  { id: 'axe2', name: 'Segundo machado', icon: 'axe', cost: 20, at: AXE },
  { id: 'jacks', name: 'Lenhadores contratados', icon: 'worker', cost: 80, at: [-5.2, -4], after: ['tower1'] },
  { id: 'beltWood', name: 'Esteira de lenha', icon: 'belt', cost: 100, at: [-5, 3.8] },
  { id: 'axe3', name: 'Terceiro machado', icon: 'axe', cost: 120, at: AXE },
  { id: 'beltMeat', name: 'Esteira de carne', icon: 'belt', cost: 120, at: [-1.6, 3.8] },
  { id: 'boots', name: 'Botas velozes', icon: 'boot', cost: 150, at: [-1.4, -3.8] },
  { id: 'mine', name: 'Mina aberta', icon: 'gem', cost: 250, at: [7, -4.8] },
  { id: 'miners', name: 'Mineiros contratados', icon: 'pick', cost: 300, at: EAST },
  { id: 'axe4', name: 'Quarto machado', icon: 'axe', cost: 300, at: AXE },
  { id: 'beltGem', name: 'Esteira de cristais', icon: 'belt', cost: 300, at: EAST },
  { id: 'cashier', name: 'Tesoureiro automático', icon: 'cash', cost: 400, at: AXE },
  { id: 'market', name: 'Mercado melhor: +15% nas vendas', icon: 'cash', cost: 500, at: AXE, repeat: true },
];
export const ARMY_UP: Upgrade[] = [
  { id: 'tower1', name: 'Torre de besta', icon: 'bow', cost: 50, at: [TOWER_X[0], 1.9], front: true, after: ['axe2'] },
  { id: 'tower2', name: 'Segunda torre', icon: 'bow', cost: 50, at: [TOWER_X[1], 1.9], front: true },
  { id: 'hunters', name: 'Dois caçadores', icon: 'hunter', cost: 90, at: ARMY },
  { id: 'wall2', name: 'Muralha de pedra', icon: 'wall', cost: 160, at: ARMY },
  { id: 'expand1', name: 'Vila expandida', icon: 'expand', cost: 250, at: ARMY },
  { id: 'hunters2', name: 'Mais dois caçadores', icon: 'hunter', cost: 260, at: ARMY },
  { id: 'fire', name: 'Torres: flechas de fogo', icon: 'flame', cost: 320, at: ARMY },
  { id: 'tower3', name: 'Terceira torre', icon: 'bow', cost: 340, at: [TOWER_X[2], 1.9], front: true },
  { id: 'hbow', name: 'Caçadores: bestas', icon: 'xbow', cost: 380, at: ARMY },
  { id: 'tower4', name: 'Quarta torre', icon: 'bow', cost: 420, at: [TOWER_X[3], 1.9], front: true },
  { id: 'expand2', name: 'Vila expandida', icon: 'expand', cost: 600, at: ARMY },
  { id: 'wall3', name: 'Muralha de ferro', icon: 'wall', cost: 650, at: ARMY },
  { id: 'hunters3', name: 'Mais dois caçadores', icon: 'hunter', cost: 700, at: ARMY },
  { id: 'cannon', name: 'Torres: canhões', icon: 'cannon', cost: 900, at: ARMY },
  { id: 'tower5', name: 'Quinta torre', icon: 'cannon', cost: 900, at: [TOWER_X[4], 1.9], front: true },
  { id: 'hgun', name: 'Caçadores: bacamartes', icon: 'gun', cost: 1000, at: ARMY },
  { id: 'forge', name: 'Forja: +20% de dano militar', icon: 'anvil', cost: 1000, at: ARMY, repeat: true },
];

export type Foe = 'bear' | 'wolf' | 'boar' | 'iron' | 'white' | 'king';
/** hp multiplica a força da horda; wall é o dano por segundo na muralha. */
export const FOES: Record<Foe, { hp: number; sp: number; s: number; meat: number; dmg: number; wall: number; from: number; intro: string }> = {
  bear: { hp: 1, sp: 1, s: 1, meat: 3, dmg: 9, wall: 3, from: 1, intro: 'Defenda a muralha!' },
  wolf: { hp: 0.45, sp: 1.8, s: 1, meat: 1, dmg: 6, wall: 2, from: 2, intro: 'Lobos: rápidos e em bando' },
  boar: { hp: 0.9, sp: 1.35, s: 1, meat: 2, dmg: 11, wall: 8, from: 4, intro: 'Javalis: derrubam muralhas' },
  iron: { hp: 2.6, sp: 0.8, s: 1.12, meat: 4, dmg: 12, wall: 6, from: 6, intro: 'Ursos blindados: aguentam muito' },
  white: { hp: 8, sp: 0.75, s: 1.6, meat: 12, dmg: 16, wall: 12, from: 5, intro: 'Um Urso-Branco gigante!' },
  king: { hp: 26, sp: 0.7, s: 2.1, meat: 40, dmg: 20, wall: 18, from: 10, intro: 'O Urso-Rei chegou!' },
};
