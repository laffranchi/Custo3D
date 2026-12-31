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
