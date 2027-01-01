import { CALM, CAMPS, CAMP_CUT, COUNTER, DOMINATE, DOMINATE_FROM, FIGHT_MAX, FORT, LAST_WAVE, RES, SIDE, SIDES, UNITS, WARN, foePower, waveBudget, type Side, type UKind } from './config';
import type { Game } from './game';
import { burst } from './effects';
import { buzz, sfx } from './audio';
import { banner } from './ui';
import { blocked, inside } from './buildings';
import { attack, canReach, face, strikeWall } from './combat';
import { choose, makeUnit, march, shove, soldiers } from './units';
import { scatter } from './economy';
import { clamp, depth, dist, pickOf, rnd, sidePoint, type Struct, type Target, type Unit, type Wave } from './state';

// O reino rival: ondas, avisos, acampamentos e a fortaleza.
const campsUp = (g: Game) => g.structs.filter(s => s.kind === 'camp' && !s.ruin);
/** Lados de onde ainda pode vir ataque: cada acampamento destruído fecha o lado dele. */
const openSides = (g: Game): Side[] => SIDES.filter(s => s === 'n' || campsUp(g).some(c => CAMPS[c.camp].side === s));
/** Monta a próxima onda com antecedência: o jogador vê quem vem e de onde. */
export function planWave(g: Game): Wave {
  const n = g.wave + 1, last = !g.finale && (g.streak >= DOMINATE || n >= LAST_WAVE), open = openSides(g);
  const shuffled = [...open].sort(() => Math.random() - 0.5), count = Math.min(open.length, last ? 3 : n >= 9 && n % 3 === 0 ? 2 : 1);
  const sides = n === 1 ? (['n'] as Side[]) : shuffled.slice(0, count), l: UKind[] = [];
  if (n === 1) l.push('scout', 'scout', 'scout', 'scout');
  else {
    let b = waveBudget(n) * (1 - CAMP_CUT * (CAMPS.length - campsUp(g).length)) * (last ? 1.3 : 1) * (g.finale ? 0.55 : 1);
    const pool = (['spear', 'archer', 'sword', 'cav', 'scout'] as UKind[]).filter(k => n >= UNITS[k].from);
    const fresh = pool.find(k => UNITS[k].from === n), star = fresh ?? pickOf(pool.filter(k => k !== 'scout')); // cada onda tem um tipo principal
    if (n % 5 === 0 || last) { l.push('general'); if (last && n > 14) l.push('general'); b *= 0.8; }
    for (const k of ['ram', 'cata'] as UKind[]) if (n >= UNITS[k].from && g.wallLevel && (n === UNITS[k].from || n % 2 === (k === 'ram' ? 0 : 1) || last)) for (let i = 0; i < 1 + Math.floor(n / 9); i++) { l.push(k); b -= UNITS[k].w; }
    while (b > 0.6 && l.length < 42) { const k = Math.random() < 0.58 ? star : pickOf(pool); l.push(k); b -= UNITS[k].w; }
  }
  const order: UKind[] = ['scout', 'cav', 'spear', 'sword', 'general', 'archer', 'ram', 'cata'];
  l.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return { n, sides, last, foes: l.map((k, i) => ({ k, side: sides[i % sides.length] })) };
}
export const tally = (w: Wave) => { const m = new Map<UKind, number>(); for (const f of w.foes) m.set(f.k, (m.get(f.k) ?? 0) + 1); return [...m].sort((a, b) => (b[0] === 'general' ? 99 : b[1] * UNITS[b[0]].w) - (a[0] === 'general' ? 99 : a[1] * UNITS[a[0]].w)); };
export const sidesText = (l: Side[]) => l.map(s => SIDE[s].name).join(l.length > 2 ? ', ' : ' e ');
const foesLeft = (g: Game) => g.queue.length + g.units.filter(u => u.foe && u.camp < 0 && !u.dead).length;
export const fightLeft = (g: Game) => foesLeft(g) / Math.max(1, g.waveSize);

