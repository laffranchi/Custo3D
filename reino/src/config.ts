// Regras, custos, posições e textos. Mexer no equilíbrio do jogo começa por aqui.
export type Res = 'food' | 'wood' | 'stone' | 'gold';
export const RES: Res[] = ['food', 'wood', 'stone', 'gold'];
export const RES_NAME: Record<Res, string> = { food: 'comida', wood: 'madeira', stone: 'pedra', gold: 'ouro' };
export type Cost = Partial<Record<Res, number>>;
export type Spot = [number, number];

/** Lados da vila. Na tela, girada 45°, o norte (-z) aparece em cima à direita: é o nordeste de quem joga. */
export type Side = 'n' | 'w' | 'e' | 's';
export const SIDES: Side[] = ['n', 'w', 'e', 's'];
export const SIDE: Record<Side, { dx: number; dz: number; name: string; angle: number }> = {
  n: { dx: 0, dz: -1, name: 'nordeste', angle: 56 }, w: { dx: -1, dz: 0, name: 'noroeste', angle: -56 },
  e: { dx: 1, dz: 0, name: 'sudeste', angle: 124 }, s: { dx: 0, dz: 1, name: 'sudoeste', angle: -124 },
};

// ---------- eras ----------
/** Metade do lado da vila em cada era. */
export const HALF = [12, 17, 22, 22];
export const BAG = [30, 40, 50, 60];
export const CENTER_HP = [420, 750, 1250, 2000];
/** Produção dos aldeões em cada era. */
export const YIELD = [1.3, 1.65, 2, 2.4];
export const ERAS: { name: string; cost: Cost; need: string[]; gains: string }[] = [
  { name: 'Vilarejo', cost: {}, need: [], gains: '' },
  { name: 'Feudo', cost: { food: 110, wood: 60 }, need: ['farm1', 'barracks'], gains: 'Pedra, arqueiros, muralha e torres' },
  { name: 'Castelo', cost: { food: 340, gold: 130 }, need: ['archery', 'market', 'wall1'], gains: 'Cavalaria, espadachins, ferraria e castelo' },
  { name: 'Império', cost: { food: 750, gold: 420 }, need: ['stable', 'smith'], gains: 'Armas de cerco e soldados de elite' },
];
export const ERA_PAD: Spot = [5.2, 0];

