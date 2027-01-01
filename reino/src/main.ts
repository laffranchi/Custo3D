import * as THREE from 'three';
import { audio, sfx, suspend, unlock } from './audio';
import { ERAS, ORDERS, biome, type Order } from './config';
import { Game } from './game';
import { loadIcons, svg } from './icons';
import { builtBefore, LESSONS, RECAP } from './tutorial';
import { say } from './effects';
import { zero, type Save } from './state';
import { $, bindInput, input, modal, resetHud } from './ui';

const KEY = 'muralha'; // chave própria: convive com o outro jogo no mesmo aparelho
const store = {
  get<T>(k: string): T | null { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } },
};
const canvas = $('view') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
let ratio = Math.min(devicePixelRatio, 2), game: Game, paused = true;
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); game?.resize(innerWidth, innerHeight); }

/** Começo de jornada em um lugar novo: tudo do zero. */
const fresh = (level: number): Save => ({ v: 1, level, era: 0, stock: zero(), carry: zero(), built: [], ruins: [], paid: {}, jobs: [], army: {}, smith: 0, wave: 0, next: null, center: 1, walls: [1, 1, 1, 1], camps: [1, 1, 1], fort: 1, streak: 0, finale: false, order: 'defend' });
const LESSON = KEY + '-tutorial';
let lesson = -1;
/** Mundo do tutorial: nada do que acontece nele vai para a vila de verdade. */
let practice = false;
function start(save: Save) {
  game?.dispose(); resetHud();
  const g = game = new Game(save.level);
  if (practice) g.lesson = Math.max(0, lesson);
  g.load(save);
  g.onEra = showEra;
  if (practice) {
    g.onLesson = n => { if (lesson >= 0) { lesson = n; store.set(LESSON, n); } if (n < 0) { paused = true; ready(); } };
    g.enter(g.lesson); resize(); return;
  }
  g.onCleared = g.onFounded = persist;
  g.onLose = () => { store.set(KEY, null); paused = true; lost(Math.max(0, g.wave - Number(g.fight))); };
  g.onWin = () => { const next = g.level + 1; store.set(KEY, fresh(next)); setTimeout(() => { if (g === game) { paused = true; won(next); } }, 3600); }; // a viagem já fica salva
  resize();
}
const persist = () => { if (game && !game.over && !practice) store.set(KEY, game.save()); };
function showEra(e: number) {
  const el = $('era'); el.innerHTML = `${svg('era')}<small>A vila entrou na era</small><b>${ERAS[e].name}</b><span>${ERAS[e].gains}</span>`;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); document.body.classList.add('cine');
  setTimeout(() => { el.classList.remove('on'); document.body.classList.remove('cine'); }, 4000); persist();
}

const soundBtn = $('sound');
const setSound = (on: boolean) => { audio.on = on; soundBtn.innerHTML = svg(on ? 'sound' : 'mute'); soundBtn.setAttribute('aria-pressed', String(on)); store.set(KEY + '-som', on); };
soundBtn.onclick = () => { unlock(); setSound(!audio.on); };
$('order').onclick = () => {
  unlock(); const l: Order[] = ['defend', 'follow', 'attack'], g = game;
  g.order = l[(l.indexOf(g.order) + 1) % 3]; for (const u of g.units) if (!u.foe) u.think = 0;
  sfx('order'); say(g, g.order === 'attack' && !g.fight && g.era < 2 ? 'Ainda não há alvo para atacar' : ORDERS[g.order].say, g.leader.x, 3.4, g.leader.z, g.era > 1 || g.order !== 'attack');
};

