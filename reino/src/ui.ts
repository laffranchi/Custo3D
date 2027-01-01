import { ORDERS, SIDE, UNITS, type Order, type Res, type Side, type UKind } from './config';
import { svg } from './icons';
export const $ = (id: string) => document.getElementById(id)!;

const pills: Record<string, { el: HTMLElement; b: HTMLElement; s: HTMLElement; v: number; t: string }> = {};
function pill(k: string, icon: string, order: number) {
  const el = document.createElement('div');
  el.className = 'pill'; el.style.order = String(order); el.innerHTML = svg(icon) + '<b></b><s></s>'; $('res').append(el);
  return pills[k] = { el, b: el.children[1] as HTMLElement, s: el.children[2] as HTMLElement, v: -1, t: '' };
}
const short = (v: number) => v >= 10000 ? (v / 1000).toFixed(1).replace('.', ',') + ' mil' : String(v);
/** Um recurso só aparece no placar depois que o jogador o descobre. O número menor é o que está nas costas. */
export function setRes(k: Res, v: number, back: number) {
  const p = pills[k] ?? (v || back ? pill(k, k, ['food', 'wood', 'stone', 'gold'].indexOf(k)) : null);
  if (!p) return;
  const t = v + '|' + back; if (p.t === t) return; p.t = t;
  if (v > p.v && p.v >= 0) { p.el.classList.remove('bump'); void p.el.offsetWidth; p.el.classList.add('bump'); }
  p.v = v; p.b.textContent = short(v); p.s.textContent = back ? '+' + back : '';
  p.el.setAttribute('aria-label', `${v} no estoque, ${back} nas costas`);
}
export function setPop(n: number, max: number) {
  const p = pills.pop ?? (n >= 0 ? pill('pop', 'pop', 9) : null); if (!p) return;
  const t = `${n}/${max}`; if (p.t === t) return; p.t = t;
  p.el.style.display = n < 0 ? 'none' : ''; p.b.textContent = t; p.el.classList.toggle('bad', n >= max);
}
export function resetHud() { for (const k of Object.keys(pills)) { pills[k].el.remove(); delete pills[k]; } }
export const alarm = (on: boolean) => $('alarm').classList.toggle('on', on);
let hintNow = '';
export function hint(t: string) {
  if (t === hintNow) return;
  hintNow = t;
  if (t) $('hint').textContent = t;
  $('hint').classList.toggle('on', !!t);
}
let infoNow = '';
export interface Act { label: string; icon?: string; icon2?: string; on: () => void; off?: boolean; big?: boolean; tone?: string }
export interface Card { icon: string; name: string; text: string; status: string; ok: boolean; acts?: Act[] }
/** Cartão da placa mais próxima: o que faz, quanto falta e, em alguns lugares, botões. */
export function info(d: Card | null, low = false) {
  const el = $('info'), key = d ? [d.name, d.text, d.status, low, ...(d.acts ?? []).map(a => a.label + a.off + a.tone)].join('|') : '';
  if (key === infoNow) return;
  infoNow = key;
  el.classList.toggle('on', !!d); $('hint').classList.toggle('up', !!d);
  if (!d) return;
  el.classList.toggle('ok', d.ok); el.classList.toggle('over', low);
  if (el.dataset.icon !== d.icon) { el.dataset.icon = d.icon; el.children[0].innerHTML = svg(d.icon); }
  [d.name, d.text, d.status].forEach((t, i) => { el.children[1].children[i].textContent = t; });
  const box = $('acts'); box.hidden = !d.acts;
  if (!d.acts) return;
  while (box.children.length > d.acts.length) box.lastChild!.remove();
  while (box.children.length < d.acts.length) box.append(document.createElement('button'));
  d.acts.forEach((a, i) => {
    const b = box.children[i] as HTMLButtonElement, html = (a.icon ? svg(a.icon) : '') + `<span>${a.label}</span>` + (a.icon2 ? svg(a.icon2) : '');
    if (b.dataset.h !== html) { b.dataset.h = html; b.innerHTML = html; }
    b.className = `${a.big ? 'big' : ''} ${a.tone ?? ''}`; b.disabled = !!a.off; b.onclick = a.on;
    b.setAttribute('aria-label', a.label === '+' ? 'Mais um aldeão' : a.label === '−' ? 'Menos um aldeão' : `Vender por ${a.label} de ouro`);
  });
}
let orderNow = '';
/** Botão único do exército: cada toque troca a ordem. */
export function orderButton(d: { order: Order; n: number } | null) {
  const el = $('order'), key = d ? d.order + d.n : '';
  if (key === orderNow) return; orderNow = key;
  el.hidden = !d; document.body.classList.toggle('army', !!d); if (!d) return;
  const o = ORDERS[d.order]; el.className = d.order; el.innerHTML = `${svg(o.icon)}<b>${o.label}</b><i>${d.n}</i>`;
  el.setAttribute('aria-label', `Ordem do exército: ${o.label}. ${d.n} soldados. Toque para trocar.`);
}
let scoutNow = '';
/** Aviso do ataque: de que lado vem e com quais unidades. */
export function scout(d: { sides: Side[]; foes: [UKind, number][]; fight: boolean } | null) {
  const el = $('scout'), key = d ? d.sides.join() + d.foes.join() + d.fight : '';
  if (key === scoutNow) return; scoutNow = key;
  el.hidden = !d || !d.foes.length; if (!d) return;
  el.classList.toggle('fight', d.fight);
  el.innerHTML = d.sides.map(s => `<u style="transform:rotate(${SIDE[s].angle}deg)">${svg('dir')}</u>`).join('') + d.foes.slice(0, 6 - d.sides.length).map(([k, n]) => `<span>${svg(UNITS[k].icon)}<b>${n}</b></span>`).join('');
  el.setAttribute('aria-label', `Ataque pelo ${d.sides.map(s => SIDE[s].name).join(' e ')}: ${d.foes.map(([k, n]) => `${n} ${n > 1 ? UNITS[k].many : UNITS[k].name.toLowerCase()}`).join(', ')}`);
}
export function edge(at: [number, number, number] | null) {
  const el = $('edge'); el.hidden = !at; if (!at) return;
  if (!el.firstChild) el.innerHTML = svg('dir');
  el.style.transform = `translate(${at[0]}px,${at[1]}px) translate(-50%,-50%) rotate(${at[2]}rad)`;
}
let tipNow = '', tipStep = -1;
/** Lição do tutorial: fica no lugar das dicas e do cartão de melhoria. */
export function tip(d: { icon: string; part: string; text: string; n: number; of: number; ask: boolean; bar: boolean } | null) {
  const key = d ? d.n + d.text + d.ask : '';
  if (key === tipNow) return;
  tipNow = key;
  const el = $('tip');
  el.classList.toggle('on', !!d); $('ghost').classList.toggle('on', d?.n === 0); document.body.classList.toggle('teach', !!d); $('wave').classList.toggle('look', !!d?.bar);
  if (!d) { tipStep = -1; return; }
  el.classList.toggle('ask', d.ask); $('tOk').hidden = !d.ask;
  ($('tBar').firstElementChild as HTMLElement).style.transform = `scaleX(${(d.n + 1) / d.of})`;
  if (d.n !== tipStep) { tipStep = d.n; el.children[0].innerHTML = svg(d.icon); el.classList.remove('new'); void el.offsetWidth; el.classList.add('new'); }
  el.querySelector('small')!.textContent = d.part;
  el.querySelector('b')!.textContent = d.text;
}
export interface Screen { title: string; text: string; btn: string; go: () => void; alt?: string; onAlt?: () => void; alt2?: string; onAlt2?: () => void; tips?: { icon: string; text: string }[] }
export function modal(o: Screen) {
  $('mTitle').textContent = o.title; $('mText').textContent = o.text; $('mGo').textContent = o.btn;
  $('mAlt').textContent = o.alt ?? ''; $('mAlt').hidden = !o.alt;
  $('mAlt2').textContent = o.alt2 ?? ''; $('mAlt2').hidden = !o.alt2;
  $('mTips').innerHTML = (o.tips ?? []).map(t => `<li>${svg(t.icon)}${t.text}</li>`).join('');
  $('modal').hidden = false;
  const close = (f?: () => void) => () => { $('modal').hidden = true; f?.(); };
  $('mGo').onclick = close(o.go); $('mAlt').onclick = close(o.onAlt); $('mAlt2').onclick = close(o.onAlt2);
}
/** Faixa no topo: conta o tempo até o ataque e, durante ele, quanto falta vencer. */
export function waveBar(show: boolean, n = 0, k = 0, fight = false, last = false, center = 1, secs = 0) {
  const el = $('wave'); el.hidden = !show; if (!show) return;
  const t = fight ? (last ? 'Batalha final' : 'Onda ' + n) : `${last ? 'Final' : 'Onda ' + n} em ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  if (el.firstElementChild!.textContent !== t) el.firstElementChild!.textContent = t;
  el.classList.toggle('fight', fight); el.classList.toggle('soon', !fight && secs <= 20);
  (el.children[1].firstElementChild as HTMLElement).style.transform = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`;
  // vida do centro: aparece quando ele perde vida e some com folga, para não piscar no limite
  const w = $('coreHp'); if (w.hidden ? center < 0.9 : center > 0.95) w.hidden = !w.hidden;
  if (w.hidden) return;
  if (!w.firstElementChild!.childElementCount) w.firstElementChild!.innerHTML = svg('center');
  w.classList.toggle('low', center < 0.35); w.ariaLabel = `Centro da vila: ${Math.round(center * 100)}%`;
  (w.lastElementChild!.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.max(0, Math.min(1, center)).toFixed(3)})`;
}
let bannerT = 0;
export function banner(title: string, sub: string) {
  const el = $('banner');
  el.children[0].textContent = title; el.children[1].textContent = sub;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(bannerT); bannerT = window.setTimeout(() => el.classList.remove('on'), 3200);
}

/** Joystick flutuante: aparece onde o dedo encosta. Teclado também funciona. */
export const input = { x: 0, y: 0 };
export function bindInput(target: HTMLElement, onStart: () => void) {
  const st = $('stick'), nub = st.firstElementChild as HTMLElement, R = 52;
  let id = -1, ox = 0, oy = 0;
  target.addEventListener('pointerdown', e => {
    onStart();
    if (id >= 0) return;
    id = e.pointerId; ox = e.clientX; oy = e.clientY;
    try { target.setPointerCapture(id); } catch { /* ponteiro já solto */ }
    st.style.left = ox + 'px'; st.style.top = oy + 'px'; nub.style.transform = '';
    st.classList.add('on');
  });
  target.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const d = Math.hypot(dx, dy);
    if (d > R) { // a base acompanha o dedo, então inverter a direção é imediato
      ox += dx * (1 - R / d); oy += dy * (1 - R / d); dx *= R / d; dy *= R / d;
      st.style.left = ox + 'px'; st.style.top = oy + 'px';
    }
    nub.style.transform = `translate(${dx}px,${dy}px)`;
    const m = Math.hypot(dx, dy) / R;
    if (m < 0.14) { input.x = input.y = 0; return; }
    const k = Math.min(1, m * 1.5) / m;
    input.x = (dx / R) * k; input.y = (dy / R) * k;
  });
  const end = (e: PointerEvent) => { if (e.pointerId === id) { id = -1; input.x = input.y = 0; st.classList.remove('on'); } };
  target.addEventListener('pointerup', end);
  target.addEventListener('pointercancel', end);
  target.addEventListener('contextmenu', e => e.preventDefault());
  const keys = new Set<string>();
  const upd = () => {
    const h = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
    input.x = h('KeyD', 'ArrowRight') - h('KeyA', 'ArrowLeft');
    input.y = h('KeyS', 'ArrowDown') - h('KeyW', 'ArrowUp');
    const m = Math.hypot(input.x, input.y); if (m > 1) { input.x /= m; input.y /= m; }
  };
  addEventListener('keydown', e => { if (/^(Key[WASD]|Arrow)/.test(e.code)) { onStart(); keys.add(e.code); upd(); } });
  addEventListener('keyup', e => { if (keys.delete(e.code)) upd(); });
  addEventListener('blur', () => { keys.clear(); input.x = input.y = 0; });
}