// ---------- construções ----------
export type Kind = 'center' | 'house' | 'farm' | 'sawmill' | 'quarry' | 'mine' | 'market' | 'barracks' | 'archery' | 'stable' | 'smith' | 'siege' | 'castle' | 'tower' | 'wall';
export interface Build {
  id: string; kind: Kind; name: string; era: number; cost: Cost;
  at: Spot; r: number; /** Placa: serve para construir e, depois, para usar o lugar. */ pad: Spot;
  after?: string[]; hp: number;
  tower?: number;
}
const house = (n: number, era: number, cost: Cost, at: Spot): Build => ({ id: 'house' + n, kind: 'house', name: 'Casa', era, cost, at, r: 1.75, pad: at, hp: 160 });
const tower = (n: number, era: number, cost: Cost, after?: string[]): Build => ({ id: 'tower' + n, kind: 'tower', name: 'Torre', era, cost, at: [0, 0], r: 1.25, pad: [0, 0], hp: 420, tower: n - 1, after });
/** Torres: lado e posição ao longo da muralha, sempre junto dos portões. */
export const TOWERS: [Side, number][] = [['n', 3.4], ['w', 3.4], ['e', 3.4], ['s', 3.4], ['n', -3.4], ['w', -3.4], ['e', -3.4], ['s', -3.4]];
export const WALL_PAD: Spot = [0, -8.6];
/** Duas trilhas: só a próxima construção de cada uma tem placa aberta. */
export const ECO: Build[] = [
  { id: 'center', kind: 'center', name: 'Centro da vila', era: 0, cost: { wood: 10 }, at: [0, 0], r: 2.6, pad: [0, 0], hp: 1 },
  house(1, 0, { wood: 20 }, [-5.2, -9]),
  { id: 'farm1', kind: 'farm', name: 'Fazenda', era: 0, cost: { wood: 30 }, at: [8.3, 8], r: 0, pad: [4, 8], hp: 1, after: ['barracks'] },
  { id: 'sawmill', kind: 'sawmill', name: 'Serraria', era: 0, cost: { wood: 40 }, at: [-8.6, 8], r: 2, pad: [-4.9, 8], hp: 220 },
  house(2, 0, { wood: 40 }, [-9.6, -4.7]),
  { id: 'quarry', kind: 'quarry', name: 'Pedreira', era: 1, cost: { wood: 50 }, at: [-15.4, -7.8], r: 1.5, pad: [-14.2, -3], hp: 220 },
  house(3, 1, { wood: 70 }, [-9.8, -9.7]),
  { id: 'market', kind: 'market', name: 'Mercado', era: 1, cost: { wood: 80 }, at: [13.8, 8], r: 2.1, pad: [13.8, 11.9], hp: 220 },
  house(4, 1, { wood: 90 }, [-5.4, -14]),
  { id: 'mine', kind: 'mine', name: 'Mina de ouro', era: 1, cost: { wood: 90, stone: 30 }, at: [15.4, -7.8], r: 1.5, pad: [14.2, -3], hp: 220 },
  { id: 'farm2', kind: 'farm', name: 'Segunda fazenda', era: 1, cost: { wood: 110 }, at: [8.3, 14], r: 0, pad: [4, 11.6], hp: 1 },
  house(5, 2, { wood: 110 }, [-9.9, -14.3]),
  house(6, 2, { wood: 130, stone: 40 }, [8.4, -19.2]),
  house(7, 3, { wood: 150, stone: 90 }, [-8.2, -19.1]),
  house(8, 3, { wood: 180, stone: 130 }, [14.6, -19.2]),
];
export const WAR: Build[] = [
  { id: 'barracks', kind: 'barracks', name: 'Quartel', era: 0, cost: { wood: 45 }, at: [8, -8], r: 2.3, pad: [8, -4.2], hp: 320, after: ['house1'] },
  { id: 'archery', kind: 'archery', name: 'Arquearia', era: 1, cost: { wood: 80 }, at: [8.2, -14], r: 2.1, pad: [12, -14], hp: 260 },
  { id: 'wall1', kind: 'wall', name: 'Muralha de madeira', era: 1, cost: { wood: 110 }, at: WALL_PAD, r: 0, pad: WALL_PAD, hp: 1 },
  tower(1, 1, { wood: 40, stone: 25 }), tower(2, 1, { wood: 50, stone: 35 }),
  { id: 'stable', kind: 'stable', name: 'Estábulo', era: 2, cost: { wood: 110, gold: 50 }, at: [16.6, -14.3], r: 2.2, pad: [16.6, -10.7], hp: 320 },
  { id: 'smith', kind: 'smith', name: 'Ferraria', era: 2, cost: { wood: 80, stone: 110 }, at: [18.8, 8.6], r: 1.9, pad: [18.8, 12.2], hp: 300 },
  tower(3, 2, { wood: 50, stone: 60 }), tower(4, 2, { wood: 50, stone: 80 }),
  { id: 'wall2', kind: 'wall', name: 'Muralha de pedra', era: 2, cost: { stone: 180 }, at: WALL_PAD, r: 0, pad: WALL_PAD, hp: 1 },
  { id: 'castle', kind: 'castle', name: 'Castelo', era: 2, cost: { stone: 300, gold: 120 }, at: [-16.6, -16.6], r: 3.1, pad: [-16.6, -11.6], hp: 1400 },
  tower(5, 2, { wood: 60, stone: 120 }), tower(6, 2, { wood: 60, stone: 140 }),
  { id: 'siege', kind: 'siege', name: 'Oficina de cerco', era: 3, cost: { wood: 150, gold: 180 }, at: [14.8, 17], r: 2.3, pad: [18.6, 16.2], hp: 340 },
  tower(7, 3, { wood: 80, stone: 180 }), tower(8, 3, { wood: 80, stone: 200 }),
];
export const BUILDS = [...ECO, ...WAR];
export const build = (id: string) => BUILDS.find(b => b.id === id)!;
export const WALL_HP = [0, 380, 1100, 1700];