export function spawnFoe(g: Game, kind: UKind, side: Side, d = 21) {
  const pow = foePower(Math.max(1, g.wave), g.level), p = sidePoint(side, rnd(-1.8, 1.8), d, g.H), u = makeUnit(kind, true, p.x, p.z, pow, pow);
  u.side = side; u.slot = kind === 'ram' ? rnd(-1, 1) : rnd(-7.5, 7.5); g.units.push(u); return u;
}
export function stepWaves(g: Game, dt: number) {
  if (!g.has('center') || g.over) return;
  if (g.teach && !g.teach.wave) return;
  g.next ??= planWave(g);
  g.waveT -= dt;
  const w = g.next;
  if (!g.fight) {
    if (!g.warned && g.waveT <= WARN && !g.teach) {
      g.warned = true; sfx('horn'); buzz(80); const top = tally(w)[0][0];
      banner(w.last ? 'Batalha final!' : `Ataque pelo ${sidesText(w.sides)}!`, w.last ? `O rei rival ataca pelo ${sidesText(w.sides)}` : COUNTER[top] ?? '');
    }
    if (g.waveT <= 0) { g.fight = true; g.warned = false; g.wave++; g.queue = [...w.foes]; g.waveSize = w.foes.length; g.waveT = FIGHT_MAX; g.spawnCd = 0; g.lastSpawn = 0; g.wallLow = 1; g.centerHurt = false; g.lostBuilding = false; sfx('horn'); g.shake = Math.max(g.shake, 0.4); }
    return;
  }
  g.spawnCd -= dt; g.lastSpawn += dt;
  if (g.queue.length && g.spawnCd <= 0) { const f = g.queue.shift()!; spawnFoe(g, f.k, f.side); g.spawnCd = f.k === 'scout' || f.k === 'cav' ? 0.3 : 0.5; g.lastSpawn = 0; }
  // vigia: o alarme só toca quando eles chegam perto
  g.alarmed = g.units.some(u => u.foe && !u.dead && u.camp < 0 && Math.max(Math.abs(u.x), Math.abs(u.z)) < g.H + 10);
  const left = foesLeft(g);
  if (left && g.waveT > 0) return;
  for (const u of g.units) if (u.foe && u.camp < 0 && !u.dead) { burst(g, u.x, 0.8, u.z, 5, ['#fff', '#e8ddd0'], 4, 0.45); u.dead = 0.9; }
  g.fight = false; g.alarmed = false; g.waveT = CALM; g.queue = [];
  refillCamps(g);
  if (left) { g.streak = 0; g.next = planWave(g); banner('O inimigo recuou', 'Reforce o exército: ele vai voltar'); g.onCleared(); return; }
  sfx('win');
  const easy = !g.centerHurt && !g.lostBuilding && g.wallLow > 0.6 && g.lastSpawn < 26 && g.wave >= DOMINATE_FROM && !g.finale;
  if (!g.finale) g.streak = easy ? g.streak + 1 : 0;
  if (w.last) { // o grande ataque falhou: a fortaleza fica exposta
    g.finale = true; g.waveT = CALM * 1.6;
    const f = g.structs.find(s => s.kind === 'fort'); if (f) { f.max *= 0.5; f.hp = Math.min(f.hp, f.max); }
    banner('O exército rival caiu!', 'A fortaleza está exposta: ataque agora');
  } else if (g.streak >= DOMINATE) banner('O rei rival está desesperado!', 'A próxima é a batalha final');
  else banner(`Onda ${g.wave} vencida!`, easy ? `Com folga: ${g.streak} de ${DOMINATE} para a batalha final` : 'Recomponha o exército');
  g.next = planWave(g); g.onCleared();
}

// ---------- acampamentos ----------
const guardsOf = (i: number) => i === 9 ? FORT.guards : CAMPS[i].guards;
export function refillCamps(g: Game, heal = 0.15) {
  const pow = foePower(Math.max(6, g.wave * 0.9), g.level);
  for (const s of g.structs) {
    if (!s.foe || s.ruin || g.units.some(u => !u.foe && dist(u, s) < 24) || dist(g.leader, s) < 24) continue;
    s.hp = Math.min(s.max, s.hp + s.max * heal);
    let l = [...guardsOf(s.camp)]; if (s.kind === 'fort' && g.finale) l = l.filter((_, i) => i % 2 === 0);
    for (const u of g.units) if (u.camp === s.camp && !u.dead) { const k = l.indexOf(u.kind); if (k >= 0) l.splice(k, 1); }
    l.forEach((k, i) => { const a = (i / l.length) * 6.28, u = makeUnit(k, true, s.x + Math.sin(a) * (s.r + 2.6), s.z + Math.cos(a) * (s.r + 2.6), pow, pow); u.camp = s.camp; u.hx = u.x; u.hz = u.z; u.ry = a; g.units.push(u); });
  }
}
export function campFell(g: Game, s: Struct) {
  g.shake = 1.5; sfx('crash'); buzz(220); burst(g, s.x, 1.5, s.z, 60, ['#ffd23e', '#fff', '#ff8a1f', '#c2333c'], 11, 0.5);
  g.scene.remove(s.root); g.structs.splice(g.structs.indexOf(s), 1);
  for (const u of g.units) { if (u.camp === s.camp) u.camp = s.camp + 20; if (u.aim === s) u.aim = null; }
  if (s.kind === 'fort') return g.win();
  const c = CAMPS[s.camp]; scatter(g, c.loot, s); sfx('win');
  banner('Acampamento destruído!', `Eles não atacam mais pelo ${SIDE[c.side].name}. Saque: ${RES.filter(r => c.loot[r]).map(r => c.loot[r]).join(' e ')}`);
  if (!g.fight && g.next && !g.next.last) { const t = g.next; if (t.sides.includes(c.side)) g.next = planWave(g); }
  g.onCleared();
}

