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
export const FRONT = [H, 16, 23, 30, 37];
/** Meia largura da parte norte da vila: sem alas, uma e duas. */
export const WING = [H, 15, 21];
export type Side = 'n' | 'w' | 'e';
/** Torres: em que muralha ficam e a posição ao longo dela. */
export const TOWERS: [Side, number][] = [['n', -3.2], ['n', 4.2], ['n', -7], ['n', 7.2], ['n', 0.5], ['w', -11.6], ['e', -11.6], ['w', -21.5], ['e', -21.5]];
/** Vitória: hordas seguidas vencidas com folga, a partir de uma certa horda, ou o limite de hordas. */
export const DOMINATE = 3, DOMINATE_FROM = 12, LAST_WAVE = 22;
export const CALM = 45, HORDE_MAX = 80;
/** Resistência da muralha: madeira, pedra e ferro. */
export const WALL_HP = [250, 700, 2000];
/** Quantos itens cabem nas costas: inicial e a cada mochila. */
export const BAG = [30, 60, 110];
export const BELTS: Record<Res, [number, number][]> = {
  wood: [[-7.2, -6], [-7.2, 7.2], [-3.2, 7.2]],
  meat: [[0.5, -6], [0.5, 7.9]],
  gem: [[7.4, -0.6], [7.4, 1.2], [3.5, 1.2], [3.5, 7.9]],
};
export const MINE = { x0: H + 1.6, x1: H + 12, z0: -8, z1: 7 };

export interface Upgrade {
  id: string; name: string; icon: string; cost: number; at: [number, number];
  after?: string[]; pay?: 'wood';
  /** Índice em TOWERS: a placa fica junto da muralha, que muda de lugar nas expansões. */
  tower?: number;
  /** Pode ser comprada sem limite, cada vez mais cara. */
  repeat?: boolean;
}
const AXE: [number, number] = [6, 3.3], EAST: [number, number] = [4.8, -1.4], ARMY: [number, number] = [2.7, -4.2], TOWN: [number, number] = [-2.4, -11.6];
/** Três trilhas: só a próxima melhoria de cada uma fica na tela. */
export const ECONOMY: Upgrade[] = [
  { id: 'base', name: 'Construir a vila', icon: 'expand', cost: 9, at: [0, 0], pay: 'wood' },
  { id: 'axe2', name: 'Segundo machado', icon: 'axe', cost: 20, at: AXE },
  { id: 'bag', name: 'Mochila maior', icon: 'bag', cost: 60, at: [-5, 3.8], after: ['tower1'] },
  { id: 'jacks', name: 'Lenhadores contratados', icon: 'worker', cost: 100, at: [-5.2, -4], after: ['tower1'] },
  { id: 'axe3', name: 'Terceiro machado', icon: 'axe', cost: 140, at: AXE },
  { id: 'boots', name: 'Botas velozes', icon: 'boot', cost: 170, at: [-1.4, -3.8] },
  { id: 'mine', name: 'Mina aberta', icon: 'gem', cost: 260, at: [7, -4.8] },
  { id: 'bag2', name: 'Mochila gigante', icon: 'bag', cost: 280, at: [-5, 3.8] },
  { id: 'miners', name: 'Mineiros contratados', icon: 'pick', cost: 320, at: EAST },
  { id: 'axe4', name: 'Quarto machado', icon: 'axe', cost: 360, at: AXE },
  { id: 'beltWood', name: 'Esteira de lenha', icon: 'belt', cost: 450, at: [-5, 3.8], after: ['expand2'] },
  { id: 'beltMeat', name: 'Esteira de carne', icon: 'belt', cost: 600, at: [-1.6, 3.8] },
  { id: 'beltGem', name: 'Esteira de cristais', icon: 'belt', cost: 750, at: EAST },
  { id: 'cashier', name: 'Tesoureiro automático', icon: 'cash', cost: 900, at: AXE, after: ['expand3'] },
  { id: 'market', name: 'Mercado melhor', icon: 'cash', cost: 500, at: AXE, repeat: true },
];
export const ARMY_UP: Upgrade[] = [
  { id: 'tower1', name: 'Torre de besta', icon: 'bow', cost: 50, at: [0, 0], tower: 0, after: ['axe2'] },
  { id: 'tower2', name: 'Segunda torre', icon: 'bow', cost: 50, at: [0, 0], tower: 1 },
  { id: 'hunters', name: 'Dois caçadores', icon: 'hunter', cost: 90, at: ARMY },
  { id: 'wall2', name: 'Muralha de pedra', icon: 'wall', cost: 160, at: ARMY },
  { id: 'expand1', name: 'Vila expandida', icon: 'expand', cost: 250, at: ARMY },
  { id: 'hunters2', name: 'Mais dois caçadores', icon: 'hunter', cost: 260, at: ARMY },
  { id: 'fire', name: 'Torres: flechas de fogo', icon: 'flame', cost: 320, at: ARMY },
  { id: 'tower3', name: 'Terceira torre', icon: 'bow', cost: 340, at: [0, 0], tower: 2 },
  { id: 'hbow', name: 'Caçadores: bestas', icon: 'xbow', cost: 380, at: ARMY },
  { id: 'wing1', name: 'Alas laterais', icon: 'expand', cost: 280, at: ARMY },
  { id: 'tower6', name: 'Torre da esquerda', icon: 'bow', cost: 160, at: [0, 0], tower: 5 },
  { id: 'tower7', name: 'Torre da direita', icon: 'bow', cost: 160, at: [0, 0], tower: 6 },
  { id: 'tower4', name: 'Quarta torre', icon: 'bow', cost: 420, at: [0, 0], tower: 3 },
  { id: 'expand2', name: 'Vila expandida', icon: 'expand', cost: 600, at: ARMY },
  { id: 'wall3', name: 'Muralha de ferro', icon: 'wall', cost: 650, at: ARMY },
  { id: 'hunters3', name: 'Mais dois caçadores', icon: 'hunter', cost: 700, at: ARMY },
  { id: 'cannon', name: 'Torres: canhões', icon: 'cannon', cost: 900, at: ARMY },
  { id: 'tower5', name: 'Quinta torre', icon: 'cannon', cost: 900, at: [0, 0], tower: 4 },
  { id: 'hgun', name: 'Caçadores: bacamartes', icon: 'gun', cost: 1000, at: ARMY },
  { id: 'expand3', name: 'Vila expandida', icon: 'expand', cost: 1300, at: ARMY },
  { id: 'wing2', name: 'Alas maiores', icon: 'expand', cost: 1300, at: ARMY },
  { id: 'tower8', name: 'Segunda torre da esquerda', icon: 'cannon', cost: 900, at: [0, 0], tower: 7 },
  { id: 'tower9', name: 'Segunda torre da direita', icon: 'cannon', cost: 900, at: [0, 0], tower: 8 },
  { id: 'hunters4', name: 'Mais dois caçadores', icon: 'hunter', cost: 1400, at: ARMY },
  { id: 'expand4', name: 'Vila expandida', icon: 'expand', cost: 2400, at: ARMY },
  { id: 'forge', name: 'Forja', icon: 'anvil', cost: 1000, at: ARMY, repeat: true },
];

