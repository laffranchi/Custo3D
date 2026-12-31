import type { Res } from './config';
import { svg } from './icons';
export const $ = (id: string) => document.getElementById(id)!;

type K = Res | 'cash';
const pills: Partial<Record<K, { el: HTMLElement; b: HTMLElement; v: number }>> = {};
/** Um recurso só aparece no placar depois que o jogador o descobre. */
export function setRes(k: K, v: number) {
  let p = pills[k];
  if (!p) {
    if (!v) return;
    const el = document.createElement('div');
    el.className = 'pill';
    el.style.order = String(['wood', 'meat', 'gem', 'cash'].indexOf(k));
    el.innerHTML = svg(k) + '<b></b>';
    $('res').append(el);
    p = pills[k] = { el, b: el.lastElementChild as HTMLElement, v: -1 };
  }
  if (p.v === v) return;
  if (v > p.v) { p.el.classList.remove('bump'); void p.el.offsetWidth; p.el.classList.add('bump'); }
  p.v = v;
  p.el.style.display = v || k === 'cash' ? '' : 'none'; // sem carga, sem placar
  p.b.textContent = v >= 10000 ? (v / 1000).toFixed(1).replace('.', ',') + ' mil' : String(v);
}
let livesNow = -1;
export function setLives(n: number, max: number) {
  if (n === livesNow) return;
  livesNow = n;
  const el = $('lives');
  if (!el.children.length) el.innerHTML = svg('heart').repeat(max);
  [...el.children].forEach((c, i) => c.classList.toggle('off', i >= n));
  el.setAttribute('aria-label', `${n} de ${max} vidas`);
}
/** Humor da vila: só aparece quando algo vai mal. */
export function setMood(v: number) {
  let el = document.getElementById('mood');
  if (!el) {
    if (v > 0.92) return;
    el = document.createElement('div'); el.id = 'mood'; el.className = 'pill'; el.style.order = '9';
    el.innerHTML = svg('broom') + '<b></b>'; $('res').append(el);
  }
  el.style.display = v > 0.92 ? 'none' : '';
  const t = Math.round(v * 100) + '%';
  if (el.lastElementChild!.textContent !== t) el.lastElementChild!.textContent = t;
  el.classList.toggle('bad', v < 0.7);
}
export const alarm = (on: boolean) => $('alarm').classList.toggle('on', on);
let hintNow = '';
export function hint(t: string) {
  if (t === hintNow) return;
  hintNow = t;
  if (t) $('hint').textContent = t;
  $('hint').classList.toggle('on', !!t);
}
let infoNow = '';
/** Cartão da melhoria mais próxima: o que faz e quanto falta. */
export function info(d: { icon: string; name: string; text: string; status: string; ok: boolean } | null) {
  const el = $('info'), key = d ? d.name + d.status : '';
  if (key === infoNow) return;
  infoNow = key;
  el.classList.toggle('on', !!d);
  if (!d) return;
  el.classList.toggle('ok', d.ok);
  if (el.dataset.icon !== d.icon) { el.dataset.icon = d.icon; el.children[0].innerHTML = svg(d.icon); }
  [d.name, d.text, d.status].forEach((t, i) => { el.children[1].children[i].textContent = t; });
}
let tipNow = '', tipStep = -1;
/** Lição do tutorial: fica no lugar das dicas e do cartão de melhoria. */
export function tip(d: { icon: string; part: string; text: string; n: number; of: number; ask: boolean; bar: boolean } | null) {
  const key = d ? d.n + d.text + d.ask : '';
  if (key === tipNow) return;
  tipNow = key;
  const el = $('tip');
  el.classList.toggle('on', !!d); $('ghost').classList.toggle('on', d?.n === 0); $('wave').classList.toggle('look', !!d?.bar);
  if (!d) { tipStep = -1; return; }
  el.classList.toggle('ask', d.ask); $('tOk').hidden = !d.ask;
  ($('tBar').firstElementChild as HTMLElement).style.transform = `scaleX(${(d.n + 1) / d.of})`;
  if (d.n !== tipStep) { tipStep = d.n; el.children[0].innerHTML = svg(d.icon); el.classList.remove('new'); void el.offsetWidth; el.classList.add('new'); }
  el.querySelector('small')!.textContent = d.part;
  el.querySelector('b')!.textContent = d.text;
}
export interface Screen { title: string; text: string; btn: string; go: () => void; mid?: string; onMid?: () => void; alt?: string; onAlt?: () => void; alt2?: string; onAlt2?: () => void; tips?: { icon: string; text: string }[] }
export function modal(o: Screen) {
  $('mTitle').textContent = o.title; $('mText').textContent = o.text; $('mGo').textContent = o.btn;
  $('mAlt').textContent = o.alt ?? ''; $('mAlt').hidden = !o.alt;
  $('mMid').innerHTML = o.mid ? svg('star') + o.mid : ''; $('mMid').hidden = !o.mid;
  $('mAlt2').textContent = o.alt2 ?? ''; $('mAlt2').hidden = !o.alt2;
  $('mTips').innerHTML = (o.tips ?? []).map(t => `<li>${svg(t.icon)}${t.text}</li>`).join('');
  $('modal').hidden = false;
  const close = (f?: () => void) => () => { $('modal').hidden = true; f?.(); };
  $('mGo').onclick = close(o.go); $('mMid').onclick = close(o.onMid); $('mAlt').onclick = close(o.onAlt); $('mAlt2').onclick = close(o.onAlt2);
}
export interface Card { icon: string; name: string; text: string; level: number; max: number; cost: string; off: boolean; pick: () => void }
/** Folha de cartões com as melhorias do herói. */
export function sheet(o: { title: string; text: string; cards: Card[]; btn: string; go: () => void }) {
  const el = $('sheet'), fresh = el.hidden;
  $('sTitle').textContent = o.title; $('sText').innerHTML = svg('star') + o.text;
  $('sList').innerHTML = o.cards.map(c => `<button class="card"${c.off ? ' disabled' : ''}>${svg(c.icon)}<div><b>${c.name}</b><span>${c.text}</span><i aria-label="Nível ${c.level} de ${c.max}">${Array.from({ length: c.max }, (_, i) => `<u class="${i < c.level ? 'on' : ''}"></u>`).join('')}</i></div><em>${/^\d/.test(c.cost) ? svg('star') : ''}${c.cost}</em></button>`).join('');
  [...$('sList').children].forEach((b, i) => { (b as HTMLElement).onclick = o.cards[i].pick; });
  $('sGo').textContent = o.btn; $('sGo').onclick = () => { el.hidden = true; o.go(); };
  el.hidden = false;
  if (fresh) el.scrollTop = 0;
}
/** Faixa única no topo: conta o tempo até a horda e, durante ela, quanto falta vencer. */
export function waveBar(show: boolean, n = 0, k = 0, fight = false, last = false) {
  const el = $('wave');
  el.hidden = !show;
  if (!show) return;
  const t = last ? 'Batalha final' : 'Horda ' + n;
  if (el.firstElementChild!.textContent !== t) el.firstElementChild!.textContent = t;
  el.classList.toggle('fight', fight);
  (el.lastElementChild!.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`;
}
let bannerT = 0;
export function banner(title: string, sub: string) {
  const el = $('banner');
  el.children[0].textContent = title; el.children[1].textContent = sub;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(bannerT); bannerT = window.setTimeout(() => el.classList.remove('on'), 2400);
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