// ---------- decisões de cada inimigo ----------
export function stepFoes(g: Game, dt: number) {
  const p = g.leader, own = g.structs.filter(s => !s.foe && !s.ruin && s.kind !== 'farm'), center = own.find(s => s.kind === 'center');
  for (const u of g.units) {
    if (!u.foe || u.dead) continue;
    const d = UNITS[u.kind], sp = d.sp * g.biome.haste, siege = u.kind === 'ram' || u.kind === 'cata', far = u.kind === 'archer' || u.kind === 'cata';
    if ((u.think -= dt) <= 0) {
      u.think = 0.35; u.aim = null;
      const see = u.camp >= 0 ? 11 : u.kind === 'archer' ? 9 : u.kind === 'cav' ? 8.5 : 6;
      if (!siege) {
        const t: Target | null = choose(g, u, see, o => (far || !blocked(g, u, o) || canReach(g, u, o)) && (u.camp < 0 || dist(o, { x: u.hx, z: u.hz }) < 15)), pd = p.dead || p.safe > 0 ? 99 : dist(p, u);
        u.aim = pd < (t ? dist(t, u) - 1 : see - 0.5) && (far || !blocked(g, u, p) || canReach(g, u, p)) ? p : t;
      }
    }
    if (u.aim && u.aim === p && p.dead) u.aim = null;
    const a = u.aim;
    if (a) { if (canReach(g, u, a)) { face(u, a, dt); attack(g, u, a); } else march(g, u, a, 0.5, sp, dt); }
    else if (u.camp >= 0) { if (march(g, u, { x: u.hx, z: u.hz }, 0.5, sp * 0.8, dt)) u.hp = Math.min(u.max, u.hp + u.max * 0.03 * dt); }
    else if (g.wallLevel && !g.wall(u.side).broken && !inside(g, u)) {
      // muralha de pé: bate nela no lugar que lhe coube
      const gap = u.kind === 'cata' ? 9 : u.kind === 'ram' ? 2 : 0.85 + d.s * 0.2 + (u.kind === 'archer' ? 4 : 0), off = depth(u, u.side, g.H);
      if (off > gap + 0.5 || off < 0) march(g, u, sidePoint(u.side, clamp(u.slot, -g.H + 1, g.H - 1), gap, g.H), 0.3, sp, dt);
      else { face(u, sidePoint(u.side, u.slot, 0, g.H), dt); g.wall(u.side).pressed = true; if (u.kind !== 'archer') strikeWall(g, u, u.side); else if (u.cd <= 0) { u.cd = 1.3; } }
    } else if (center) {
      // metade vai direto ao centro; o resto destrói o que estiver no caminho
      let t: Struct = center;
      if (Math.abs(u.slot) > 4.2 || siege) for (const s of own) if (dist(s, u) - s.r < dist(t, u) - t.r - 0.5) t = s;
      if (canReach(g, u, t)) { face(u, t, dt); attack(g, u, t); } else march(g, u, t, t.r + 0.45, sp, dt);
    }
    shove(g, u, dt);
  }
}
/** Lados com inimigo por perto agora, para a defesa se dividir. */
export function hotSides(g: Game): Side[] {
  const l = SIDES.filter(s => g.units.some(u => u.foe && !u.dead && u.camp < 0 && u.side === s));
  return l.length ? l : g.next?.sides ?? ['n'];
}
export const armySize = (g: Game) => soldiers(g).length;
export const isFoe = (u: Unit) => u.foe;
