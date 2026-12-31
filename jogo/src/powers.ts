/** Poder escolhido depois de cada horda. Vale até o fim da jornada e tem 3 níveis. */
export interface Power { id: string; name: string; icon: string; text: (n: number) => string }
export const POWER_MAX = 3;
export const POWERS: Power[] = [
  { id: 'ice', name: 'Machado de gelo', icon: 'ice', text: n => `Seus golpes deixam o animal ${[35, 50, 65][n - 1]}% mais lento.` },
  { id: 'wolf', name: 'Lobo aliado', icon: 'wolf', text: n => n > 1 ? `São ${n} lobos lutando ao seu lado.` : 'Um lobo segue você e morde os animais.' },
  { id: 'rain', name: 'Chuva de flechas', icon: 'rain', text: n => `Na horda, a cada 8 segundos, ${[4, 7, 10][n - 1]} flechas caem do céu.` },
  { id: 'spark', name: 'Machado de raio', icon: 'spark', text: n => `A cada 5 golpes, um raio salta para mais ${n + 1} animais.` },
  { id: 'thorns', name: 'Muralha de espinhos', icon: 'thorns', text: n => `Quem ataca a muralha se fere${['', ' o dobro', ' o triplo'][n - 1]}.` },
  { id: 'vamp', name: 'Sede de batalha', icon: 'heart', text: n => `Cada animal que você vence recupera ${3 * n} de vida.` },
  { id: 'long', name: 'Cabo longo', icon: 'axe', text: n => `Seus machados alcançam ${15 * n}% mais longe.` },
  { id: 'spin', name: 'Redemoinho', icon: 'spin', text: n => `Seus machados giram e batem ${20 * n}% mais rápido.` },
  { id: 'sharp', name: 'Lâmina afiada', icon: 'anvil', text: n => `Seus golpes causam ${25 * n}% mais dano nos animais.` },
  { id: 'shield', name: 'Escudo', icon: 'shield', text: n => `Bloqueia um ataque inteiro a cada ${[10, 7, 5][n - 1]} segundos.` },
  { id: 'loot', name: 'Caça premiada', icon: 'cash', text: n => `Cada animal da horda vencido paga ${['', 'o dobro de ', 'o triplo de '][n - 1]}recompensa em dinheiro.` },
  { id: 'lumber', name: 'Mão de lenhador', icon: 'wood', text: n => `Cada árvore que você corta rende mais ${n} ${n > 1 ? 'lenhas' : 'lenha'}.` },
];
export const power = (id: string) => POWERS.find(p => p.id === id)!;

/** O herói sobrevive à derrota: as estrelas compram melhorias que valem em todas as jornadas. */
export interface Hero { stars: number; up: Record<string, number> }
export interface Skill { id: string; name: string; icon: string; text: string }
export const SKILL_COST = [4, 8, 14, 22, 32];
export const SKILLS: Skill[] = [
  { id: 'might', name: 'Força', icon: 'axe', text: '+8% de dano por nível' },
  { id: 'life', name: 'Vigor', icon: 'heart', text: '+12 de vida por nível' },
  { id: 'pace', name: 'Fôlego', icon: 'boot', text: '+3% de velocidade por nível' },
  { id: 'pack', name: 'Costas fortes', icon: 'bag', text: '+5 itens na mochila por nível' },
  { id: 'wall', name: 'Construtor', icon: 'wall', text: '+8% de muralha por nível' },
  { id: 'purse', name: 'Economias', icon: 'cash', text: 'Cada jornada começa com +25 em dinheiro por nível' },
];
/** Estrelas por horda vencida: ir mais longe rende mais do que repetir o começo. */
export const starsFor = (wave: number) => 1 + Math.floor(wave / 5);
export const WIN_STARS = 20;
