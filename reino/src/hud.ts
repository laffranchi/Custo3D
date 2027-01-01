import { CALM, ERAS, FIRST_CALM, INFO, RES, RES_NAME, SELL, SELL_LOT, SITES, UNITS, build, type Res, type UKind } from './config';
import type { Game } from './game';
import { left } from './buildings';
import { crew, donor, offer, sell, staff } from './economy';
import { fightLeft, tally } from './enemies';
import { LESSONS } from './tutorial';
import { soldiers } from './units';
import { toScreen } from './render';
import { $, alarm, edge, hint, info, orderButton, scout, setPop, setRes, tip, waveBar, type Card } from './ui';
import { clamp, type Pad } from './state';

// Tudo que aparece por cima do mapa.
function card(g: Game, q: Pad): Card {
  if (q.kind === 'work') {
    const c = crew(g, q.id), s = SITES[q.id];
    return { icon: q.icon, name: q.name, text: `Produz ${RES_NAME[s.res]}. Aldeões livres: ${c.free}`, status: `${c.on} de ${c.max} aldeões trabalham aqui`, ok: c.on > 0, acts: [{ label: '−', on: () => staff(g, q.id, -1), off: !c.on, big: true }, { label: '+', on: () => staff(g, q.id, 1), off: c.on >= c.max || (!c.free && !donor(g, q.id)), big: true }] };
  }
  if (q.kind === 'market') return { icon: 'market', name: 'Mercado', text: `Venda lotes de ${SELL_LOT}. Vender muito do mesmo derruba o preço.`, status: '', ok: true, acts: (Object.keys(SELL) as Res[]).map(r => ({ icon: r, label: `+${offer(g, r)}`, icon2: 'gold', on: () => sell(g, r), off: g.stock[r] + g.carry[r] < SELL_LOT, tone: g.demand[r] < 0.65 ? 'down' : '' })) };
  const rest = left(q), miss = RES.filter(r => (rest[r] ?? 0) > g.stock[r] + g.carry[r]), crowd = (q.kind === 'train' || q.kind === 'villager') && g.pop >= g.popMax;
  const text = q.kind === 'era' ? ERAS[g.era + 1].gains : q.kind === 'villager' ? 'Colhe recursos sem parar. Vai sozinho para onde falta gente.' : q.kind === 'smith' ? (g.smith % 2 ? 'Todo o exército aguenta 14% mais.' : 'Todo o exército bate 14% mais forte.') : q.kind === 'train' ? role(q.id as UKind) : INFO[build(q.id).kind];
  return { icon: q.icon, name: q.name, text, ok: !miss.length && !crowd, status: crowd ? 'População cheia: construa casas' : miss.length ? 'Falta ' + miss.map(r => `${Math.ceil(rest[r]! - g.stock[r] - g.carry[r])} de ${RES_NAME[r]}`).join(' e ') : q.kind === 'train' || q.kind === 'villager' ? 'Fique na placa para treinar' : 'Fique na placa para pagar' };
}
const role = (k: UKind) => ({ spear: 'Vence a cavalaria. Perde para arqueiros.', archer: 'Vence lanceiros. Perde para a cavalaria.', cav: 'Vence arqueiros. Perde para lanceiros.', sword: 'Vence lanceiros. Perde para arqueiros em grupo.', ram: 'Derruba construções. Fraco no corpo a corpo.', cata: 'Derruba construções de longe. Fraca no corpo a corpo.' } as Record<string, string>)[k];
export function drawUi(g: Game, dt: number) {
  const p = g.leader, l = g.teach, H = g.has('center');
  for (const r of RES) setRes(r, Math.floor(g.stock[r]), g.carry[r]);
  setPop(H && (g.has('farm1') || g.has('barracks')) ? g.pop : -1, g.popMax);
  const c = g.center, k = c ? c.hp / c.max : 1;
  alarm(H && !g.over && (g.hurtNow > 0 && k < 0.6 || g.walls.some(w => w.broken) && g.fight));
  const showWave = H && g.cine <= 0 && (!l || !!l.bar || g.fight), w = g.next, span = g.wave ? CALM : FIRST_CALM;
  waveBar(showWave, g.fight ? g.wave : g.wave + 1, g.fight ? fightLeft(g) : 1 - g.waveT / span, g.fight, !!w?.last, k, Math.max(0, Math.ceil(g.waveT)));
  scout(showWave && w && !g.over ? { sides: g.fight ? g.hot() : w.sides, foes: g.fight ? count(g) : tally(w), fight: g.fight } : null);
  const cards = p.dead || g.over || l || g.cine > 0 ? [] : g.pads.filter(q => q.pop > 0.5 && Math.hypot(q.x - p.x, q.z - p.z) < 2.3).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
  const near = l?.pad === 'work' && !g.explain && !g.praise ? g.pads.find(q => Math.hypot(q.x - p.x, q.z - p.z) < 2.3) : cards[0];
  tip(l && !g.over ? { icon: l.icon, part: l.part, text: g.praise && !l.read ? 'Muito bem!' : g.explain || l.read ? l.why! : l.text(g), n: g.lesson, of: LESSONS.length, ask: g.explain || !!l.read, bar: !!l.bar } : null);
  info(near && !(l && g.explain) ? card(g, near) : null, !!l);
  const army = soldiers(g);
  orderButton((l ? !g.explain && !l.read && (l.order || g.lesson > LESSONS.findIndex(o => o.order)) : army.length > 0) && !g.over && g.cine <= 0 ? { order: g.order, n: army.length } : null);
  hint(g.over || near || l || g.cine > 0 ? '' : p.dead ? `Você volta em ${Math.ceil(p.dead)}` : g.goalText);
  marker(g);
  for (let i = g.pops.length - 1; i >= 0; i--) {
    const o = g.pops[i]; o.t += dt;
    if (o.t > 1.5) { o.el.remove(); g.pops.splice(i, 1); continue; }
    const [x, y] = toScreen(g, o.x, o.y + o.t * 1.1, o.z), hw = o.el.offsetWidth / 2 + 8;
    o.el.style.transform = `translate(${clamp(x, hw, g.view.w - hw)}px,${clamp(y, 210, g.view.h - 230)}px) translate(-50%,-50%) scale(${Math.min(1, o.t * 7)})`;
    o.el.style.opacity = String(Math.min(1, (1.5 - o.t) * 3));
  }
}
const count = (g: Game) => { const m = new Map<UKind, number>(); for (const u of g.units) if (u.foe && !u.dead && u.camp < 0) m.set(u.kind, (m.get(u.kind) ?? 0) + 1); for (const f of g.queue) m.set(f.k, (m.get(f.k) ?? 0) + 1); return [...m].sort((a, b) => b[1] * UNITS[b[0]].w - a[1] * UNITS[a[0]].w); };
/** Marca na borda da tela a direção dos inimigos que ainda estão fora da vista. */
function marker(g: Game) {
  let n = 0, x = 0, z = 0;
  if (g.fight && !g.over) for (const u of g.units) if (u.foe && !u.dead && u.camp < 0) { const d = Math.hypot(u.x - g.leader.x, u.z - g.leader.z); if (!n || d < n) { n = d; x = u.x; z = u.z; } }
  if (!n || $('banner').classList.contains('on')) return edge(null);
  const [sx, sy] = toScreen(g, x, 1, z), { w, h } = g.view, top = h > w ? 262 : 168, low = h - Math.min(220, h * 0.4);
  if (sx > 0 && sx < w && sy > 60 && sy < h - 40) return edge(null);
  edge([clamp(sx, 42, w - 42), clamp(sy, top, low), Math.atan2(sx - w / 2, h / 2 - sy)]);
}
