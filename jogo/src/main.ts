import * as THREE from 'three';
import { audio, suspend, unlock } from './audio';
import { Game, type Save } from './game';
import { loadIcons, svg } from './icons';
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
function start(save: Save | null, level = 1) {
  game?.dispose();
  game = new Game();
  game.load(save, level);
  const g = game;
  g.onDeath = () => { if (g.lives > 0) persist(); else store.set(KEY, null); }; // fechar o app não devolve a vida
  g.onLose = () => {
    paused = true;
    const n = Math.max(0, g.wave - Number(g.fight));
    modal('Fim de jogo', `Suas 3 vidas acabaram. A vila resistiu a ${n} ${n === 1 ? 'horda' : 'hordas'}.`, 'Recomeçar do zero', () => { start(null); paused = false; persist(); });
  };
  g.onWin = () => setTimeout(() => {
    if (g !== game || g.lives <= 0) return;
    paused = true;
    game.over = false;
    persist();
    const next = game.level + 1;
    modal('Urso-Rei vencido!', `Sua vila resistiu a ${game.wave} hordas. Continue aqui, com hordas cada vez maiores, ou recomece na floresta ${next}, onde tudo vende por ${25 * (next - 1)}% a mais.`,
      'Continuar na vila', () => { paused = false; }, 'Ir para a próxima floresta', () => { start(null, next); paused = false; persist(); });
  }, 2600);
  resize();
}
const persist = () => { if (game && !game.over) store.set(KEY, game.save()); };

const soundBtn = $('sound');
const setSound = (on: boolean) => { audio.on = on; soundBtn.innerHTML = svg(on ? 'sound' : 'mute'); soundBtn.setAttribute('aria-pressed', String(on)); store.set(KEY + '-som', on); };
soundBtn.onclick = () => { unlock(); setSound(!audio.on); };

const play = () => { unlock(); paused = false; last = performance.now(); };
/** Pede confirmação antes de apagar o progresso; desistir volta à tela anterior. */
const askRestart = (back: () => void) => modal('Recomeçar?', 'Você perde a vila, as melhorias e todo o progresso. Não dá para desfazer.',
  'Não, voltar', back, 'Sim, apagar e recomeçar', () => { start(null); persist(); play(); });
function pauseMenu() {
  paused = true; persist();
  modal('Pausa', `Horda ${game.wave + Number(!game.fight)}, com ${game.lives} ${game.lives === 1 ? 'vida' : 'vidas'}.`, 'Continuar', play, 'Recomeçar do zero', () => askRestart(pauseMenu));
}
$('pause').innerHTML = svg('pause');
$('pause').onclick = () => { if (!paused && !game.over) pauseMenu(); };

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
  start(save);
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(); suspend(); } else if (!paused) unlock(); });
  addEventListener('pagehide', persist);
  setInterval(() => { if (!paused) persist(); }, 4000);
  bindInput(canvas, unlock);
  const home = () => modal('Lenha & Brasa', save ? `Sua vila na floresta ${save.level} está esperando.` : 'Corte, cace e venda para erguer uma vila no meio da floresta dos ursos.', save ? 'Continuar' : 'Jogar', play, save ? 'Recomeçar do zero' : undefined, () => askRestart(home));
  home();
  if (import.meta.env.DEV) Object.assign(window, { __g: () => game, __pause: (v: boolean) => { paused = v; }, __render: () => { game.draw(0.016); renderer.render(game.scene, game.camera); } });
  requestAnimationFrame(frame);
}
void boot();