/** Vila grande dá trabalho: quem cuida de lixo, obras e incêndios. */
export const TOWN_UP: Upgrade[] = [
  { id: 'sweep1', name: 'Gari contratado', icon: 'broom', cost: 150, at: TOWN, after: ['expand1'] },
  { id: 'mason1', name: 'Pedreiro contratado', icon: 'hammer', cost: 260, at: TOWN },
  { id: 'fire1', name: 'Bombeiro contratado', icon: 'bucket', cost: 380, at: TOWN, after: ['expand2'] },
  { id: 'sweep2', name: 'Segundo gari', icon: 'broom', cost: 420, at: TOWN },
  { id: 'mason2', name: 'Segundo pedreiro', icon: 'hammer', cost: 700, at: TOWN, after: ['expand3'] },
  { id: 'sweep3', name: 'Terceiro gari', icon: 'broom', cost: 850, at: TOWN },
  { id: 'fire2', name: 'Segundo bombeiro', icon: 'bucket', cost: 950, at: TOWN },
  { id: 'sweep4', name: 'Quarto gari', icon: 'broom', cost: 1200, at: TOWN, after: ['expand4'] },
];

export const LIVES = 3;
/** Só aparece quando um caçador morreu: contrata outro para a vaga. */
export const REHIRE: Upgrade = { id: 'rehire', name: 'Novo caçador contratado', icon: 'hunter', cost: 120, at: [-5.4, 0], repeat: true };