/** Locais de trabalho: o que produzem e quantos aldeões cabem. */
export const SITES: Record<string, { res: Res; slots: number }> = { farm1: { res: 'food', slots: 5 }, sawmill: { res: 'wood', slots: 8 }, quarry: { res: 'stone', slots: 4 }, mine: { res: 'gold', slots: 4 }, farm2: { res: 'food', slots: 5 } };
export const POP_BASE = 5, POP_HOUSE = 5, POP_CASTLE = 10;
export const VILLAGER_PAD: Spot = [-5.2, 0];
export const VILLAGER_COST: Cost = { food: 15 };

/** Mercado: ouro por unidade vendida, com o preço cheio. */
export const SELL: Partial<Record<Res, number>> = { food: 0.5, wood: 0.5, stone: 0.8 };
export const SELL_LOT = 20, SELL_DROP = 0.86;

// ---------- unidades ----------
export type UKind = 'spear' | 'archer' | 'sword' | 'cav' | 'ram' | 'cata' | 'scout' | 'general';
export interface UnitDef {
  name: string; many: string; icon: string; hp: number; dmg: number; cd: number; range: number; sp: number; s: number;
  /** Multiplica o dano contra cada tipo. */
  vs: Partial<Record<UKind, number>>;
  /** Contra construções e muralhas. */
  raze: number; splash?: number; /** Não acerta quem está colado nela. */ min?: number;
  /** Dano recebido de flechas. */
  arrows?: number;
  /** Quanto pesa no orçamento de uma onda e a partir de que onda aparece. */
  w: number; from: number;
}
export const UNITS: Record<UKind, UnitDef> = {
  spear: { name: 'Lanceiro', many: 'lanceiros', icon: 'spear', hp: 42, dmg: 6, cd: 1, range: 1.7, sp: 3.5, s: 1, vs: { cav: 3.2, scout: 1.6 }, raze: 0.7, w: 1.3, from: 2 },
  archer: { name: 'Arqueiro', many: 'arqueiros', icon: 'archer', hp: 28, dmg: 5.5, cd: 1.3, range: 7.5, sp: 3.3, s: 1, vs: { spear: 1.8, sword: 1.7, cav: 0.55 }, raze: 0.3, w: 1.5, from: 3 },
  sword: { name: 'Espadachim', many: 'espadachins', icon: 'sword', hp: 68, dmg: 9, cd: 1, range: 1.6, sp: 3.1, s: 1.06, vs: { spear: 1.5 }, raze: 1, w: 2.1, from: 7 },
  cav: { name: 'Cavaleiro', many: 'cavaleiros', icon: 'cavalry', hp: 70, dmg: 9, cd: 1, range: 1.8, sp: 5.6, s: 1, vs: { archer: 2, cata: 2, ram: 1.6 }, raze: 0.6, w: 2.6, from: 5 },
  ram: { name: 'Aríete', many: 'aríetes', icon: 'ram', hp: 130, dmg: 14, cd: 1.9, range: 1.9, sp: 1.9, s: 1, vs: { spear: 0.2, archer: 0.2, sword: 0.2, cav: 0.2, scout: 0.2, general: 0.2 }, raze: 5, arrows: 0.25, w: 3.6, from: 8 },
  cata: { name: 'Catapulta', many: 'catapultas', icon: 'siege', hp: 60, dmg: 16, cd: 3.4, range: 10.5, sp: 1.8, s: 1, vs: {}, raze: 4, splash: 1.9, min: 3.4, w: 4.6, from: 11 },
  scout: { name: 'Batedor', many: 'batedores', icon: 'scout', hp: 26, dmg: 4.5, cd: 0.9, range: 1.5, sp: 4.6, s: 0.95, vs: {}, raze: 1, w: 1, from: 1 },
  general: { name: 'General', many: 'generais', icon: 'general', hp: 330, dmg: 17, cd: 1.3, range: 2.2, sp: 2.7, s: 1.5, vs: {}, raze: 2.2, splash: 1.5, w: 0, from: 5 },
};
/** Resposta certa para cada inimigo, usada no aviso do ataque. */
export const COUNTER: Partial<Record<UKind, string>> = {
  spear: 'Arqueiros vencem lanceiros', archer: 'Cavalaria vence arqueiros', cav: 'Lanceiros vencem a cavalaria',
  sword: 'Arqueiros em grupo vencem espadachins', ram: 'Ataque o aríete de perto', cata: 'Ataque a catapulta de perto', general: 'O general aguenta muito: junte todo o exército', scout: 'Treine lanceiros no quartel',
};
export interface Train { unit: UKind; at: string; era: number; pad: Spot; cost: Cost }
export const TRAIN: Train[] = [
  { unit: 'spear', at: 'barracks', era: 0, pad: [8, -4.2], cost: { food: 20, wood: 5 } },
  { unit: 'sword', at: 'barracks', era: 2, pad: [4.2, -8], cost: { food: 35, gold: 18 } },
  { unit: 'archer', at: 'archery', era: 1, pad: [12, -14], cost: { food: 15, wood: 20 } },
  { unit: 'cav', at: 'stable', era: 2, pad: [16.6, -10.7], cost: { food: 50, gold: 22 } },
  { unit: 'ram', at: 'siege', era: 3, pad: [18.6, 16.2], cost: { wood: 60, gold: 50 } },
  { unit: 'cata', at: 'siege', era: 3, pad: [18.6, 19.1], cost: { wood: 60, gold: 80 } },
];
/** Cada era deixa os soldados mais fortes; na última, eles são de elite. */
export const ERA_UNIT = [1, 1.15, 1.35, 1.65];
export const SMITH_MAX = [0, 0, 4, 8], SMITH_STEP = 0.14;
export const smithCost = (n: number): Cost => ({ stone: 50 + 30 * n, gold: 50 + 35 * n });
export type Order = 'follow' | 'defend' | 'attack';
export const ORDERS: Record<Order, { label: string; icon: string; say: string }> = {
  defend: { label: 'Defender', icon: 'defend', say: 'Defender a vila!' },
  follow: { label: 'Seguir', icon: 'follow', say: 'Sigam-me!' },
  attack: { label: 'Atacar', icon: 'attack', say: 'Ao ataque!' },
};