const play = () => { unlock(); paused = false; last = performance.now(); };
const ready = () => modal({ title: 'Você está pronto!', text: 'Agora é na sua vila, valendo.', tips: RECAP, btn: store.get<Save>(KEY) ? 'Ir para a minha vila' : 'Começar a minha vila', go: leave });
/** Sai do tutorial. Quem é novo já entra na própria vila; quem tem vila volta ao início. */
function leave() {
  practice = false; const save = store.get<Save>(KEY); store.set(LESSON, lesson = -1);
  if (!save) return begin(1);
  start(save); paused = true; home();
}
function train() {
  practice = true; const n = Math.max(0, lesson), built = builtBefore(n), step = (id: string) => n > LESSONS.findIndex(l => l.pad === id);
  start({ ...fresh(1), built, jobs: built.includes('center') ? Array.from({ length: step('villager') ? 4 : 2 }, () => built.includes('farm1') ? 'farm1' : null) : [], army: step('spear') ? { spear: 4 } : {}, era: step('era') ? 1 : 0 }); play();
}
$('tSkip').onclick = leave;
$('tOk').onclick = () => { unlock(); game.understood(); };
const begin = (level: number) => { start(fresh(level)); persist(); play(); };
const lost = (n: number) => modal({ title: 'Fim de jogo', text: `O centro da vila caiu. Você venceu ${n} ${n === 1 ? 'onda' : 'ondas'}.`, btn: 'Tentar de novo', go: () => begin(game.level) });
function won(next: number) { const to = biome(next); modal({ title: 'Vitória!', text: `${to.story}${to.rule ? ' ' + to.rule : ''}`, btn: 'Viajar', go: () => begin(next) }); }
/** Pede confirmação antes de apagar o progresso; desistir volta à tela anterior. */
const askRestart = (back: () => void) => modal({ title: 'Recomeçar?', text: 'Você perde a vila, o exército e a região atual.', btn: 'Não, voltar', go: back, alt: 'Sim, apagar e recomeçar', onAlt: () => begin(1) });
function pauseMenu() {
  paused = true;
  if (practice) { modal({ title: 'Pausa', text: `Tutorial: lição ${game.lesson + 1} de ${LESSONS.length}.`, btn: 'Continuar', go: play, alt: 'Sair do tutorial', onAlt: leave }); return; }
  persist(); const b = game.biome;
  modal({ title: 'Pausa', text: `${b.name}, era ${ERAS[game.era].name}. ${game.wave} ${game.wave === 1 ? 'onda enfrentada' : 'ondas enfrentadas'}.${b.rule ? ' ' + b.rule : ''}`, btn: 'Continuar', go: play, alt: 'Recomeçar do zero', onAlt: () => askRestart(pauseMenu) });
}
$('pause').innerHTML = svg('pause');
$('pause').onclick = () => { if (!paused && !game.over) pauseMenu(); };
function home() {
  const save = store.get<Save>(KEY), seen = !!save && lesson < 0;
  modal({
    title: 'Muralha', text: seen ? `${biome(save.level).name}: ${save.built.length ? 'sua vila está esperando.' : 'uma nova vila espera por você.'}` : 'Erga uma vila, monte um exército e derrube o reino rival.',
    btn: seen ? 'Continuar' : 'Jogar', go: lesson >= 0 ? train : play,
    ...(seen && { alt: 'Ver o tutorial', onAlt: train, alt2: 'Recomeçar do zero', onAlt2: () => askRestart(home) }),
  });
}

let last = 0, slow = 0, frames = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const real = (now - last) / 1000; last = now; const dt = Math.min(0.05, real);
  if (!paused) {
    game.move.x = input.x; game.move.y = input.y; game.update(dt);
    // aparelho lento: reduz a resolução uma vez, sem mexer na jogabilidade
    if (real < 0.5) { frames++; if (real > 0.024) slow++; }
    if (frames >= 150) { if (slow > 90 && ratio > 1) { ratio = Math.max(1, ratio - 0.5); resize(); } frames = slow = 0; }
  }
  game.draw(paused ? 0 : dt); renderer.render(game.scene, game.camera);
}
async function boot() {
  setSound(store.get<boolean>(KEY + '-som') ?? true);
  await Promise.all([loadIcons(), document.fonts.load('40px "Lilita One"').catch(() => 0)]);
  const s = store.get<Save>(KEY), save = s?.v === 1 ? s : null;
  lesson = store.get<number>(LESSON) ?? (save ? -1 : 0);
  if (lesson >= LESSONS.length) lesson = 0;
  start(save ?? fresh(1));
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(); suspend(); } else if (!paused) unlock(); });
  addEventListener('pagehide', persist);
  setInterval(() => { if (!paused) persist(); }, 4000);
  bindInput(canvas, unlock); home();
  if (import.meta.env.DEV) Object.assign(window, { __g: () => game, __pause: (v: boolean) => { paused = v; }, __start: (s: Partial<Save>) => { practice = false; lesson = -1; $('modal').hidden = true; start({ ...fresh(s.level ?? 1), ...s }); paused = false; }, __render: () => { game.draw(0.016); renderer.render(game.scene, game.camera); } });
  requestAnimationFrame(frame);
}
void boot();
