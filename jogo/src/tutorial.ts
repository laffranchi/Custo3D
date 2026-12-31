import { CASH, H, PILE } from './config';
import type { Game } from './game';

type Spot = [number, number];
/**
 * O tutorial acontece em um mundo próprio, encenado: só existe o que a lição usa.
 * Cada lição primeiro explica o motivo, com o jogo parado e a câmera no lugar certo; depois a pessoa faz.
 */
export interface Lesson {
  part: string; icon: string;
  why?: string;
  show?: (g: Game) => Spot;
  text: (g: Game) => string;
  /** Sem ação: basta ler. */
  read?: boolean;
  done: (g: Game) => boolean;
  /** Para onde a seta aponta; sem isto, vale o guia normal do jogo. */
  aim?: (g: Game) => Spot | null;
  /** Única placa aberta nesta lição. */
  pad?: string;
  /** A placa sai de graça. */
  gift?: boolean;
  bears?: boolean; horde?: boolean; bar?: boolean;
  start?: (g: Game) => void;
  /** Pausa antes da próxima lição, em segundos. */
  rest?: number;
}
const touch = matchMedia('(pointer:coarse)').matches;
const counter: Spot = [0, H - 2.2], people: Spot = [0, H + 1];
const pad = (id: string) => (g: Game): Spot => g.padAt(id);
const buy = (id: string) => ({ pad: id, gift: true, show: pad(id), aim: pad(id), done: (g: Game) => g.has(id) });
const never = () => false, SELL = 'Colher e vender', HUNT = 'Caçar', DEFEND = 'Defender', GROW = 'Crescer';