/** O que cada melhoria faz, em uma frase: aparece no cartão ao chegar perto da placa. */
export const INFO: Record<string, string> = {
  base: 'Cerca, balcão e clientes. É aqui que você vende e se defende.',
  axe2: 'Mais um machado girando: corta e ataca mais rápido.', axe3: 'Mais um machado: golpes mais fortes e mais frequentes.', axe4: 'O último machado: o seu ataque no máximo.',
  bag: 'Você carrega 60 itens em vez de 30.', bag2: 'Você carrega 110 itens em vez de 60.', boots: 'Você anda quase 30% mais rápido.',
  jacks: 'Eles cortam árvores sozinhos e empilham a lenha na vila.', mine: 'Libera os cristais, o produto que vale mais.', miners: 'Eles quebram cristais sozinhos e empilham na vila.',
  beltWood: 'Leva a lenha da pilha até o balcão, sem você carregar.', beltMeat: 'Leva a carne da pilha até o balcão, sem você carregar.', beltGem: 'Leva os cristais da pilha até o balcão, sem você carregar.',
  cashier: 'O dinheiro das vendas vai para você sem precisar buscar.', market: 'Tudo o que você vende rende mais 15%. Pode comprar várias vezes.',
  tower1: 'Atira sozinha nos animais. Sem torre, a cerca cai duas vezes mais rápido.', tower2: 'Mais uma torre na muralha da frente.', tower3: 'Reforça o canto esquerdo da frente.', tower4: 'Reforça o canto direito da frente.', tower5: 'Reforça o meio da frente.',
  tower6: 'Protege o lado esquerdo. Atenção: depois dela, os ataques vêm também pelos lados.', tower7: 'Protege o lado direito, que também será atacado.', tower8: 'Reforça a muralha da esquerda.', tower9: 'Reforça a muralha da direita.',
  hunters: 'Dois arqueiros defendem a muralha. Se morrerem, não voltam.', hunters2: 'Mais dois arqueiros para dividir entre as muralhas.', hunters3: 'Mais dois arqueiros para dividir entre as muralhas.', hunters4: 'Mais dois arqueiros: o exército completo.',
  hbow: 'Troca os arcos por bestas: mais que o dobro do dano.', hgun: 'Troca as bestas por bacamartes: tiro forte que acerta vários.',
  wall2: 'A muralha aguenta quase três vezes mais.', wall3: 'A muralha aguenta quase três vezes mais que a de pedra.',
  fire: 'As torres atiram mais rápido e com o dobro da força.', cannon: 'As torres disparam bombas que acertam vários animais de uma vez.', forge: 'Torres, caçadores e muralhas 20% mais fortes. Pode comprar várias vezes.',
  expand1: 'Mais casas, clientes e dois portões novos. Começa a juntar lixo.', expand2: 'Os clientes compram mais. Atenção: podem surgir incêndios.', expand3: 'Mais casas, e os clientes compram ainda mais.', expand4: 'A vila no tamanho máximo.',
  wing1: 'A vila cresce para os lados: quatro portões novos e lugar para torres.', wing2: 'Mais espaço dos lados: mais dois portões e lugar para duas torres.',
  sweep1: 'Recolhe o lixo sozinho. Rua suja derruba os preços.', sweep2: 'Mais um para recolher o lixo.', sweep3: 'Mais um para recolher o lixo.', sweep4: 'Mais um para recolher o lixo.',
  mason1: 'Conserta muralhas e casas, usando a lenha da pilha.', mason2: 'Mais um para consertar muralhas e casas.',
  fire1: 'Corre para apagar os incêndios nas casas.', fire2: 'Mais um para apagar incêndios.', rehire: 'Contrata alguém para o lugar do caçador que morreu.',
};

export type Foe = 'bear' | 'wolf' | 'boar' | 'iron' | 'white' | 'king';
/** hp multiplica a força da horda; wall é o dano por segundo na muralha. */
export const FOES: Record<Foe, { hp: number; sp: number; s: number; meat: number; dmg: number; wall: number; from: number; intro: string }> = {
  bear: { hp: 1, sp: 1, s: 1, meat: 3, dmg: 9, wall: 3, from: 1, intro: 'Defenda a muralha!' },
  wolf: { hp: 0.45, sp: 1.8, s: 1, meat: 1, dmg: 6, wall: 2, from: 2, intro: 'Lobos: rápidos e em bando' },
  boar: { hp: 0.9, sp: 1.35, s: 1, meat: 2, dmg: 11, wall: 8, from: 4, intro: 'Javalis: derrubam muralhas' },
  iron: { hp: 2.6, sp: 0.8, s: 1.12, meat: 4, dmg: 12, wall: 6, from: 6, intro: 'Ursos blindados: aguentam muito' },
  white: { hp: 6.5, sp: 0.75, s: 1.6, meat: 12, dmg: 16, wall: 12, from: 5, intro: 'Um Urso-Branco gigante!' },
  king: { hp: 26, sp: 0.7, s: 2.1, meat: 40, dmg: 20, wall: 18, from: 10, intro: 'O Urso-Rei chegou!' },
};

