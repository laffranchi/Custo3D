import { RES } from './config';
import type { Game } from './game';

/** Uma lição por vez: a pessoa aprende fazendo, e a próxima só vem quando a atual foi cumprida. */
export interface Lesson {
  icon: string;
  text: (g: Game) => string;
  done: (g: Game) => boolean;
  /** Para onde a seta aponta, quando o guia normal não serve. */
  aim?: 'sell' | 'cash' | 'earn' | 'hunt';
  /** Sem animais por perto. */
  peace?: boolean;
  /** A contagem da horda fica parada. */
  calm?: boolean;
  start?: (g: Game) => void;
}
const touch = matchMedia('(pointer:coarse)').matches;
const quiet = { peace: true, calm: true };
export const LESSONS: Lesson[] = [
  { ...quiet, icon: 'boot', text: () => touch ? 'Encoste o dedo na tela e arraste para andar.' : 'Arraste o mouse ou use as setas para andar.', done: g => g.player.walk > 9 },
  { ...quiet, icon: 'axe', text: g => `Chegue perto das árvores. O machado corta sozinho. Lenha: ${Math.min(9, g.carry.wood)} de 9`, done: g => g.carry.wood >= 9 || g.has('base') },
  { ...quiet, icon: 'expand', text: () => 'Leve a lenha até a placa e fique em cima dela. Assim você constrói.', done: g => g.has('base') },
  { ...quiet, icon: 'wood', text: g => `Esta é a sua vila. Saia pelo portão e traga lenha para vender: ${Math.min(12, g.carry.wood)} de 12`, done: g => g.carry.wood >= 12 },
  { ...quiet, icon: 'worker', aim: 'sell', text: () => 'Leve a lenha até o balcão. Os clientes compram de você.', done: g => RES.some(r => g.table[r] > 0) || g.bank > 0 || g.cash > 0 },
  { ...quiet, icon: 'cash', aim: 'cash', text: () => 'O pagamento cai ao lado do balcão. Passe por cima para pegar.', done: g => g.cash > 0 },
  { ...quiet, icon: 'axe', aim: 'earn', text: g => { const n = g.owes('axe2'); return g.cash >= n ? 'Fique em cima da placa do machado para comprar.' : `Dinheiro compra melhorias. Venda mais para ter outro machado: ${Math.floor(g.cash)} de ${n}`; }, done: g => g.has('axe2') },
  { calm: true, icon: 'meat', aim: 'hunt', text: g => `Os ursos chegaram! Acerte por cima da cerca e pegue a carne: ${Math.min(3, g.carry.meat)} de 3`, done: g => g.carry.meat >= 3 || g.has('tower1') },
  { calm: true, icon: 'bow', aim: 'earn', text: () => 'Você ganhou dinheiro para a primeira torre. Ela atira sozinha. Fique em cima da placa.', done: g => g.has('tower1'), start: g => { g.cash = Math.max(g.cash, g.owes('tower1')); } },
  { icon: 'wall', aim: 'hunt', text: () => 'A barra no topo mostra quando a horda chega. Se a muralha cair, você perde uma vida.', done: g => g.fight, start: g => { g.waveT = 12; } },
  { icon: 'heart', aim: 'hunt', text: () => 'A horda chegou! Fique dentro da vila e acerte os animais por cima da cerca.', done: g => !g.fight },
];
export const TIPS = [
  { icon: 'heart', text: 'São 3 vidas. Se você cair, perde a carga e o dinheiro que levava.' },
  { icon: 'hammer', text: 'Com lenha nas costas, chegue perto da muralha para consertar.' },
  { icon: 'cash', text: 'Vender muito do mesmo produto derruba o preço. Varie.' },
  { icon: 'star', text: 'Cada horda vencida dá estrelas para melhorar o seu herói.' },
];
