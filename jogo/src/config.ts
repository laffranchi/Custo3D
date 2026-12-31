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
export const TOWERS: [number, number][] = [[-3.2, -7.4], [4.2, -7.4]];
export const BELTS: Record<Res, [number, number][]> = {
  wood: [[-7.2, -6], [-7.2, 7.2], [-3.2, 7.2]],
  meat: [[0.5, -6], [0.5, 7.9]],
  gem: [[7.4, -0.6], [7.4, 1.2], [3.5, 1.2], [3.5, 7.9]],
};
export const MINE = { x0: H + 1.6, x1: H + 12, z0: -8, z1: 7 };

export interface Upgrade {
  id: string; name: string; icon: string; cost: number; at: [number, number];
  after: string[]; pay?: 'wood';
}
/** Ordem = prioridade da seta-guia. */
export const UPGRADES: Upgrade[] = [
  { id: 'base', name: 'Construir a vila', icon: 'expand', cost: 9, at: [0, 0], after: [], pay: 'wood' },
  { id: 'axe2', name: 'Segundo machado', icon: 'axe', cost: 20, at: [6, 3.3], after: ['base'] },
  { id: 'tower1', name: 'Torre de besta', icon: 'bow', cost: 50, at: [-3.2, -7.1], after: ['axe2'] },
  { id: 'tower2', name: 'Segunda torre', icon: 'bow', cost: 50, at: [4.2, -7.1], after: ['tower1'] },
  { id: 'jacks', name: 'Contratar lenhadores', icon: 'worker', cost: 80, at: [-5.2, -4], after: ['tower1'] },
  { id: 'beltWood', name: 'Esteira de lenha', icon: 'belt', cost: 100, at: [-5, 3.8], after: ['jacks'] },
  { id: 'axe3', name: 'Terceiro machado', icon: 'axe', cost: 120, at: [6, 3.3], after: ['tower2'] },
  { id: 'beltMeat', name: 'Esteira de carne', icon: 'belt', cost: 120, at: [-1.6, 3.8], after: ['beltWood', 'tower2'] },
  { id: 'boots', name: 'Botas velozes', icon: 'boot', cost: 150, at: [2.2, -3.6], after: ['axe3'] },
  { id: 'mine', name: 'Abrir a mina', icon: 'gem', cost: 250, at: [7, -4.8], after: ['beltMeat', 'axe3'] },
  { id: 'axe4', name: 'Quarto machado', icon: 'axe', cost: 300, at: [6, 3.3], after: ['mine'] },
  { id: 'miners', name: 'Contratar mineiros', icon: 'pick', cost: 300, at: [4.8, -1.4], after: ['mine'] },
  { id: 'beltGem', name: 'Esteira de cristais', icon: 'belt', cost: 300, at: [4.8, -1.4], after: ['miners'] },
  { id: 'fire', name: 'Flechas de fogo', icon: 'flame', cost: 400, at: [2.2, -3.6], after: ['boots', 'miners'] },
  { id: 'cashier', name: 'Tesoureiro automático', icon: 'cash', cost: 400, at: [6, 3.3], after: ['axe4', 'beltGem'] },
  { id: 'boss', name: 'Desafiar o Urso-Rei', icon: 'crown', cost: 900, at: [-1.4, -3.8], after: ['fire', 'cashier'] },
];