export const LESSONS: Lesson[] = [
  { part: SELL, icon: 'boot', text: () => touch ? 'Encoste o dedo na tela e arraste para andar.' : 'Arraste o mouse ou use as setas para andar.', done: g => g.player.walk > 9 },
  { part: SELL, icon: 'wood', why: 'A lenha é a sua primeira matéria-prima. Com ela você constrói, vende e conserta.',
    text: g => `Chegue perto das árvores. O machado corta sozinho. Lenha: ${Math.min(9, g.carry.wood)} de 9`, done: g => g.carry.wood >= 9 },
  { part: SELL, icon: 'expand', pad: 'base', show: pad('base'), why: 'Esta placa é uma construção. Ela mostra o preço: 9 lenhas. Aqui vai nascer a sua vila.',
    text: () => 'Leve a lenha até a placa e fique parado em cima.', done: g => g.has('base'), start: g => g.give('wood', 9) },
  { part: SELL, icon: 'cash', show: () => counter, why: 'Agora você precisa de dinheiro. Você ganha dinheiro vendendo o que colhe. A venda acontece neste balcão.',
    text: g => `Saia pelo portão e corte mais lenha para vender. A lenha vai nas suas costas: ${Math.min(12, g.carry.wood)} de 12`, done: g => g.carry.wood >= 12 },
  { part: SELL, icon: 'worker', show: () => people, why: 'Estes são os clientes. O balão mostra o que cada um quer e quanto ele paga.',
    text: () => 'Leve a lenha até o balcão. A entrega é automática.', aim: () => counter, done: g => g.bank > 0, start: g => g.give('wood', 12) },
  { part: SELL, icon: 'cash', show: () => CASH, why: 'Você vendeu! O pagamento fica guardado aqui até você buscar.',
    text: () => 'Passe por cima do dinheiro para pegar.', aim: () => CASH, done: g => g.cash > 0, start: g => { g.bank = Math.max(g.bank, 4); } },
  { part: SELL, icon: 'axe', pad: 'axe2', show: pad('axe2'), why: 'Dinheiro compra melhorias. Esta dá um segundo machado, para você cortar mais rápido.',
    text: g => { const n = g.owes('axe2'); return g.cash >= n ? 'O dinheiro já dá. Fique em cima da placa para comprar.' : `Corte, venda e pegue o dinheiro de novo: ${Math.floor(g.cash)} de ${n}`; }, aim: g => g.earnSpot('axe2'), done: g => g.has('axe2'),
    start: g => { g.cash = Math.max(g.cash, 8); g.sold.wood = 0; g.demand.wood = 1.5; } },
  { part: SELL, icon: 'expand', read: true, why: 'Este é o ciclo do jogo: colher, vender, pegar o dinheiro e melhorar. Repita sempre.', text: () => '', done: never },

  { part: HUNT, icon: 'meat', bears: true, show: g => [0, -g.N], why: 'Os ursos rondam a cerca. Eles dão carne, o seu segundo produto para vender.',
    text: g => `Fique dentro da vila e acerte os ursos por cima da cerca. Carne: ${Math.min(6, g.carry.meat)} de 6`, aim: g => g.huntSpot(), done: g => g.carry.meat >= 6,
    start: g => { for (const x of [-3, 0, 3]) g.spawnBear(x, -g.N - 2.2); } },
  { part: HUNT, icon: 'cash', show: () => people, why: 'Vender só lenha derruba o preço dela. Olhe o balão: vermelho paga pouco, verde paga bem.',
    text: () => 'A carne está em alta. Venda a carne no balcão.', aim: () => counter, done: g => g.sold.meat > 0,
    start: g => { g.bears = []; g.give('meat', 6); g.sold = { wood: 45, meat: 0, gem: 0 }; g.demand = { wood: 0.45, meat: 1.6, gem: 1 }; } },
  { part: HUNT, icon: 'heart', show: g => [g.player.x, g.player.z], why: 'Você se feriu! Animais perto de você tiram a sua vida. A barra em cima da cabeça mostra quanto resta.',
    text: () => 'Longe dos animais, a vida volta sozinha. Se ela zerar, você perde a carga, o dinheiro e 1 das 3 vidas.', aim: g => [g.player.x, g.player.z], done: g => g.player.hp >= 97, start: g => { g.bears = []; g.player.hp = 25; g.player.hurt = 0; } },

  { part: DEFEND, icon: 'bow', ...buy('tower1'), why: 'Os animais atacam em bando: é a horda. A torre atira neles sozinha. A primeira é um presente.', text: () => 'Fique em cima da placa para erguer a torre.' },
  { part: DEFEND, icon: 'hunter', ...buy('hunters'), why: 'Caçadores também defendem a vila. Cuidado: se um deles morrer, não volta.', text: () => 'Fique em cima da placa para contratar.' },
  { part: DEFEND, icon: 'wall', bar: true, horde: true, show: g => [0, -g.N], why: 'A barra no topo da tela mostra quando a horda chega. Se a muralha cair, você perde uma vida.',
    text: () => 'Prepare-se: fique perto desta muralha.', aim: g => [0, -g.N + 1.6], done: g => g.fight, start: g => { g.waveT = 7; } },
  { part: DEFEND, icon: 'axe', horde: true, rest: 2.6, text: () => 'A horda chegou! Acerte os animais por cima da cerca até acabar.', aim: g => g.huntSpot(), done: g => !g.fight, start: g => { if (!g.fight) g.waveT = 0; } },
  { part: DEFEND, icon: 'hammer', bar: true, show: g => [0, -g.N], why: 'A muralha está fraca! A barra no topo mostra a saúde dela. Conserte com a lenha das suas costas.',
    text: g => `Chegue perto da muralha com lenha. Conserto: ${Math.round(g.wall * 100)}%`, aim: g => g.carry.wood ? [0, -g.N + 1.6] : null, done: g => g.wall > 0.94,
    start: g => { g.bears = []; g.give('wood', 20); g.sides[0].hp = 0.45; g.sides[0].calm = -90; } },

  { part: GROW, icon: 'worker', ...buy('jacks'), why: 'Você não precisa fazer tudo. Contrate lenhadores e eles colhem por você.', text: () => 'Fique em cima da placa para contratar.' },
  { part: GROW, icon: 'wood', show: () => PILE.wood, why: 'Os lenhadores guardam a lenha nesta pilha. Ela ainda não foi vendida: falta levar ao balcão.',
    text: g => g.carry.wood >= 10 ? 'Agora leve a lenha até o balcão.' : 'Chegue perto da pilha para pegar a lenha.', aim: g => g.carry.wood >= 10 ? counter : [PILE.wood[0], PILE.wood[1] + 1.3], done: g => g.sold.wood > 0,
    start: g => { g.pile.wood = 24; g.carry = { wood: 0, meat: 0, gem: 0 }; g.table = { wood: 0, meat: 0, gem: 0 }; g.sold.wood = 0; } },
  { part: GROW, icon: 'expand', ...buy('expand1'), rest: 2.2, why: 'Uma vila maior tem mais clientes e mais lugar para defesas. Ela também dá mais trabalho.', text: () => 'Fique em cima da placa para expandir.' },
  { part: GROW, icon: 'broom', show: g => g.trashAt(), why: 'As pessoas deixam lixo. Vila suja derruba os preços e espanta clientes.',
    text: g => `Passe por cima do lixo para recolher. Faltam ${g.trash.length}. Depois você pode contratar garis.`, aim: g => g.trashAt(), done: g => !g.trash.length, start: g => { g.trash = []; for (let i = 0; i < 4; i++) g.litter(); } },
  { part: GROW, icon: 'flame', show: g => g.fireAt(), why: 'Casas podem pegar fogo. Se ninguém apagar, elas são destruídas.',
    text: () => 'Corra até a casa e fique ao lado dela até o fogo apagar.', aim: g => g.fireAt(), done: g => !g.houses.some(h => h.burn), start: g => { g.houses.filter(h => h.home)[0].burn = 0.01; } },
  { part: GROW, icon: 'crown', read: true, why: 'O objetivo é resistir às hordas até a batalha final. Se vencer, você viaja para uma nova região.', text: () => '', done: never },
];
/** O que já estava construído quando a lição começa: permite continuar de onde parou. */
export const builtBefore = (n: number) => LESSONS.slice(0, n).flatMap(l => l.pad ?? []);
export const RECAP = [
  { icon: 'wood', text: '1. Corte 9 lenhas e construa a vila.' },
  { icon: 'cash', text: '2. Venda no balcão e pegue o dinheiro.' },
  { icon: 'bow', text: '3. Compre melhorias. Priorize a torre, porque a horda vem logo.' },
  { icon: 'expand', text: '4. Siga a seta amarela. Ela mostra o próximo passo.' },
];