// ---------- reino rival ----------
export const FIRST_CALM = 120, CALM = 62, WARN = 20, FIGHT_MAX = 130;
/** Batalha final: ondas seguidas vencidas com folga, a partir de uma certa onda, ou o limite de ondas. */
export const DOMINATE = 3, DOMINATE_FROM = 10, LAST_WAVE = 18;
export const waveBudget = (w: number) => 1.5 + 1.35 * w + 0.073 * w * w;
export const foePower = (w: number, level: number) => (1 + 0.045 * (w - 1)) * (1 + 0.03 * Math.min(6, level - 1));
/** Acampamentos: lado, distância do centro, guardas e vida. */
export const CAMPS: { side: Side; d: number; guards: UKind[]; hp: number; loot: Cost }[] = [
  { side: 'e', d: 54, guards: ['spear', 'spear', 'spear', 'archer', 'archer'], hp: 420, loot: { gold: 120, food: 150 } },
  { side: 'w', d: 54, guards: ['spear', 'spear', 'sword', 'sword', 'archer', 'archer', 'archer'], hp: 600, loot: { gold: 160, stone: 150 } },
  { side: 's', d: 54, guards: ['sword', 'sword', 'sword', 'cav', 'cav', 'archer', 'archer', 'archer'], hp: 800, loot: { gold: 220, wood: 200 } },
];
export const CAMP_ERA = 2, CAMP_CUT = 0.14;
export const FORT: { side: Side; d: number; guards: UKind[]; hp: number } = { side: 'n', d: 70, hp: 3600, guards: ['sword', 'sword', 'sword', 'sword', 'spear', 'spear', 'spear', 'archer', 'archer', 'archer', 'archer', 'cav', 'cav', 'general'] };

