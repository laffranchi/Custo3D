import { UNITS, VILLAGER_PAD, type Res, type Spot } from './config';
import type { Game } from './game';
import { spawnFoe } from './enemies';
import { soldiers } from './units';
import { crew } from './economy';

/**
 * O tutorial acontece em um mundo próprio: só existe o que a lição usa.
 * Cada lição explica o motivo com o jogo parado; depois a pessoa faz.
 */
export interface Lesson {
  part: string; icon: string; why?: string; show?: (g: Game) => Spot; text: (g: Game) => string;
  /** Sem ação: basta ler. */ read?: boolean;
  done: (g: Game) => boolean; aim?: (g: Game) => Spot | null;
  /** Única placa aberta nesta lição. */ pad?: string;
  /** Esvazia o estoque: a pessoa precisa colher. */ exact?: boolean;
  deer?: boolean; wave?: boolean; bar?: boolean; order?: boolean;
  start?: (g: Game) => void; rest?: number;
}
const touch = matchMedia('(pointer:coarse)').matches;
const at = (id: string) => (g: Game): Spot => { const q = g.pads.find(o => o.id === id); return q ? [q.x, q.z] : [g.leader.x, g.leader.z]; };
const buy = (id: string) => ({ pad: id, show: at(id), aim: at(id), done: (g: Game) => g.has(id) });
const MAKE = 'Colher e construir', LIVE = 'A vila trabalha', WAR = 'Defender', GROW = 'Crescer';
const have = (g: Game, r: Res) => Math.min(99, Math.floor(g.carry[r] + g.stock[r]));
export const LESSONS: Lesson[] = [
  { part: MAKE, icon: 'boot', text: () => touch ? 'Encoste o dedo na tela e arraste para andar.' : 'Arraste o mouse ou use as setas para andar.', done: g => g.leader.walk > 9 },
  { part: MAKE, icon: 'wood', exact: true, why: 'Você é o líder da vila. Tudo começa com madeira.', text: g => `Chegue perto das árvores: o machado corta sozinho. Madeira: ${Math.min(10, have(g, 'wood'))} de 10`, done: g => have(g, 'wood') >= 10 },
  { part: MAKE, icon: 'center', ...buy('center'), exact: true, why: 'Esta placa é uma construção. Ela mostra o preço. Aqui nasce a sua vila.', text: () => 'Fique parado em cima da placa.', start: g => { g.carry.wood = g.stack.wood = Math.max(10, g.carry.wood); } },
  { part: MAKE, icon: 'food', deer: true, why: 'Comida cria aldeões e soldados. Ela vem de frutas, caça e fazendas.', text: g => `Colha as frutas ou cace um cervo. Comida: ${Math.min(12, have(g, 'food'))} de 12`, aim: g => { const b = g.nodes.filter(n => n.kind === 'bush' && n.grow >= 1)[0]; return b ? [b.x, b.z] : null; }, done: g => have(g, 'food') >= 12 },
  { part: MAKE, icon: 'bag', show: () => [0, 0], why: 'As suas costas têm limite de carga. O centro da vila guarda tudo.', text: () => 'Chegue perto do centro: a carga vai sozinha para o estoque.', aim: () => [0, 3.4], start: g => { if (!g.carry.food) g.carry.food = g.stack.food = 8; }, done: g => g.carry.food + g.carry.wood === 0 },

  { part: LIVE, icon: 'house', ...buy('house1'), why: 'Aldeões e soldados precisam de casa. Cada casa dá mais 5 lugares.', text: () => 'Fique em cima da placa para erguer a casa.' },
  { part: LIVE, icon: 'farm', ...buy('farm1'), why: 'Na fazenda, os aldeões colhem por você, sem parar.', text: () => 'Fique em cima da placa para abrir a fazenda.' },
  { part: LIVE, icon: 'villager', pad: 'villager', show: () => VILLAGER_PAD, aim: () => VILLAGER_PAD, why: 'O centro da vila cria aldeões em troca de comida.', text: g => `Fique em cima da placa. Aldeões: ${g.villagers.length} de 4`, done: g => g.villagers.length >= 4 },
  { part: LIVE, icon: 'pop', pad: 'work', show: at('farm1'), aim: at('farm1'), why: 'Nesta placa você escolhe quantos aldeões trabalham na fazenda.', text: g => { const c = crew(g, 'farm1'); return `Pare na placa e toque em + até ter 4. Agora: ${c.on}`; }, start: g => { g.villagers.slice(2).forEach(v => { v.job = null; }); g.villagers.slice(0, 2).forEach(v => { v.job = 'farm1'; }); }, done: g => crew(g, 'farm1').on >= 4 },

  { part: WAR, icon: 'barracks', ...buy('barracks'), why: 'Um reino rival vai atacar a sua vila de tempos em tempos. Você precisa de soldados.', text: () => 'Fique em cima da placa para erguer o quartel.' },
  { part: WAR, icon: 'spear', pad: 'spear', show: at('spear'), aim: at('spear'), why: 'O quartel treina lanceiros. Soldado que cai não volta: é preciso treinar outro.', text: g => `Fique em cima da placa. Lanceiros: ${soldiers(g).length} de 4`, done: g => soldiers(g).length >= 4, start: g => { g.owned.add('house2'); g.stock.food = 90; g.stock.wood = 50; } },
  { part: WAR, icon: 'follow', order: true, why: 'Um botão comanda o exército: defender, seguir você ou atacar.', text: () => 'Toque no botão do canto até aparecer "Seguir".', done: g => g.order === 'follow', aim: g => [g.leader.x, g.leader.z] },
  { part: WAR, icon: 'horn', bar: true, why: 'A barra no topo mostra quando vem o ataque. Embaixo dela você vê de que lado ele vem e com quais unidades.', show: g => [0, -g.H], text: () => 'Leve o exército até o lado do ataque.', aim: g => [0, -g.H + 1], start: g => { g.next = { n: 1, sides: ['n'], last: false, foes: [{ k: 'scout', side: 'n' }, { k: 'scout', side: 'n' }, { k: 'scout', side: 'n' }] }; g.waveT = 20; }, done: g => g.leader.z < -g.H + 4 },
  { part: WAR, icon: 'attack', text: () => 'Eles chegaram! Lute junto dos seus soldados.', aim: g => { const u = g.units.find(o => o.foe && !o.dead); return u ? [u.x, u.z] : [0, -g.H]; }, start: g => { g.wave = 1; g.fight = true; g.alarmed = true; g.waveSize = 3; for (let i = 0; i < 3; i++) spawnFoe(g, 'scout', 'n', 12 + i * 2); }, done: g => !g.units.some(u => u.foe && !u.dead), rest: 2.2 },
  { part: WAR, icon: 'spear', read: true, why: `Cada tropa tem um ponto forte. ${UNITS.spear.name} vence cavalaria. Cavalaria vence arqueiro. Arqueiro vence lanceiro. Olhe o aviso e treine a resposta certa.`, text: () => '', done: () => false, start: g => { g.fight = g.alarmed = false; g.wave = 0; g.next = null; } },

  { part: GROW, icon: 'era', pad: 'era', show: at('era'), aim: at('era'), why: 'Evoluir de era muda a vila inteira. Libera construções, soldados e muralhas.', text: () => 'Fique em cima da placa dourada.', done: g => g.era > 0 && g.cine <= 0, rest: 2.5 },
  { part: GROW, icon: 'crown', read: true, why: 'Para vencer, destrua a fortaleza do reino rival. Você perde se o centro da vila cair.', text: () => '', done: () => false },
];
export const LEN = LESSONS.length;
/** O que já estava pronto quando a lição começa: permite continuar de onde parou. */
export const builtBefore = (n: number) => LESSONS.slice(0, n).flatMap(l => l.pad && ['center', 'house1', 'farm1', 'barracks'].includes(l.pad) ? l.pad : []);
export const RECAP = [
  { icon: 'wood', text: '1. Corte 10 madeiras e funde a vila.' },
  { icon: 'barracks', text: '2. Construa casa e quartel. O primeiro ataque vem em 2 minutos.' },
  { icon: 'horn', text: '3. Veja o aviso e treine a resposta certa.' },
  { icon: 'era', text: '4. Siga a seta amarela e evolua de era.' },
];
