import * as THREE from 'three';
import { audio, suspend, unlock } from './audio';
import { Game, type Save } from './game';
import { loadIcons, svg } from './icons';
import { biome } from './config';
import { builtBefore, LESSONS, RECAP } from './tutorial';
import { $, bindInput, input, modal } from './ui';

const KEY = 'lenha-e-brasa';
const store = {
  get<T>(k: string): T | null { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } },
};

const canvas = $('view') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
let ratio = Math.min(devicePixelRatio, 2);
let game: Game;
let paused = true;

function resize() {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  game?.resize(innerWidth, innerHeight);
}
const none = () => ({ wood: 0, meat: 0, gem: 0 });
/** Começo de jornada em um novo lugar: tudo do zero. */
const fresh = (level: number): Save => ({ v: 1, level, cash: 0, carry: none(), pile: none(), table: none(), bank: 0, owned: [], paid: {} });
/** Lição em que o jogador novo está; -1 depois de terminar ou pular. */
const LESSON = KEY + '-tutorial';
let lesson = -1;
/** Mundo do tutorial: nada do que acontece nele vai para a vila de verdade. */
let practice = false;
function start(save: Save) {
  game?.dispose();
  game = new Game(save.level);
  if (practice) game.lesson = Math.max(0, lesson);
  game.load(save);
  const g = game;
  if (practice) {
    g.onLesson = n => { if (lesson >= 0) { lesson = n; store.set(LESSON, n); } if (n < 0) { paused = true; ready(); } };
    g.enter(g.lesson); resize(); return;
  }
  g.onDeath = () => { if (g.lives > 0) persist(); else store.set(KEY, null); }; // fechar o app não devolve a vida
  g.onCleared = persist; // fechar o app não repete a horda vencida
  g.onLose = () => { paused = true; lost(Math.max(0, g.wave - Number(g.fight))); };
  g.onWin = () => {
    const next = g.level + 1;
    store.set(KEY, fresh(next)); // a viagem já fica salva, mesmo fechando o app agora
    setTimeout(() => { if (g === game) { paused = true; won(next); } }, 3400);
  };
  resize();
}
const persist = () => { if (game && !game.over && !practice && lesson < 0) store.set(KEY, game.save()); };

const soundBtn = $('sound');
const setSound = (on: boolean) => { audio.on = on; soundBtn.innerHTML = svg(on ? 'sound' : 'mute'); soundBtn.setAttribute('aria-pressed', String(on)); store.set(KEY + '-som', on); };
soundBtn.onclick = () => { unlock(); setSound(!audio.on); };

const play = () => { unlock(); paused = false; last = performance.now(); };
/** Fim do tutorial: o caminho dos primeiros minutos na vila de verdade. */
const ready = () => modal({ title: 'Você está pronto!', text: 'Agora é na sua vila, valendo.', tips: RECAP, btn: store.get<Save>(KEY) ? 'Ir para a minha vila' : 'Começar a minha vila', go: leave });
/** Sai do mundo do tutorial. Quem é novo já entra na própria vila; quem tem vila volta ao início. */
function leave() {
  practice = false; const save = store.get<Save>(KEY); store.set(LESSON, lesson = -1);
  if (!save) return begin(1);
  start(save); paused = true; home();
}
function train() { practice = true; start({ ...fresh(1), owned: builtBefore(Math.max(0, lesson)) }); play(); }
$('tSkip').onclick = leave;
$('tOk').onclick = () => { unlock(); game.understood(); };
const begin = (level: number) => {
  start(fresh(level)); persist(); play();
};
function lost(n: number) {
  modal({ title: 'Fim de jogo', text: `A vila resistiu a ${n} ${n === 1 ? 'horda' : 'hordas'}.`, btn: 'Nova jornada', go: () => begin(1) });
}
function won(next: number) {
  const to = biome(next);
  modal({ title: 'Vitória!', text: `${to.story}${to.rule ? ' ' + to.rule : ''}`, btn: 'Viajar', go: () => begin(next) });
}
/** Pede confirmação antes de apagar o progresso; desistir volta à tela anterior. */
const askRestart = (back: () => void) => modal({ title: 'Recomeçar?', text: 'Você perde a vila e as melhorias.', btn: 'Não, voltar', go: back, alt: 'Sim, apagar e recomeçar', onAlt: () => begin(1) });
function pauseMenu() {
  if (practice) { paused = true; modal({ title: 'Pausa', text: `Tutorial: lição ${game.lesson + 1} de ${LESSONS.length}.`, btn: 'Continuar', go: play, alt: 'Sair do tutorial', onAlt: leave }); return; }
  paused = true; persist();
  modal({ title: 'Pausa', text: `${biome(game.level).name}. Horda ${game.wave + Number(!game.fight)}, com ${game.lives} ${game.lives === 1 ? 'vida' : 'vidas'}.`, btn: 'Continuar', go: play, alt: 'Recomeçar do zero', onAlt: () => askRestart(pauseMenu) });
}
$('pause').innerHTML = svg('pause');
$('pause').onclick = () => { if (!paused && !game.over) pauseMenu(); };

function home() {
  const save = store.get<Save>(KEY), seen = !!save && lesson < 0;
  modal({
    title: 'Lenha & Brasa',
    text: seen ? `${biome(save.level).name}: ${save.owned.length ? 'sua vila está esperando.' : 'uma nova vila espera por você.'}` : 'Corte, cace e venda para erguer uma vila no meio da floresta dos ursos.',
    btn: seen ? 'Continuar' : 'Jogar', go: lesson >= 0 ? train : play,
    ...(seen && { alt: 'Ver o tutorial', onAlt: train, alt2: 'Recomeçar do zero', onAlt2: () => askRestart(home) }),
  });
}

let last = 0, slow = 0, frames = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const real = (now - last) / 1000; last = now;
  const dt = Math.min(0.05, real);
  if (!paused) {
    game.move.x = input.x; game.move.y = input.y;
    game.update(dt);
    // aparelho lento: reduz a resolução uma vez, sem mexer na jogabilidade
    if (real < 0.5) { frames++; if (real > 0.024) slow++; }
    if (frames >= 150) { if (slow > 90 && ratio > 1) { ratio = Math.max(1, ratio - 0.5); resize(); } frames = slow = 0; }
  }
  game.draw(paused ? 0 : dt);
  renderer.render(game.scene, game.camera);
}

async function boot() {
  setSound(store.get<boolean>(KEY + '-som') ?? true);
  await Promise.all([loadIcons(), document.fonts.load('40px "Lilita One"').catch(() => 0)]);
  const s = store.get<Save>(KEY);
  const save = s?.v === 1 ? s : null;
  lesson = store.get<number>(LESSON) ?? (save || store.get(KEY + '-heroi') ? -1 : 0); // quem já jogou não recebe o tutorial sozinho
  if (lesson >= LESSONS.length) lesson = 0;
  start(save ?? fresh(1));
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(); suspend(); } else if (!paused) unlock(); });
  addEventListener('pagehide', persist);
  setInterval(() => { if (!paused) persist(); }, 4000);
  bindInput(canvas, unlock);
  home();
  if (import.meta.env.DEV) Object.assign(window, { __g: () => game, __pause: (v: boolean) => { paused = v; }, __render: () => { game.draw(0.016); renderer.render(game.scene, game.camera); } });
  requestAnimationFrame(frame);
}
void boot();