// ---------- regiões ----------
export interface Biome {
  name: string; tree: 'pine' | 'snow' | 'palm' | 'burnt'; sky: string; grass: [string, string]; floor: [string, string]; light: [string, string];
  leaf: string[]; weather?: string[]; rule: string; cold?: boolean; regrow: number; farm: number; gold: number; haste: number; story: string;
}
export const BIOMES: Biome[] = [
  { name: 'Vale Verde', tree: 'pine', sky: '#7cc653', grass: ['#97d862', '#8fd15c'], floor: ['#e2b878', '#f3cd8c'], light: ['#eaf6ff', '#7fae5a'], leaf: ['#48bb4c', '#84d95a', '#2fa548'],
    rule: '', regrow: 1, farm: 1, gold: 1, haste: 1, story: 'O vulcão se calou. Um novo rei rival tomou o vale onde tudo começou.' },
  { name: 'Serra Gelada', tree: 'snow', sky: '#dcebf5', grass: ['#eef6fb', '#e2eef6'], floor: ['#c9b79c', '#d9c9ae'], light: ['#f2f8ff', '#a9c3d8'], leaf: ['#ffffff', '#cfe6f2', '#3f8f7c'], weather: ['#ffffff', '#ffffff', '#cfe2f0'],
    rule: 'No frio, as fazendas rendem menos e o líder só recupera vida dentro da vila.', cold: true, regrow: 1, farm: 0.8, gold: 1.2, haste: 1, story: 'O vale está livre. Da Serra Gelada chega um pedido de ajuda: o rei rival tem um irmão, e ele cerca as aldeias da montanha.' },
  { name: 'Deserto do Sol', tree: 'palm', sky: '#edc77d', grass: ['#f3d48f', '#eecb82'], floor: ['#c98f5a', '#dba56c'], light: ['#fff3d8', '#d9a860'], leaf: ['#6cba4a', '#a5d65c', '#d9a05b'], weather: ['#f8e2b0', '#e2b565'],
    rule: 'No calor, as árvores demoram a crescer. Em troca, há muito ouro na areia.', regrow: 0.65, farm: 0.9, gold: 1.5, haste: 1, story: 'Um mapa achado na fortaleza leva ao deserto, onde outro exército se prepara para marchar.' },
  { name: 'Terra do Vulcão', tree: 'burnt', sky: '#4b3a46', grass: ['#6a5560', '#614d58'], floor: ['#8d6f62', '#a08070'], light: ['#ffe2cc', '#8a4a3a'], leaf: ['#ff8a1f', '#ffd23e', '#4a3a40'], weather: ['#ff8a1f', '#ffd23e', '#ff5a1f'],
    rule: 'O calor do vulcão deixa os inimigos mais rápidos.', regrow: 0.8, farm: 0.8, gold: 1.3, haste: 1.1, story: 'O último general fugiu para a terra do vulcão. Lá está a fortaleza que comanda todas as outras.' },
];
export const biome = (level: number) => BIOMES[(level - 1) % BIOMES.length];

/** O que cada lugar faz, em uma frase. Aparece no cartão ao chegar perto da placa. */
export const INFO: Record<Kind, string> = {
  center: 'O coração da vila. Guarda os recursos e cria aldeões. Se cair, você perde.',
  house: 'Mais 5 lugares para aldeões e soldados.',
  farm: 'Aldeões colhem comida aqui, sem parar.',
  sawmill: 'Aldeões cortam árvores e guardam a madeira.',
  quarry: 'Aldeões tiram pedra, usada em muralhas e torres.',
  mine: 'Aldeões tiram ouro, usado em unidades fortes e eras.',
  market: 'Troca comida, madeira e pedra por ouro.',
  barracks: 'Treina lanceiros para defender a vila.',
  archery: 'Treina arqueiros, que atiram de longe.',
  stable: 'Treina cavaleiros, rápidos e fortes contra arqueiros.',
  smith: 'Melhora as armas e as armaduras de todo o exército.',
  siege: 'Constrói aríetes e catapultas para derrubar a fortaleza.',
  castle: 'Atira três flechas por vez e dá 10 lugares de população.',
  tower: 'Atira sozinha em quem chega perto.',
  wall: 'Segura o inimigo nos quatro lados da vila.',
};