export interface Biome {
  name: string; tree: 'pine' | 'snow' | 'palm' | 'burnt';
  sky: string; grass: [string, string]; floor: [string, string]; light: [string, string];
  /** Multiplica a cor do pelo dos animais. */
  fur: [number, number, number];
  leaf: string[]; weather?: string[];
  /** Regra própria do lugar. */
  rule: string; cold?: boolean; fires: number; regrow: number; haste: number; price: Record<Res, number>;
  /** Motivo da viagem até aqui, contado na vitória anterior. */
  story: string;
}
export const BIOMES: Biome[] = [
  { name: 'Floresta dos Ursos', tree: 'pine', sky: '#7cc653', grass: ['#97d862', '#8fd15c'], floor: ['#f3cd8c', '#f8d79c'], light: ['#eaf6ff', '#7fae5a'], fur: [1, 1, 1], leaf: ['#48bb4c', '#84d95a', '#2fa548'],
    rule: '', fires: 1, regrow: 1, haste: 1, price: { wood: 1, meat: 1, gem: 1 },
    story: 'O vulcão se acalmou, e uma notícia chegou de casa: animais ainda mais fortes tomaram a floresta onde tudo começou.' },
  { name: 'Serra Gelada', tree: 'snow', sky: '#dcebf5', grass: ['#eef6fb', '#e2eef6'], floor: ['#c9b79c', '#d9c9ae'], light: ['#f2f8ff', '#a9c3d8'], fur: [1.7, 2.5, 3.8], leaf: ['#ffffff', '#cfe6f2', '#3f8f7c'], weather: ['#ffffff', '#ffffff', '#cfe2f0'],
    rule: 'No frio, você só recupera vida dentro da vila. A lenha vale mais.', cold: true, fires: 0.6, regrow: 1, haste: 1, price: { wood: 1.35, meat: 1, gem: 1 },
    story: 'A floresta está em paz. Uma carta chegou da Serra Gelada: a aldeia de lá ficou sem lenha no inverno, cercada por ursos, e pede a sua ajuda.' },
  { name: 'Deserto do Sol', tree: 'palm', sky: '#edc77d', grass: ['#f3d48f', '#eecb82'], floor: ['#c98f5a', '#dba56c'], light: ['#fff3d8', '#d9a860'], fur: [1.5, 1.55, 1.2], leaf: ['#6cba4a', '#a5d65c', '#d9a05b'], weather: ['#f8e2b0', '#e2b565'],
    rule: 'No calor, as árvores demoram a crescer e os incêndios são mais comuns.', fires: 1.8, regrow: 0.6, haste: 1, price: { wood: 1.2, meat: 1, gem: 1.1 },
    story: 'O degelo revelou um mapa antigo. Ele leva a um oásis no deserto, onde uma caravana está cercada e sem defesa.' },
  { name: 'Terra do Vulcão', tree: 'burnt', sky: '#4b3a46', grass: ['#6a5560', '#614d58'], floor: ['#8d6f62', '#a08070'], light: ['#ffe2cc', '#8a4a3a'], fur: [0.75, 0.5, 0.5], leaf: ['#ff8a1f', '#ffd23e', '#4a3a40'], weather: ['#ff8a1f', '#ffd23e', '#ff5a1f'],
    rule: 'O calor do vulcão deixa os animais mais rápidos e espalha incêndios.', fires: 2.2, regrow: 0.8, haste: 1.12, price: { wood: 1.1, meat: 1.1, gem: 1.2 },
    story: 'A terra tremeu. Um vulcão acordou além das dunas, e os animais fogem em massa na direção da última vila de pé.' },
];
export const biome = (level: number) => BIOMES[(level - 1) % BIOMES.length];
