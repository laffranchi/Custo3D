import { ERAS, RES, SELL, SELL_LOT, SIDE, SITES, TRAIN, UNITS, build, type Cost, type Res, type UKind } from './config';
import type { Game } from './game';
import { bag, canPay, left } from './buildings';
import { held } from './economy';
import { prize, soldiers } from './units';
import { dist, nearest, sidePoint, type Pad, type Vec } from './state';

// Próximo passo sugerido: alimenta a seta amarela e também o robô que testa o jogo.
export interface Goal extends Vec { text: string; pad?: Pad; still?: boolean; /** Local que precisa de mais aldeões. */ crew?: string }
const to = (v: Vec, text = '', pad?: Pad): Goal => ({ x: v.x, z: v.z, text, pad });
/** Exército sugerido para aguentar a próxima onda. */
export const wantArmy = (g: Game) => Math.min(30, Math.round(3 + (g.wave + Number(!g.fight) - 1) * 1.45));
/** Unidade que responde melhor ao grosso da próxima onda. */
export function bestUnit(g: Game): UKind {
  const n: Partial<Record<UKind, number>> = {}; for (const f of g.next?.foes ?? []) n[f.k] = (n[f.k] ?? 0) + 1;
  const mine = soldiers(g), open = TRAIN.filter(t => t.era <= g.era && g.structs.some(s => s.id === t.at && !s.ruin) && t.unit !== 'ram' && t.unit !== 'cata').map(t => t.unit);
  const score = (k: UKind) => Object.entries(n).reduce((a, [e, c]) => a + c! * ((UNITS[k].vs[e as UKind] ?? 1) - 0.8 * ((UNITS[e as UKind].vs[k] ?? 1) - 1)), 0) * (k === 'sword' || k === 'cav' ? 1.15 : 1) * (g.era > 1 && g.stock.wood < 80 && TRAIN.find(t => t.unit === k)!.cost.wood ? 0.6 : 1) - mine.filter(u => u.kind === k).length * (mine.length / 9);
  return open.sort((a, b) => score(b) - score(a))[0] ?? 'spear';
}
function gather(g: Game, r: Res): Goal {
  const p = g.leader, near = (v: Vec) => Math.abs(v.x) < 48 && Math.abs(v.z) < 48;
  const n = nearest(g.nodes, p, o => o.res === r && o.grow >= 1 && near(o) && Math.hypot(o.x, o.z) < g.H * 1.45 + 10 && !(o.kind === 'crop' && o.by !== null));
  const d = r === 'food' ? nearest(g.deer, p, o => !o.dead) : null;
  const words: Record<Res, string> = { food: 'Colha frutas ou cace para ter comida', wood: 'Corte árvores para ter madeira', stone: 'Quebre pedras na pedreira', gold: 'Quebre o ouro da mina' };
  if (d && (!n || dist(d, p) < dist(n, p) * 0.8)) return to(d, words.food);
  if (n) return to(n, words[r]);
  const m = g.pads.find(q => q.kind === 'market');
  if (r === 'gold' && m) { const rich = RES.some(k => SELL[k] && g.stock[k] + g.carry[k] >= SELL_LOT * 2); return rich ? to(m, 'Venda no mercado para ganhar ouro', m) : gather(g, 'wood'); }
  return r === 'wood' ? to({ x: 0, z: 0 }) : gather(g, 'wood');
}
export function goal(g: Game): Goal {
  const p = g.leader, full = held(g) >= bag(g), pad = (k: string) => g.pads.find(q => q.key === k), army = soldiers(g).length;
  const t = g.teach;
  if (t) { const a = t.aim?.(g); if (a) return to({ x: a[0], z: a[1] }); }
  if (!g.has('center')) { const q = pad('b-center'); return q && canPay(g, left(q)) ? to(q, 'Leve a madeira até a placa', q) : gather(g, 'wood'); }
  // luta: junto do exército, no lado atacado
  if (g.fight && g.alarmed && !t) {
    const s = g.hot()[0], foe = nearest(g.units, p, u => u.foe && !u.dead && u.camp < 0 && Math.max(Math.abs(u.x), Math.abs(u.z)) < g.H - 0.3);
    if (p.hp < p.max * 0.4) return { x: 0, z: 0, text: 'Recue e recupere a vida', still: dist(p, { x: 0, z: 0 }) < 5 };
    if (foe) return to(foe, 'Expulse os invasores!');
    const w = g.walls.find(o => o.mesh && o.hp < 0.55), r: Res = g.wallLevel > 1 ? 'stone' : 'wood';
    if (w && g.stock[r] + g.carry[r] > 4) return to(sidePoint(w.k, 0, -1.6, g.H), 'A muralha precisa de reparo');
    return to(sidePoint(s, 0, g.wallLevel ? -2.2 : 0, g.H), `Defenda o ${SIDE[s].name}!`);
  }
  const ruin = g.structs.find(s => s.ruin && !s.foe);
  if (ruin && g.stock.wood + g.carry.wood >= 16) return to({ x: ruin.x, z: ruin.z + 1 }, 'Reconstrua com madeira');
  if (full) return to({ x: 0, z: 3.6 }, 'Carga cheia: leve ao centro da vila');
  // ataque à fortaleza, quando há força para isso
  const target = prize(g), siege = soldiers(g).filter(u => u.kind === 'ram' || u.kind === 'cata').length;
  if (target && !g.fight && (g.order === 'attack' || (army >= 18 && (target.kind === 'camp' ? g.waveT > 30 : g.finale || siege >= 3)))) return { ...to(target, target.kind === 'camp' ? 'Destrua o acampamento inimigo' : 'Ataque a fortaleza!'), still: dist(p, target) < 9 };
  // lista de desejos, do mais urgente para o menos
  const want: Pad[] = [], add = (q?: Pad) => { if (q) want.push(q); }, room = g.pop < g.popMax;
  const war = g.pads.find(q => q.kind === 'build' && build(q.id).kind !== 'house' && ['barracks', 'archery', 'stable', 'wall', 'tower', 'smith', 'castle', 'siege'].includes(build(q.id).kind)), eco = g.pads.find(q => q.kind === 'build' && q !== war);
  const unit = pad('t-' + bestUnit(g)) ?? pad('t-spear'), era = g.pads.find(q => q.kind === 'era'), slots = Object.keys(SITES).filter(g.has).reduce((a, id) => a + SITES[id].slots, 0);
  if (!g.has('barracks')) { add(eco?.id === 'house1' ? eco : war); }
  if (!room && eco) add(eco);
  if (room && army < wantArmy(g)) add(unit);
  if (room && g.villagers.length < Math.min(slots, 4 + g.era * 5)) add(pad('villager'));
  add(era); add(war); add(eco);
  if (g.era > 2 && room && siege < 4) add(pad('t-cata') ?? pad('t-ram'));
  if (g.smith < 8) add(g.pads.find(q => q.kind === 'smith'));
  if (room && g.fight) add(unit);
  const lack = (q: Pad) => { const c = left(q); return RES.reduce((a, r) => a + Math.max(0, (c[r] ?? 0) - g.stock[r] - g.carry[r]), 0); };
  const can = want.find(q => lack(q) === 0);
  const label = (q: Pad) => q.kind === 'build' ? `Construa: ${q.name}` : q.kind === 'era' ? `Avance para a era: ${ERAS[g.era + 1].name}` : q.kind === 'villager' ? 'Crie mais aldeões' : q.kind === 'smith' ? 'Melhore o exército na ferraria' : `Treine: ${q.name}`;
  if (can) return to(can, label(can), can);
  const first = want[0]; if (!first) return gather(g, 'wood');
  const c: Cost = left(first), miss = RES.filter(r => (c[r] ?? 0) > g.stock[r] + g.carry[r]).sort((a, b) => (c[b]! - g.stock[b] - g.carry[b]) - (c[a]! - g.stock[a] - g.carry[a]))[0];
  // sobra de um recurso e falta de outro: hora de mudar aldeões de lugar
  const calm = !g.fight && (g.waveT > 12), sites = Object.keys(SITES).map(id => ({ id, ...SITES[id], on: g.villagers.filter(v => v.job === id).length, pad: pad('w-' + id) })).filter(q => q.pad);
  const into = sites.find(q => q.res === miss && q.on < q.slots), from = sites.filter(q => q.res !== miss && q.on > 1 && g.stock[q.res] > 180 + g.era * 60 && g.stock[q.res] > g.stock[miss] * 3);
  if (calm && into && into.on < into.slots - 1 && (from.length || g.villagers.some(v => !v.job))) return { ...to(into.pad!, `Mande mais aldeões: ${into.pad!.name}`, into.pad), crew: into.id };
  return gather(g, miss);
}
