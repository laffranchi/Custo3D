import * as THREE from 'three';
import * as A from './models';
import { Pool, solid } from './models';
import { ARMY_UP, BAG, BELTS, biome, CALM, CASH, DOMINATE, DOMINATE_FROM, ECONOMY, FIRE, FOES, FRONT, GATE_W, GATE_Z, H, HORDE_MAX, INFO, LANE, LAST_WAVE, LIVES, MINE, PILE, PRICE, REHIRE, RES, TOWERS, TOWN_UP, WALL_HP, WING, type Foe, type Res, type Side, type Upgrade } from './config';
import { type Hero, POWER_MAX, POWERS, starsFor, WIN_STARS } from './powers';
import { images, svg } from './icons';
import { $, alarm, banner, hint, info, setLives, setMood, setRes, waveBar } from './ui';
import { buzz, sfx } from './audio';

type Kind = Res | 'cash';
interface Vec { x: number; z: number }
interface Target extends Vec { hp: number; shake: number; cd: number; grow: number; s: number; ry: number }
interface Bear extends Vec { hp: number; max: number; ry: number; s: number; cd: number; flash: number; seen: number; walk: number; slot: number; side: Side; foe: Foe; boss: boolean; horde: boolean; in: boolean; dead: number; lunge: number; kx: number; kz: number; slow: number }
interface Item { k: Kind; x: number; y: number; z: number; fx: number; fy: number; fz: number; t: number; dur: number; to: () => [number, number, number]; done?: () => void; ry: number }
interface Ground extends Vec { k: Res; y: number; vy: number; vx: number; vz: number; age: number }
interface Client extends Vec { res: Res; need: number; got: number; cd: number; leaving: boolean; look: number; walk: number; ry: number; show: number }
interface Worker extends Vec { kind: 'wood' | 'gem'; target: Target | null; t: number; ry: number; walk: number }
/** Portão: centro, sentido do muro (ao longo de x ou de z) e para que lado fica o exterior. */
interface Gate extends Vec { along: 'x' | 'z'; out: 1 | -1; wall?: Side }
interface Wall { k: Side; hp: number; broken: boolean; calm: number; pressed: boolean; mesh: THREE.Mesh | null }
interface Tower { at: [Side, number]; x: number; z: number; cd: number; head: THREE.Mesh; gun: string; root: THREE.Group; kick: number }
interface Hunter extends Vec { hp: number; cd: number; ry: number; walk: number; kick: number; post: number }
interface House { x: number; z: number; r: number; mesh: THREE.Mesh; home: boolean; burn: number; water: number; ruin: boolean; wood: number }
interface Helper extends Vec { job: 'sweep' | 'mason' | 'fire'; t: number; ry: number; walk: number }
/** Lobo que acompanha o herói. */
interface Ally extends Vec { cd: number; ry: number; walk: number; bite: number }
interface Bolt { x: number; y: number; z: number; b: Bear; dmg: number; kind: 'bolt' | 'fire' | 'ball'; splash: number }
interface Chip { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; c: string; g: number }
interface Pad { u: Upgrade; cost: number; paid: number; group: THREE.Group; fill: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; shown: number; pop: number; dwell: number }

export interface Save { v: 1; level: number; cash: number; carry: Record<Res, number>; pile: Record<Res, number>; table: Record<Res, number>; bank: number; owned: string[]; paid: Record<string, number>; wave?: number; ranks?: Record<string, number>; wall?: number; sold?: Record<Res, number>; trash?: number; lives?: number; hunters?: number; flanks?: [number, number]; streak?: number; powers?: Record<string, number>; offer?: string[]; stars?: number }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const turn = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, t);
const zero = (): Record<Res, number> => ({ wood: 0, meat: 0, gem: 0 });
const charred = A.toon.clone(); charred.color.set('#5a5262');
/** Horda vencida com folga: muralhas quase intactas e fim rápido depois do último animal chegar. */
const EASY_WALL = 0.65, EASY_TIME = 16;
const WORLD = 27, EDGE = 48, NORTH = 72;
const CAM = new THREE.Vector3(1, 1.32, 1).normalize();
const R2 = Math.SQRT1_2;

export class Game {
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 160);
  level = 1;
  time = 0;
  cash = 0;
  bank = 0; // notas esperando na caixa
  carry = zero(); pile = zero(); table = zero();
  owned = new Set<string>();
  paid: Record<string, number> = {};
  over = false;
  lives = LIVES;
  onWin: () => void = () => {};
  /** Chamado a cada morte, já com as vidas descontadas. */
  onDeath: () => void = () => {};
  onLose: () => void = () => {};
  player = { x: 0, z: 3.4, ry: 0, hp: 100, hurt: 9, walk: 0, vx: 0, vz: 0, spin: 0, dead: 0, flash: 0, drop: 0, safe: 0 };
  move = { x: 0, y: 0 };

  wave = 0;
  waveT = 60; // contagem até a horda; durante ela, tempo restante
  fight = false;
  ranks: Record<string, number> = {};
  /** Cada muralha tem a própria saúde, de 0 a 1. As laterais só são atacadas depois das alas. */
  sides: Wall[] = (['n', 'w', 'e'] as Side[]).map(k => ({ k, hp: 1, broken: false, calm: 9, pressed: false, mesh: null }));
  streak = 0; // hordas seguidas vencidas com folga
  private hordeMin = 1;
  private sinceSpawn = 0;
  private mainSide: Side = 'n';
  private breached = false; // a muralha já custou uma vida nesta horda
  private queue: Foe[] = [];
  private hordeSize = 1;
  private hunters: Hunter[] = [];
  private frontG = new THREE.Group();
  private houses: House[] = [];
  private helpers: Helper[] = [];
  private trash: (Vec & { ry: number })[] = [];
  private trashCd = 6;
  private fireCd = 40;
  private sold = zero(); // vendas recentes, que definem o preço
  demand: Record<Res, number> = { wood: 1, meat: 1, gem: 1 };
  private idle = 0; // tempo com dinheiro para melhorar sem comprar
  private fullCd = 0;
  private warned = false;
  private sun = new THREE.DirectionalLight('#fff1d6', 2.5);
  private focus = new THREE.Vector3(0, 0, 2);
  private shake = 0;
  private trees: Target[] = [];
  private crystals: Target[] = [];
  bears: Bear[] = [];
  private items: Item[] = [];
  private ground: Ground[] = [];
  private clients: Client[] = [];
  private workers: Worker[] = [];
  private towers: Tower[] = [];
  private bolts: Bolt[] = [];
  private chips: Chip[] = [];
  private belts = new Map<Res, { d: number[]; cd: number; len: number }>();
  pads: Pad[] = [];
  private tweens: { o: THREE.Object3D; t: number; delay: number }[] = [];
  private spawnCd = 3;
  private clientCd = 0;
  private stackShown: Record<Res, number> = zero();
  private lean = { x: 0, z: 0 };

  private hero = new THREE.Group();
  private limbs: THREE.Object3D[] = [];
  private vila = new THREE.Group();
  private pWolf: Pool; private pBoar: Pool; private pArmor: Pool; private pHunter: Pool; private pBow: Pool; private pXbow: Pool; private pGun: Pool; private pShot: Pool; private pSweep: Pool; private pMason: Pool; private pFireman: Pool; private pTrash: Pool; private pBroom: Pool;
  private gates: { g: THREE.Object3D; s: number; base: number; dir: number; gate: Gate }[] = [];
  private exits: Gate[] = [];
  private mina = new THREE.Group();
  private arrow!: THREE.Mesh;
  private ring!: THREE.Mesh;
  private pools: Record<Kind, Pool>;
  private pTree: Pool; private pStump: Pool; private pCrystal: Pool; private pBear: Pool; private pLeg: Pool; private pCrown: Pool;
  private pFolk: Pool[]; private pJack: Pool; private pMiner: Pool; private pFoot: Pool; private pAxe: Pool; private pBolt: Pool; private pChip: Pool;
  private pBarBg: Pool; private pBar: Pool;
  private bubbles: Partial<Record<Res, { el: HTMLElement; b: HTMLElement; e: HTMLElement; v: string }>> = {};
  private pops: { el: HTMLElement; x: number; y: number; z: number; t: number }[] = [];
  private view = { w: 1, h: 1, hw: 7, hh: 14 };
  goalText = '';
  /** Poderes desta jornada, com o nível de cada um. */
  powers: Record<string, number> = {};
  /** Cartas à espera da escolha. Ficam no save, então fechar o app não troca as opções. */
  offer: string[] = [];
  private offerT = 0;
  onOffer: () => void = () => {};
  /** Estrelas ganhas nesta jornada; o total fica com o herói. */
  stars = 0;
  onStars: (n: number) => void = () => {};
  private allies: Ally[] = [];
  private pAlly: Pool; private pScarf: Pool;
  private hits = 0;
  private rainCd = 4;
  private guard = 0;

  private pw = (id: string) => this.powers[id] ?? 0;
  private sk = (id: string) => this.champ.up[id] ?? 0;
  get hpMax() { return 100 + 12 * this.sk('life'); }

  constructor(level = 1, private champ: Hero = { stars: 0, up: {} }) {
    const s = this.scene;
    this.level = level;
    s.background = new THREE.Color(this.biome.sky);
    s.add(new THREE.HemisphereLight(...this.biome.light, 1.35), this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -20, right: 20, top: 22, bottom: -22, near: 1, far: 90 });
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.intensity = 0.55;

    this.buildGround();
    this.pools = {
      wood: new Pool(s, A.logGeo(), 900, { outline: 0.03 }), meat: new Pool(s, A.steakGeo(), 900, { outline: 0.03 }),
      gem: new Pool(s, A.gemGeo(), 700, { outline: 0.03 }), cash: new Pool(s, A.cashGeo(), 400, { outline: 0.025 }),
    };
    this.pTree = new Pool(s, A.treeGeo(this.biome.tree), 700, { outline: 0.05, tint: true });
    this.pStump = new Pool(s, A.stumpGeo(), 500);
    this.pCrystal = new Pool(s, A.crystalGeo(), 40);
    this.pBear = new Pool(s, A.bearGeo(), 60, { outline: 0.055, tint: true });
    this.pLeg = new Pool(s, A.bearLegGeo(), 260, { outline: 0.05, tint: true });
    this.pWolf = new Pool(s, A.wolfGeo(), 60, { tint: true });
    this.pAlly = new Pool(s, A.wolfGeo(), 3, { tint: true });
    this.pScarf = new Pool(s, A.scarfGeo(), 3, { outline: 0.03 });
    this.pBoar = new Pool(s, A.boarGeo(), 60, { tint: true });
    this.pArmor = new Pool(s, A.armorGeo(), 40);
    this.pHunter = new Pool(s, A.folkGeo('#3f8a43', 'pena', '#2f6b35'), 8);
    this.pBow = new Pool(s, A.bowGeo(), 8, { outline: 0.03 });
    this.pXbow = new Pool(s, A.crossbowGeo(), 8);
    this.pGun = new Pool(s, A.gunGeo(), 8, { outline: 0.035 });
    this.pSweep = new Pool(s, A.folkGeo('#ff8a1f', 'palha', '#84d95a'), 4);
    this.pMason = new Pool(s, A.folkGeo('#b98a5a', 'capacete', '#ffd23e'), 2);
    this.pFireman = new Pool(s, A.folkGeo('#e23b3b', 'capacete', '#e23b3b'), 2);
    this.pTrash = new Pool(s, A.trashGeo(), 50, { outline: 0.035 });
    this.pBroom = new Pool(s, A.broomGeo(), 4, { outline: 0.03 });
    this.pShot = new Pool(s, A.shotGeo(), 30, { outline: 0.03 });
    this.pCrown = new Pool(s, A.crownGeo(), 4);
    this.pFolk = [A.folkGeo('#3f78b5', 'palha', '#f3d27a'), A.folkGeo('#8d5bb0', 'capuz', '#6f4394'), A.folkGeo('#d9823b', 'palha', '#e9bf62'), A.folkGeo('#3c9a8c', 'capuz', '#2a7367')].map(g => new Pool(s, g, 24));
    this.pJack = new Pool(s, A.folkGeo('#c92f36', 'capuz', '#157a73'), 6);
    this.pMiner = new Pool(s, A.folkGeo('#4a5a7a', 'capacete', '#ffb52e'), 6);
    this.pFoot = new Pool(s, A.smallLegGeo(), 90, { outline: 0.03 });
    this.pAxe = new Pool(s, A.axeGeo(), 18, { outline: 0.035 });
    this.pBolt = new Pool(s, A.boltGeo(), 60, { outline: 0.03 });
    const flat = (color = '#fff') => new THREE.MeshBasicMaterial({ color });
    this.pChip = new Pool(s, new THREE.IcosahedronGeometry(0.5, 0), 500, { outline: 0, mat: flat(), shadow: false, tint: true });
    const bar = new THREE.PlaneGeometry(1, 1);
    const over = (c: string) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true });
    this.pBarBg = new Pool(s, bar, 70, { outline: 0, mat: over('#2b2430'), shadow: false });
    this.pBar = new Pool(s, bar.clone().translate(0.5, 0, 0), 70, { outline: 0, mat: over('#fff'), shadow: false, tint: true });
    this.pBarBg.mesh.renderOrder = 8; this.pBar.mesh.renderOrder = 9;

    this.buildHero();
    this.buildVila();
    this.buildForest();
    this.vila.add(this.frontG);
    s.add(this.vila, this.mina);
  }

  // ---------- construção ----------
  private buildGround() {
    // grama com quadriculado suave, como um tabuleiro
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = this.biome.grass[0]; g.fillRect(0, 0, 128, 128);
    g.fillStyle = this.biome.grass[1]; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshLambertMaterial({ map: t }));
    t.repeat.set(60, 60);
    m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
    this.scene.add(m);
  }
  private slab(w: number, d: number, color: string, x: number, z: number, y: number, r = 0.8) {
    const s = new THREE.Shape(), a = w / 2, b = d / 2;
    s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b);
    s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshLambertMaterial({ color }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true;
    return m;
  }
  private buildHero() {
    const body = solid(A.hero.body());
    this.hero.add(body);
    for (const [geo, x, y] of [[A.hero.leg(), 0.18, 0.58], [A.hero.leg(), -0.18, 0.58], [A.hero.arm(), 0.46, 1.22], [A.hero.arm(), -0.46, 1.22]] as const) {
      const m = solid(geo); m.position.set(x, y, 0); this.hero.add(m); this.limbs.push(m);
    }
    this.scene.add(this.hero);
    this.arrow = solid(A.arrowGeo(), 0.06); this.scene.add(this.arrow);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.98, 1, 48), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.35 }));
    this.ring.rotation.x = -Math.PI / 2; this.scene.add(this.ring);
  }
  private buildVila() {
    const v = this.vila, h = H;
    v.add(this.slab(11, 14, this.biome.floor[0], 0.5, h + 6.6, 0.015, 2));
    const add = (g: THREE.BufferGeometry, x = 0, z = 0, ry = 0) => { const m = solid(g); m.position.set(x, 0, z); m.rotation.y = ry; v.add(m); return m; };
    for (const sx of [-1, 1]) {
      add(A.fenceGeo([sx * h, GATE_Z + GATE_W], [sx * h, h]));
    }
    add(A.fenceGeo([-h + 0.5, h], [-4.6, h])); add(A.fenceGeo([5.6, h], [h - 0.4, h]));
    add(A.railGeo(12), -5, h + 0.6); add(A.railGeo(12), 6, h + 0.6);
    add(A.tableGeo(9.4), 0.5, h - 0.35);
    add(A.campfireGeo(), FIRE[0], FIRE[1]);
    add(A.trayGeo(), CASH[0], CASH[1]);
    add(A.trayGeo(), PILE.wood[0], PILE.wood[1]).name = 'tray-wood';
    add(A.trayGeo(), PILE.meat[0], PILE.meat[1]).name = 'tray-meat';
    add(A.trayGeo(), PILE.gem[0], PILE.gem[1]).name = 'tray-gem';
    const m = this.mina, cx = (MINE.x0 + MINE.x1) / 2, cz = (MINE.z0 + MINE.z1) / 2;
    m.add(this.slab(MINE.x1 - MINE.x0 + 1.5, MINE.z1 - MINE.z0 + 1.5, '#a9a4b8', cx, cz, 0.02, 2.5), this.slab(MINE.x1 - MINE.x0, MINE.z1 - MINE.z0, '#bab5c9', cx, cz, 0.03, 2.2));
  }
  /** Tudo que muda quando a frente avança ou a muralha melhora. */
  private buildFront() {
    const g = this.frontG, N = this.N, W = this.W, h = H, lvl = this.wallLevel, deep = N > H, [edge, floor] = this.biome.floor;
    g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    g.clear(); this.houses = [];
    this.exits = this.plan(); this.gates = [];
    /** Muro reto com vãos onde houver portão. */
    const wall = (a: [number, number], b: [number, number]) => {
      const x = a[1] === b[1], v = x ? 0 : 1, lo = Math.min(a[v], b[v]), hi = Math.max(a[v], b[v]), fix = a[1 - v], parts: THREE.BufferGeometry[] = [];
      const piece = (p: number, q: number) => { const A0: [number, number] = x ? [p, fix] : [fix, p], B0: [number, number] = x ? [q, fix] : [fix, q]; parts.push(lvl > 1 ? A.stoneGeo(A0, B0, lvl > 2) : A.fenceGeo(A0, B0)); };
      let from = lo;
      for (const e of this.exits.filter(e => (e.along === 'x') === x && Math.abs((x ? e.z : e.x) - fix) < 0.1 && (x ? e.x : e.z) > lo && (x ? e.x : e.z) < hi).sort((m, n) => (x ? m.x - n.x : m.z - n.z))) { const c = x ? e.x : e.z; piece(from, c - GATE_W); from = c + GATE_W; }
      piece(from, hi);
      return solid(A.merge(parts));
    };
    for (const e of this.exits) for (const side of [-1, 1]) {
      const m = solid(A.gateGeo()), x = e.along === 'x', base = x ? (side < 0 ? Math.PI / 2 : -Math.PI / 2) : side < 0 ? 0 : Math.PI;
      m.position.set(e.x + (x ? side * GATE_W : 0), 0, e.z + (x ? 0 : side * GATE_W)); m.rotation.y = base; g.add(m);
      this.gates.push({ g: m, s: 0, base, dir: -side * (x ? 1 : -1), gate: e });
    }
    g.add(this.slab(h * 2 + 0.6, h * 2 + 0.6, edge, 0, 0, 0.02, 0.4), this.slab(h * 2 - 1.2, h * 2 - 1.2, floor, 0, 0, 0.03, 2));
    if (deep) g.add(this.slab(W * 2 + 0.6, N - h + 0.6, edge, 0, -(N + h) / 2, 0.022, 0.4), this.slab(W * 2 - 1.2, N - h - 1.2, floor, 0, -(N + h) / 2, 0.032, 2), this.slab(h * 2 - 1.2, 5, floor, 0, -h, 0.034, 0.1));
    for (const s of this.sides) {
      s.mesh = null;
      if (s.k !== 'n' && !deep) continue;
      const sx = s.k === 'w' ? -1 : 1;
      s.mesh = s.k === 'n' ? wall([-W, -N], [W, -N]) : wall([sx * W, -N + 0.7], [sx * W, -h]);
      s.mesh.material = A.toon.clone();
      g.add(s.mesh);
    }
    for (const sx of [-1, 1]) {
      g.add(wall([sx * h, -h + 0.7], [sx * h, GATE_Z - GATE_W]));
      if (W > h) g.add(wall([sx * h, -h], [sx * (W - 0.7), -h]));
    }
    const put = (geo: THREE.BufferGeometry, x: number, z: number, r: number, home = true) => { const m = solid(geo); m.position.set(x, 0, z); g.add(m); this.houses.push({ x, z, r, mesh: m, home, burn: 0, water: 0, ruin: false, wood: 0 }); };
    const n = this.size, walls = ['#fff0d6', '#e6f0ff', '#ffe3dc', '#f0ffe6'], roofs = ['#c94f43', '#3f78b5', '#d9823b', '#8d5bb0', '#2a8f84'];
    if (n > 0) put(A.barracksGeo(), 6.4, -8.4, 1.9, false);
    if (n > 1) put(A.wellGeo(), 2, -13, 1.1, false);
    const spots = [[[-6.4, -9.9]], [[-6.4, -16.6], [6.4, -16.6]], [[-6.4, -22.4], [6.4, -22.4], [-1.6, -19.4]], [[-6.4, -28.8], [6.4, -28.8], [2.2, -25.6]]];
    if (this.has('wing1') && n > 1) spots[1].push([-11.4, -17.6], [11.4, -17.6]);
    if (this.has('wing2')) spots[2].push([-16.6, -14], [16.6, -14], [-13.4, -25], [13.4, -25]);
    let i = 0;
    for (const l of spots.slice(0, n)) for (const [x, z] of l) { put(A.houseGeo(walls[i % 4], roofs[i % 5]), x, z, 1.75); i++; }
  }
  /** Portões de cada etapa: quanto maior a vila, mais saídas. */
  private plan(): Gate[] {
    const N = this.N, W = this.W, l: Gate[] = [];
    for (const s of [-1, 1] as const) {
      l.push({ x: s * H, z: GATE_Z, along: 'z', out: s });
      if (W > H) l.push({ x: s * 11, z: -N, along: 'x', out: -1, wall: 'n' }, { x: s * 11, z: -H, along: 'x', out: 1 });
      else if (N > H) l.push({ x: s * H, z: -12.3, along: 'z', out: s, wall: s < 0 ? 'w' : 'e' });
      if (W > 15) l.push({ x: s * W, z: -17.2, along: 'z', out: s, wall: s < 0 ? 'w' : 'e' });
    }
    return l;
  }
  private inMine = (p: Vec, m = 0) => p.x > MINE.x0 - m && p.x < MINE.x1 + m && p.z > MINE.z0 - m && p.z < MINE.z1 + m;
  private buildForest() {
    for (let gx = -EDGE; gx <= EDGE; gx += 2.15) for (let gz = -NORTH; gz <= EDGE; gz += 2.15) {
      const x = gx + rnd(-0.55, 0.55), z = gz + rnd(-0.55, 0.55);
      if (Math.abs(x) < H + 2.2 && Math.abs(z) < H + 1.2) continue; // clareira da vila
      if (z < -H && z > -this.N - 9.5 && Math.abs(x) < H + 2.5) continue; // campo dos ursos
      if (z > H && z < H + 13.5 && x > -6.6 && x < 7.4) continue; // fila de clientes
      this.trees.push({ x, z, hp: 2, shake: 0, cd: 0, grow: 1, s: rnd(0.88, 1.16), ry: rnd(0, 6.3) });
    }
    for (let i = 0; i < 16; i++) {
      const p = { x: MINE.x0 + 1.6 + (i % 4) * 2.55 + rnd(-0.5, 0.5), z: MINE.z0 + 1.6 + Math.floor(i / 4) * 3.7 + rnd(-0.6, 0.6) };
      if (Math.abs(p.z - GATE_Z) < 1.4 && p.x < MINE.x0 + 3) continue;
      if (p.x < 13 && p.z < -5) continue; // saída da ala direita
      this.crystals.push({ ...p, hp: 4, shake: 0, cd: 0, grow: 1, s: rnd(0.85, 1.1), ry: rnd(0, 6) });
    }
  }

  // ---------- estado ----------
  has = (id: string) => this.owned.has(id);
  /** Distância do centro até a muralha norte. */
  get N() { return FRONT[this.size]; }
  /** Meia largura da parte norte, que cresce com as alas. */
  get W() { return WING[Number(this.has('wing1')) + Number(this.has('wing2'))]; }
  /** Os flancos só são atacados depois da primeira torre lateral. */
  get flanks() { return this.has('wing1') && this.has('tower6'); }
  get biome() { return biome(this.level); }
  /** A próxima horda (ou a atual) decide a vitória. */
  get last() { return this.streak >= DOMINATE || this.wave + Number(!this.fight) >= LAST_WAVE; }
  get broken() { return this.sides.some(s => s.broken); }
  /** Saúde da muralha mais fraca. */
  get wall() { return Math.min(...this.sides.map(s => s.hp)); }
  private get weakest() { return this.sides.reduce((a, b) => (b.hp < a.hp ? b : a)); }
  /** Ponto junto de uma muralha: posição ao longo dela e quanto para dentro. */
  private spot(k: Side, along: number, depth: number): [number, number] { return k === 'n' ? [along, -this.N + depth] : k === 'w' ? [-this.W + depth, along] : [this.W - depth, along]; }
  /** Distância até a muralha: positiva do lado de fora. */
  private out(p: Vec, k: Side) { return k === 'n' ? -this.N - p.z : k === 'w' ? -this.W - p.x : p.x - this.W; }
  private mendSpot(s: Wall): [number, number] { return s.k === 'n' ? [clamp(this.player.x, -2, 2), -this.N + 1.6] : this.spot(s.k, -14.4, 1.6); }
  /** Caminho entre o centro e as alas, pelo corredor livre entre o quartel e as casas. */
  private via(p: Vec, x: number, z: number): [number, number] {
    const lane = -12.4, wing = (a: number, b: number) => b < -H && Math.abs(a) > H, px = Math.abs(p.x);
    if (wing(x, z) && !wing(p.x, p.z)) {
      const s = Math.sign(x);
      if (p.z > -H) return [s * 3.6, -H - 1.6];
      return px < 4.6 && Math.abs(p.z - lane) > 0.5 ? [s * 3.9, lane] : [s * (H + 0.6), lane];
    }
    if (this.W > H && p.z < -H && px > 4.4 && !wing(x, z) && (z > -H || px > H)) {
      const s = Math.sign(p.x);
      return px > H + 0.8 ? [s * (H + 0.6), lane] : [s * 3.9, lane];
    }
    return [x, z];
  }
  /** Quantas expansões a vila já teve. */
  get size() { return [1, 2, 3, 4].filter(i => this.has('expand' + i)).length; }
  /** Vagas de caçador já compradas, vivos ou não. */
  get hired() { return 2 * ['hunters', 'hunters2', 'hunters3', 'hunters4'].filter(this.has).length; }
  get bag() { return BAG[Number(this.has('bag')) + Number(this.has('bag2'))] + 5 * this.sk('pack'); }
  get held() { return this.carry.wood + this.carry.meat + this.carry.gem; }
  /** Sujeira e casas destruídas espantam clientes e derrubam os preços. */
  get mood() { return Math.max(0.35, 1 - this.trash.length * 0.016 - this.houses.filter(h => h.ruin).length * 0.12); }
  price = (r: Res) => PRICE[r] * this.biome.price[r] * this.mult * this.demand[r] * this.mood;
  get wallLevel() { return this.has('wall3') ? 3 : this.has('wall2') ? 2 : 1; }
  get army() { return 1 + 0.2 * (this.ranks.forge ?? 0); }
  get mult() { return (1 + 0.25 * (this.level - 1)) * (1 + 0.15 * (this.ranks.market ?? 0)); }
  get axes() { return 1 + ['axe2', 'axe3', 'axe4'].filter(this.has).length; }
  save(): Save {
    const back = zero(); // o que está em trânsito volta para a pilha de origem
    for (const [r, b] of this.belts) back[r] += b.d.length;
    for (const g of this.ground) back[g.k]++;
    return { v: 1, level: this.level, cash: this.cash, carry: { ...this.carry }, pile: { wood: this.pile.wood + back.wood, meat: this.pile.meat + back.meat, gem: this.pile.gem + back.gem }, table: { ...this.table }, bank: this.bank, owned: [...this.owned], paid: { ...this.paid }, wave: this.wave - Number(this.fight), ranks: { ...this.ranks }, wall: this.sides[0].hp, flanks: [this.sides[1].hp, this.sides[2].hp], streak: this.streak, sold: { ...this.sold }, trash: this.trash.length, lives: this.lives, hunters: this.hunters.length, powers: { ...this.powers }, offer: [...this.offer], stars: this.stars };
  }
  load(s: Save | null, level = 1) {
    this.level = s?.level ?? level;
    if (s) {
      Object.assign(this, { cash: s.cash, bank: s.bank });
      for (const r of RES) { this.carry[r] = s.carry[r] | 0; this.pile[r] = s.pile[r] | 0; this.table[r] = s.table[r] | 0; }
      this.paid = { ...s.paid };
      for (const id of s.owned) if (id !== 'boss') this.owned.add(id);
      delete this.paid.boss;
      this.wave = s.wave ?? 0; this.ranks = { ...s.ranks }; [s.wall, ...(s.flanks ?? [])].forEach((v, i) => { this.sides[i].hp = Math.max(0.3, v ?? 1); }); this.streak = s.streak ?? 0; this.sold = { ...zero(), ...s.sold }; this.lives = clamp(s.lives ?? LIVES, 1, LIVES);
      this.powers = { ...s.powers }; this.offer = [...(s.offer ?? [])]; this.stars = s.stars ?? 0;
    }
    this.buildFront(); this.clearField();
    for (let i = 0; i < (s?.trash ?? 0); i++) this.litter();
    for (const u of TOWN_UP) if (this.has(u.id)) this.addHelper(u.id);
    this.vila.visible = this.has('base');
    for (let i = 0; i < TOWERS.length; i++) if (this.has('tower' + (i + 1))) this.addTower(i);
    this.addHunters(Math.min(this.hired, s?.hunters ?? this.hired));
    if (this.has('jacks')) this.addWorkers('wood');
    if (this.has('miners')) this.addWorkers('gem');
    if (this.has('mine')) this.openMine();
    for (const r of RES) if (this.has('belt' + r[0].toUpperCase() + r.slice(1))) this.addBelt(r);
    if (!this.has('base')) for (let i = 0; i < 2; i++) this.spawnBear(-3 + i * 6, -9);
    this.player.hp = this.hpMax; this.callWolves();
    this.syncProps();
    this.refreshPads();
  }
  private syncProps() {
    this.mina.visible = this.has('mine');
    for (const r of RES) {
      const t = this.vila.getObjectByName('tray-' + r)!;
      t.visible = r === 'meat' ? this.has('tower1') : r === 'wood' ? this.has('jacks') : this.has('miners');
    }
  }
  private refreshPads() {
    const next = (l: Upgrade[]) => { const u = l.find(o => o.repeat || !this.has(o.id)); return u && (u.after ?? []).every(this.has) ? [u] : []; };
    const open = this.has('base') ? [...next(ECONOMY), ...next(ARMY_UP), ...next(TOWN_UP), ...(this.hunters.length < this.hired ? [REHIRE] : [])] : [ECONOMY[0]];
    for (const p of [...this.pads]) if (!open.includes(p.u)) { this.scene.remove(p.group); p.tex.dispose(); this.pads.splice(this.pads.indexOf(p), 1); }
    for (const u of open) if (!this.pads.some(p => p.u === u)) this.addPad(u);
  }
  private at = (u: Upgrade): [number, number] => u.tower !== undefined ? this.spot(...TOWERS[u.tower], TOWERS[u.tower][0] === 'e' ? 3.1 : 1.9) : u.at; // à direita, longe da muralha para não ficar atrás dela
  private addPad(u: Upgrade) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const group = new THREE.Group(); group.position.set(this.at(u)[0], 0.06, this.at(u)[1]);
    const base = this.slab(2.6, 2.6, '#ffffff', 0, 0, 0, 0.35), dark = this.slab(2.36, 2.36, '#6f6a55', 0, 0, 0.01, 0.28);
    const fill = this.slab(2.36, 2.36, '#2fa8f0', 0, 0, 0.02, 0.28);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    face.rotation.x = -Math.PI / 2; face.position.y = 0.03;
    group.add(base, dark, fill, face);
    group.scale.setScalar(0.01);
    this.scene.add(group);
    const cost = u.pay ? u.cost : Math.round(u.cost * (1 + 0.2 * (this.level - 1)) * 1.35 ** (this.ranks[u.id] ?? 0) / 10) * 10;
    this.trash = this.trash.filter(t => Math.hypot(t.x - this.at(u)[0], t.z - this.at(u)[1]) > 2.1); // nada por cima da placa
    this.pads.push({ u, cost, paid: Math.min(cost - 1, this.paid[u.id] ?? 0), group, fill, canvas, tex, shown: -1, pop: 0, dwell: 0 });
  }
  private drawPad(p: Pad) {
    const left = p.cost - p.paid;
    if (p.shown === left) return;
    p.shown = left;
    const g = p.canvas.getContext('2d')!;
    g.clearRect(0, 0, 256, 256);
    g.drawImage(images[p.u.icon], 50, 4, 156, 156);
    const t = String(left);
    g.font = '76px "Lilita One", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    const w = g.measureText(t).width, x = 128 - (w + 64) / 2;
    g.drawImage(images[p.u.pay ?? 'cash'], x - 4, 164, 62, 62);
    g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = '#2b2430'; g.strokeText(t, x + 64, 196);
    g.fillStyle = '#fff'; g.fillText(t, x + 64, 196);
    p.tex.needsUpdate = true;
    p.fill.scale.y = Math.max(0.001, p.paid / p.cost);
    p.fill.position.z = 1.18 * (1 - p.paid / p.cost);
  }
  private pop3(o: THREE.Object3D, delay = 0) { o.scale.setScalar(0.001); this.tweens.push({ o, t: 0, delay }); }

  private buy(p: Pad) {
    const u = p.u, [ux, uz] = this.at(u);
    if (u === REHIRE) this.addHunters(1);
    else if (u.repeat) this.ranks[u.id] = (this.ranks[u.id] ?? 0) + 1; else this.owned.add(u.id);
    delete this.paid[u.id];
    this.scene.remove(p.group); p.tex.dispose(); this.pads.splice(this.pads.indexOf(p), 1);
    sfx('up'); buzz(40);
    this.burst(ux, 0.6, uz, 26, ['#ffd23e', '#fff', '#ff8a1f'], 7);
    this.say(u.name + '!', ux, 3.4, uz, true);
    this.shake = 0.35;
    if (u.id === 'base') {
      this.vila.visible = true;
      this.buildFront();
      this.vila.children.forEach((c, i) => { if (c.visible) this.pop3(c, i < 3 ? 0 : i * 0.035); });
    }
    if (u.id === 'tower6') { this.clearField(); banner('Flancos abertos', 'Agora eles também atacam pelos lados'); }
    if (u.id.startsWith('tower')) { this.addTower(Number(u.id[5]) - 1); this.pop3(this.towers[this.towers.length - 1].root); }
    if (u.id.startsWith('hunters')) this.addHunters(2);
    if (TOWN_UP.includes(u)) this.addHelper(u.id);
    if (/^(wall|expand|wing)/.test(u.id)) {
      for (const s of this.sides) { s.hp = 1; s.broken = false; } this.buildFront(); this.clearField(); this.shake = 0.9;
      this.frontG.children.forEach((c, i) => { if (c.children.length) this.pop3(c, i * 0.05); });
      for (let x = -this.W; x <= this.W; x += 1.5) this.burst(x, 0.5, -this.N, 4, ['#fff', '#f3cd8c'], 5, 0.4);
    }
    if (u.id === 'fire' || u.id === 'cannon') for (const t of this.towers) { this.arm(t); this.burst(t.x, 2.6, t.z, 14, ['#ffd23e', '#ff8a1f', '#fff'], 6); }
    if (u.id === 'hbow' || u.id === 'hgun') for (const h of this.hunters) this.burst(h.x, 1.4, h.z, 12, ['#ffd23e', '#fff'], 5);
    if (u.id === 'jacks') this.addWorkers('wood');
    if (u.id === 'miners') this.addWorkers('gem');
    if (u.id === 'mine') { this.openMine(); this.shake = 0.8; this.mina.children.forEach(c => this.pop3(c)); this.crystals.forEach(c => { c.grow = -rnd(0, 0.6); }); }
    if (u.id === 'beltWood') this.addBelt('wood');
    if (u.id === 'beltMeat') this.addBelt('meat');
    if (u.id === 'beltGem') this.addBelt('gem');
    this.syncProps();
    if (u.id === 'jacks') this.pop3(this.vila.getObjectByName('tray-wood')!);
    if (u.id === 'miners') this.pop3(this.vila.getObjectByName('tray-gem')!);
    this.refreshPads();
  }
  private clearField() {
    const N = this.N, m = this.W + (this.flanks ? 10 : 2.5); // campo aberto por onde os animais chegam
    this.trees = this.trees.filter(t => !(t.z < -H + 1 && t.z > -N - 9.5 && Math.abs(t.x) < m) && !this.exits.some(e => dist(t, e.along === 'x' ? { x: e.x, z: e.z + e.out * 1.6 } : { x: e.x + e.out * 1.6, z: e.z }) < 2.2));
  }
  private addTower(i: number) {
    const [x, z] = this.spot(...TOWERS[i], 1.6), root = new THREE.Group(), head = solid(A.crossbowGeo());
    head.position.y = 1.95; head.rotation.y = Math.PI;
    root.add(solid(A.towerGeo()), head); root.position.set(x, 0, z);
    this.scene.add(root);
    const t: Tower = { at: TOWERS[i], x, z, cd: 0.5, head, gun: 'bolt', root, kick: 0 };
    this.towers.push(t); this.arm(t);
  }
  private arm(t: Tower) {
    const gun = this.has('cannon') ? 'ball' : this.has('fire') ? 'fire' : 'bolt';
    if (gun === 'ball' && t.gun !== 'ball') { const h = solid(A.cannonGeo()); h.position.copy(t.head.position); h.rotation.y = t.head.rotation.y; t.root.remove(t.head); t.root.add(h); t.head = h; }
    t.gun = gun;
  }
  private addHelper(id: string) {
    this.helpers.push({ job: id.startsWith('sweep') ? 'sweep' : id.startsWith('mason') ? 'mason' : 'fire', x: rnd(-3, 1), z: -10, t: 0, ry: 0, walk: 0 });
  }
  private litter() {
    if (this.trash.length >= 45) return;
    for (let k = 0; k < 8; k++) {
      const z = rnd(-this.N + 3, H - 3), w = (z < -H - 1 ? this.W : H) - 1.2, q = { x: rnd(-w, w), z, ry: rnd(0, 6) };
      if (this.towers.some(t => dist(t, q) < 2)) continue;
      if (this.houses.some(h => dist(h, q) < h.r + 0.5) || dist(q, { x: FIRE[0], z: FIRE[1] }) < 1.8 || this.pads.some(o => Math.hypot(this.at(o.u)[0] - q.x, this.at(o.u)[1] - q.z) < 1.9)) continue;
      this.trash.push(q); return;
    }
  }
  private ruin(h: House, on: boolean) {
    h.ruin = on; h.burn = 0; h.water = 0; h.wood = 0;
    h.mesh.material = on ? charred : A.toon;
    if (on) { h.mesh.scale.set(1, 0.45, 1); this.burst(h.x, 1, h.z, 24, ['#3a3440', '#8a8fa4', '#ff8a1f'], 6, 0.5); this.shake = 0.7; banner('Casa destruída!', 'Leve lenha até ela para reconstruir'); }
    else { this.pop3(h.mesh); this.burst(h.x, 1.5, h.z, 24, ['#ffd23e', '#fff'], 6); sfx('up'); }
  }
  /** Lixo, incêndios e a equipe que cuida disso. */
  private stepTown(dt: number) {
    const n = this.size, p = this.player;
    // oferta e procura: quem vende muito do mesmo derruba o preço
    const lanes = this.lanes(), total = lanes.reduce((a, r) => a + this.sold[r] + 7, 0);
    for (const r of RES) {
      this.sold[r] *= Math.exp(-dt / 55);
      const share = ((this.sold[r] + 7) / total) * lanes.length;
      this.demand[r] += (clamp(1.75 - 0.75 * share, 0.3, 1.75) - this.demand[r]) * Math.min(1, dt * 0.8);
    }
    if (!n) return;
    if ((this.trashCd -= dt) <= 0) { this.trashCd = rnd(5.5, 8.5) / n; this.litter(); }
    for (let i = this.trash.length - 1; i >= 0; i--) if (!p.dead && dist(this.trash[i], p) < 1.3) { const q = this.trash[i]; this.trash.splice(i, 1); this.burst(q.x, 0.4, q.z, 6, ['#8d7aa6', '#fff'], 3); sfx('drop'); }
    if (n > 1 && (this.fireCd -= dt) <= 0) {
      this.fireCd = rnd(60, 95) / this.biome.fires / (n - 1) ** 0.6;
      const l = this.houses.filter(h => h.home && !h.ruin && !h.burn);
      if (l.length) { l[(Math.random() * l.length) | 0].burn = 0.01; banner('Incêndio na vila!', 'Fique perto da casa para apagar'); sfx('hurt'); }
    }
    for (const h of this.houses) {
      const near = !p.dead && dist(h, p) < h.r + 1.6;
      if (h.burn) {
        h.burn += dt;
        if (Math.random() < dt * 26) this.chips.push({ x: h.x + rnd(-1, 1), y: rnd(1.2, 2.6), z: h.z + rnd(-1, 1), vx: 0, vy: rnd(1.5, 3), vz: 0, t: 0, life: rnd(0.5, 0.9), s: rnd(0.5, 1.1), c: ['#ffd23e', '#ff8a1f', '#ff5a1f', '#4a4450'][(Math.random() * 4) | 0], g: 0 });
        if (near) this.splash(p, h, dt);
        if (h.water > 2) { h.burn = 0; h.water = 0; sfx('up'); this.say('Fogo apagado!', h.x, 3.4, h.z, true); }
        else if (h.burn > 32) this.ruin(h, true);
      } else if (h.ruin && near && this.carry.wood > 0 && (p.drop -= dt) <= 0) {
        p.drop = 0.08; this.carry.wood--; this.stackShown.wood = Math.min(this.stackShown.wood, this.carry.wood);
        this.fly('wood', [p.x, 1.4, p.z], () => [h.x, 1, h.z], undefined, 0.25); sfx('chop');
        if (++h.wood >= 12) this.ruin(h, false);
      }
    }
    for (const w of this.helpers) this.stepHelper(w, dt);
  }
  private splash(from: Vec, h: House, dt: number) {
    h.water += dt;
    if (Math.random() < dt * 30) { const d = dist(from, h) || 1; this.chips.push({ x: from.x, y: 1.3, z: from.z, vx: ((h.x - from.x) / d) * 5, vy: 5, vz: ((h.z - from.z) / d) * 5, t: 0, life: 0.6, s: 0.28, c: Math.random() < 0.5 ? '#4ab8ff' : '#d6f3ff', g: 13 }); }
  }
  private stepHelper(w: Helper, dt: number) {
    const go = (gx: number, gz: number, stop: number) => {
      const [x, z] = this.via(w, gx, gz); if (x !== gx) stop = 0;
      const dx = x - w.x, dz = z - w.z, d = Math.hypot(dx, dz);
      if (d > 0.1) w.ry = turn(w.ry, Math.atan2(dx, dz), dt * 9);
      if (d <= stop) return true;
      const s = w.job === 'fire' ? 5.4 : 3.8; w.x += (dx / d) * s * dt; w.z += (dz / d) * s * dt; w.walk += dt * 11;
      for (const h of this.houses) this.circle(w, h.x, h.z, h.r + 0.25);
      return false;
    };
    const near = <T extends Vec>(l: T[]) => l.reduce<T | null>((a, b) => (!a || dist(w, b) < dist(w, a) ? b : a), null);
    if (w.job === 'sweep') {
      const mates = this.helpers.filter(o => o.job === 'sweep'), k = mates.indexOf(w);
      const q = near(this.trash.filter((_, i) => mates.length < 2 || this.trash.length < mates.length || i % mates.length === k));
      if (!q) { go(-3 + k * 1.5, -9.5, 0.5); return; }
      if (go(q.x, q.z, 0.8) && (w.t += dt) > 0.7) { w.t = 0; this.trash.splice(this.trash.indexOf(q), 1); this.burst(q.x, 0.4, q.z, 6, ['#8d7aa6', '#fff'], 3); }
    } else if (w.job === 'fire') {
      const h = near(this.houses.filter(o => o.burn > 0));
      if (!h) { go(2 + (this.helpers.indexOf(w) % 2) * 1.4 - 0.7, -11.2, 0.4); return; }
      if (go(h.x, h.z, h.r + 1.2)) this.splash(w, h, dt);
    } else { // pedreiro gasta a lenha da pilha
      const ruin = near(this.houses.filter(o => o.ruin)), post = this.helpers.indexOf(w) % 2 ? -2 : 3;
      const weak = this.weakest, wall = weak.hp < 0.97;
      if (!wall && !ruin) { go(post, -this.N + 4.6, 0.5); return; }
      const there = wall ? (weak.k === 'n' ? go(post, -this.N + 1.1, 0.7) : go(...this.spot(weak.k, -14.4, 1.1), 0.7)) : go(ruin!.x, ruin!.z, ruin!.r + 0.9);
      if (!there || this.pile.wood <= 0 || (w.t += dt) < 0.45) return;
      w.t = 0; this.pile.wood--; sfx('chop');
      if (wall) { this.mend(weak); this.burst(w.x, 0.9, w.z, 4, ['#fff', '#e39a68'], 3); }
      else { this.burst(ruin!.x, 1, ruin!.z, 4, ['#fff', '#e39a68'], 4); if (++ruin!.wood >= 12) this.ruin(ruin!, false); }
    }
  }
  private mend(s: Wall) { s.hp = Math.min(1, s.hp + 14 / this.wallMax + 0.008); }
  private addHunters(count: number) {
    const posts = [-5.2, 6.2, 0.6, -1.4, 2.4, -8, 4.4, -3.4];
    for (let i = 0; i < count; i++) {
      const post = posts.find(x => !this.hunters.some(h => h.post === x)) ?? 0, n = this.hunters.length;
      this.hunters.push({ x: -1.4 + n * 0.6, z: -this.N + 4, hp: 55, cd: n * 0.2, ry: Math.PI, walk: 0, kick: 0, post });
    }
  }
  private addWorkers(kind: 'wood' | 'gem') {
    for (let i = 0; i < 3; i++) this.workers.push({ kind, x: kind === 'wood' ? -H - 1.4 : H + 1.4, z: -3 + i * 1.6, target: null, t: 0, ry: 0, walk: 0 });
  }
  private openMine() { this.trees = this.trees.filter(t => !this.inMine(t, 1.4)); }
  private addBelt(r: Res) {
    const pts = BELTS[r]; let len = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
      const m = solid(A.beltGeo(l + 0.9), 0.03);
      m.position.set((ax + bx) / 2, 0.02 - i * 0.012, (az + bz) / 2); m.rotation.y = Math.atan2(bx - ax, bz - az);
      this.scene.add(m);
      if (this.time > 0) this.pop3(m, i * 0.12);
      len += l;
    }
    this.belts.set(r, { d: [], cd: 0, len });
  }
  /** Vida de um urso comum: sobe a cada horda. */
  private get unit() { return (3 + 0.75 * this.wave + 0.095 * this.wave ** 2) * (1 + 0.1 * (this.level - 1)); }
  private spawnBear(x?: number, z?: number, foe: Foe = 'bear', horde = false, side: Side = 'n') {
    const f = FOES[foe], hp = Math.max(1, Math.round(this.unit * f.hp)), boss = foe === 'king';
    const slot = side === 'n' ? (boss ? 0 : rnd(-this.W + 1, this.W - 1)) : rnd(-this.N + 1.5, -H - 1.5), at = this.spot(side, slot, -rnd(8, 10));
    this.bears.push({ x: x ?? at[0], z: z ?? at[1], hp, max: hp, ry: 0, s: f.s * (f.s > 1.5 ? 1 : rnd(0.9, 1.07)), cd: 0, flash: 0, seen: 0, walk: rnd(0, 6), slot, side, foe, boss, horde, in: false, dead: 0, lunge: 0, kx: 0, kz: 0, slow: 0 });
  }
  /** Com as alas prontas, cada horda tem uma frente principal e ataca também pelas outras. */
  private pickSide(): Side {
    if (!this.flanks) return 'n';
    return Math.random() < (this.last ? 0 : 0.45) ? this.mainSide : (['n', 'w', 'e'] as Side[])[(Math.random() * 3) | 0];
  }
  private startHorde() {
    this.breached = false;
    const last = this.last, w = ++this.wave, n = Math.round(Math.min(40, 3 + Math.round(w * 1.65)) * (this.flanks ? 0.72 : 1)), q: Foe[] = [];
    for (let i = 0; i < n; i++) {
      const k = Math.random();
      q.push(w >= FOES.iron.from && k < 0.2 ? 'iron' : w >= FOES.boar.from && k < 0.42 ? 'boar' : w >= FOES.wolf.from && k < 0.72 ? 'wolf' : 'bear');
    }
    if (last) q.splice(Math.floor(n / 2), 0, 'king', ...(this.flanks ? ['white', 'white'] as Foe[] : []));
    else if (w % 10 === 0) q.splice(Math.floor(n / 2), 0, 'king');
    else if (w % 5 === 0) for (let i = 0; i < Math.ceil(w / 10); i++) q.splice(Math.floor(n / 2), 0, 'white');
    this.queue = q; this.hordeSize = q.length; this.fight = true; this.waveT = HORDE_MAX * (last || w % 10 === 0 ? 1.5 : 1); this.spawnCd = 0;
    this.hordeMin = 1; this.sinceSpawn = 0; this.mainSide = (['n', 'w', 'e'] as Side[])[(Math.random() * 3) | 0];
    const fresh = (Object.keys(FOES) as Foe[]).find(k => FOES[k].from === w);
    const from = !this.flanks ? '' : this.mainSide === 'n' ? 'O grosso vem pela frente' : this.mainSide === 'w' ? 'O grosso vem pela esquerda' : 'O grosso vem pela direita';
    if (last) banner('Batalha final!', this.flanks ? 'Eles vêm por todos os lados' : 'O Urso-Rei reuniu todos os animais');
    else banner('Horda ' + w, w % 10 === 0 ? FOES.king.intro : w % 5 === 0 ? FOES.white.intro : fresh ? FOES[fresh].intro : from || 'Eles estão mais fortes');
    sfx('roar'); buzz(120); this.shake = Math.max(this.shake, 0.6);
  }
  private stepHorde(dt: number) {
    if (!this.has('base')) return; // a pressão começa com a vila, comprando ou não
    this.waveT -= dt;
    if (!this.fight) { if (this.waveT <= 0) this.startHorde(); return; }
    this.spawnCd -= dt; this.sinceSpawn += dt; this.hordeMin = Math.min(this.hordeMin, this.wall);
    if (this.queue.length && this.spawnCd <= 0 && this.bears.length < 42) {
      this.spawnCd = this.queue[0] === 'wolf' ? 0.25 : 0.6;
      const f = this.queue.shift()!; this.sinceSpawn = 0;
      this.spawnBear(undefined, undefined, f, true, f === 'king' ? 'n' : this.pickSide());
      if (f === 'king' || f === 'white') { sfx('roar'); this.shake = 1; }
    }
    const left = this.queue.length + this.bears.filter(b => b.horde && !b.dead).length;
    if (left && this.waveT > 0) return;
    const last = this.last;
    this.fight = false; this.waveT = CALM; this.spawnCd = 2;
    if (left) { // não venceu a tempo: a mesma horda volta depois
      this.wave--; this.queue = []; if (this.streak < DOMINATE) this.streak = 0;
      for (const b of this.bears) if (b.horde) this.burst(b.x, 0.8, b.z, 6, ['#fff', '#e8ddd0'], 4, 0.45);
      this.bears = this.bears.filter(b => !b.horde);
      banner('A horda recuou', 'Reforce a defesa: ela vai voltar');
      return;
    }
    const prize = Math.round((10 + this.wave * 6) * this.mult); this.cash += prize;
    for (const s of this.sides) s.hp = Math.min(1, s.hp + 0.25);
    sfx('win');
    const won = starsFor(this.wave) + (last ? WIN_STARS : 0); this.stars += won;
    if (last) { // vitória: a região está salva
      this.over = true; this.shake = 1.5; buzz(200);
      for (const b of this.bears) this.burst(b.x, 0.8, b.z, 6, ['#fff', '#e8ddd0'], 4, 0.45);
      this.bears = []; this.burst(this.player.x, 2, this.player.z, 70, ['#ffd23e', '#fff', '#ff8a1f', '#48bb4c'], 11, 0.4);
      banner('Vitória!', this.biome.name + ' está em paz'); this.onStars(won); this.onWin(); return;
    }
    const easy = this.wave >= DOMINATE_FROM && !this.breached && this.hordeMin > EASY_WALL && this.sinceSpawn < EASY_TIME;
    if (this.streak < DOMINATE) this.streak = easy ? this.streak + 1 : 0;
    if (this.streak >= DOMINATE) banner('Os animais estão em fuga!', 'Prepare-se: a próxima é a batalha final');
    else banner('Horda vencida!', easy ? `Sem dificuldade: ${this.streak} de ${DOMINATE} para a batalha final` : '+' + prize + ' de recompensa');
    this.offer = this.draw3(); this.offerT = 1.9;
    this.onStars(won);
  }
  /** Três poderes diferentes entre os que ainda podem subir de nível. */
  private draw3() {
    const l = POWERS.filter(p => this.pw(p.id) < POWER_MAX).map(p => p.id), out: string[] = [];
    while (out.length < 3 && l.length) out.push(...l.splice((Math.random() * l.length) | 0, 1));
    return out;
  }
  choose(id: string) {
    if (!this.offer.includes(id)) return;
    this.powers[id] = this.pw(id) + 1; this.offer = [];
    const p = this.player; sfx('up'); buzz(40); this.shake = Math.max(this.shake, 0.35);
    this.burst(p.x, 1, p.z, 26, ['#ffd23e', '#fff', '#4ab8ff'], 7);
    this.callWolves();
  }
  private callWolves() {
    while (this.allies.length < this.pw('wolf')) {
      const a = this.allies.length * 2.1, p = this.player;
      this.allies.push({ x: p.x + Math.sin(a) * 1.8, z: p.z + Math.cos(a) * 1.8, cd: 0, ry: 0, walk: 0, bite: 0 });
    }
  }
  private stepPowers(dt: number) {
    const p = this.player;
    if (this.offer.length && !this.over && !p.dead && (this.offerT -= dt) <= 0) { this.offerT = 1e9; this.onOffer(); }
    this.guard = Math.max(0, this.guard - dt);
    const rain = this.pw('rain');
    if (rain && this.fight && (this.rainCd -= dt) <= 0) {
      const l = this.bears.filter(b => b.horde && !b.dead && this.out(b, b.side) < 7).sort((a, b) => dist(a, p) - dist(b, p)).slice(0, [4, 7, 10][rain - 1]);
      this.rainCd = l.length ? 8 : 0.5;
      for (const b of l) this.bolts.push({ x: b.x + rnd(-1, 1), y: rnd(9, 13), z: b.z + rnd(-1, 1), b, dmg: this.unit * 0.55, kind: 'fire', splash: 0 });
      if (l.length) sfx('shoot');
    }
    const base = this.has('base');
    for (const [i, w] of this.allies.entries()) {
      w.cd -= dt; w.bite = Math.max(0, w.bite - dt * 4);
      let foe: Bear | null = null, bd = 8;
      if (!p.dead) for (const b of this.bears) if (!b.dead && dist(b, p) < 8.5 && (!base || this.inside(w) === this.inside(b))) { const d = dist(b, w) + (this.allies.some((o, j) => j < i && dist(o, b) < 1.6) ? 2 : 0); if (d < bd) { bd = d; foe = b; } }
      const a = this.time * 0.25 + i * 2.1, tx = foe ? foe.x : p.x + Math.sin(a) * 2.2, tz = foe ? foe.z : p.z + Math.cos(a) * 2.2;
      const dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz), stop = foe ? 0.9 + 0.8 * foe.s : 0.6;
      if (d > stop) { const v = Math.min(9, foe ? 8 : 2 + d * 2.2); w.x += (dx / d) * v * dt; w.z += (dz / d) * v * dt; w.walk += v * dt * 2.2; }
      if (d > 0.3) w.ry = turn(w.ry, Math.atan2(dx, dz), dt * 10);
      if (foe && d <= stop + 0.3 && w.cd <= 0) { w.cd = 0.7; w.bite = 1; this.hitBear(foe, 0.6 + this.unit * 0.16, true); }
      for (const t of this.trees) if (t.grow > 0.2 && Math.abs(t.x - w.x) < 1 && Math.abs(t.z - w.z) < 1) this.circle(w, t.x, t.z, 0.75);
      for (const t of this.towers) this.circle(w, t.x, t.z, 1.6);
      if (base) for (const h of this.houses) this.circle(w, h.x, h.z, h.r + 0.4);
      for (const o of this.allies) if (o !== w) this.circle(w, o.x, o.z, 1);
      this.walls(w, 0.4, true);
      // preso atrás de um muro ou longe demais: reaparece ao lado do herói
      if (!p.dead && (dist(w, p) > 11 || (!foe && base && this.inside(w) !== this.inside(p) && dist(w, p) > 3.5))) { w.x = p.x - Math.sin(p.ry) * 1.3; w.z = p.z - Math.cos(p.ry) * 1.3; this.burst(w.x, 0.6, w.z, 6, ['#fff', '#c5cbdb'], 3); }
    }
  }
  /** Raio que salta do animal atingido para os vizinhos. */
  private zap(from: Bear, dmg: number, n: number) {
    let at: Vec = from; const done = [from];
    for (let i = 0; i < n; i++) {
      const b = this.bears.filter(o => !o.dead && !done.includes(o) && dist(o, at) < 5).sort((a, c) => dist(a, at) - dist(c, at))[0];
      if (!b) return;
      for (let k = 0; k <= 7; k++) this.chips.push({ x: at.x + (b.x - at.x) * k / 7 + rnd(-0.2, 0.2), y: 1.2 + rnd(-0.25, 0.25), z: at.z + (b.z - at.z) * k / 7 + rnd(-0.2, 0.2), vx: 0, vy: 0, vz: 0, t: 0, life: 0.3, s: 0.34, c: k % 2 ? '#fff' : '#ffe94a', g: 0 });
      done.push(b); at = b; this.hitBear(b, dmg, true);
    }
  }
  private get wallMax() { return WALL_HP[this.wallLevel - 1] * this.army * (1 + 0.08 * this.sk('wall')); }
  private stepWall(dt: number) {
    if (!this.has('base')) return;
    if (this.wall > 0.7) this.warned = false;
    const p = this.player;
    for (const s of this.sides) {
      s.calm += dt;
      if (s.calm > 3 && s.hp < 1) s.hp = Math.min(1, s.hp + dt * 0.035);
      // lenha nas costas vira conserto rápido
      if (s.mesh && s.hp < 0.96 && !p.dead && this.inside(p) && this.out(p, s.k) > -2.6 && (s.k === 'n' || p.z < -H) && this.carry.wood > 0 && (p.drop -= dt) <= 0) {
        p.drop = 0.07; const from = this.back('wood', Math.min(this.carry.wood, 34)), [x, z] = this.spot(s.k, (s.k === 'n' ? p.x : p.z) + rnd(-2, 2), 0);
        this.carry.wood--; this.stackShown.wood = Math.min(this.stackShown.wood, this.carry.wood);
        this.fly('wood', from, () => [x, 0.9, z], () => { this.mend(s); sfx('chop'); }, 0.25);
      }
      if (s.broken && s.hp >= 0.3) { s.broken = false; sfx('up'); this.burst(...this.mid(s), 20, ['#fff', '#c9764c'], 6); }
    }
  }
  private mid(s: Wall): [number, number, number] { const [x, z] = this.spot(s.k, s.k === 'n' ? 0 : -(this.N + H) / 2, 0); return [x, 1, z]; }
  private hitWall(dmg: number, s = this.sides[0]) {
    if (s.broken || !dmg || this.over) return;
    s.calm = 0; s.hp -= dmg / this.wallMax;
    if (s.hp < 0.4 && !this.warned) { this.warned = true; banner('A muralha está cedendo!', this.breached ? 'Ataque os ursos ou conserte com lenha' : 'Se ela cair, você perde uma vida'); sfx('hurt'); buzz(120); }
    if (s.hp > 0) return;
    s.hp = 0; s.broken = true; this.shake = 1.3; buzz(200); sfx('roar');
    const [a, b] = s.k === 'n' ? [-this.W, this.W] : [-this.N, -H];
    for (let i = a; i <= b; i += 1) this.burst(this.spot(s.k, i, 0)[0], 0.8, this.spot(s.k, i, 0)[1], 5, ['#a85a3a', '#e39a68', '#fff'], 7, 0.4);
    if (this.breached || this.lives <= 0) { banner('A muralha caiu!', 'Leve lenha até ela para consertar'); return; }
    this.breached = true; this.lives--;
    banner('A muralha caiu!', this.lives > 1 ? `Restam ${this.lives} vidas: conserte com lenha` : this.lives ? 'Última vida: conserte com lenha' : 'Suas vidas acabaram');
    if (!this.lives) { this.over = true; this.player.dead = 1.6; this.player.hp = 0; }
    this.onDeath();
  }

  // ---------- efeitos ----------
  private burst(x: number, y: number, z: number, n: number, colors: string[], v = 4, s = 0.24) {
    for (let i = 0; i < n && this.chips.length < 420; i++) {
      const a = rnd(0, 6.3), r = rnd(0.3, 1) * v * 0.6;
      this.chips.push({ x, y, z, vx: Math.cos(a) * r, vy: rnd(0.4, 1) * v, vz: Math.sin(a) * r, t: 0, life: rnd(0.4, 0.8), s: rnd(0.5, 1) * s, c: colors[i % colors.length], g: 13 });
    }
  }
  private say(text: string, x: number, y: number, z: number, big = false) {
    if (this.pops.length > 6) return;
    const el = document.createElement('div');
    el.className = big ? 'pop big' : 'pop'; el.textContent = text;
    $('float').append(el);
    this.pops.push({ el, x, y, z, t: 0 });
  }
  private fly(k: Kind, from: [number, number, number], to: () => [number, number, number], done?: () => void, dur = 0.38) {
    if (this.items.length > 260) { done?.(); return; }
    this.items.push({ k, x: from[0], y: from[1], z: from[2], fx: from[0], fy: from[1], fz: from[2], t: 0, dur, to, done, ry: rnd(0, 6) });
  }
  private back(r: Res, i: number): [number, number, number] { // posição do item i nas costas
    const cols = RES.filter(k => this.stackShown[k] > 0 || this.carry[k] > 0), c = Math.max(0, cols.indexOf(r)), p = this.player;
    const side = (c - (cols.length - 1) / 2) * 0.82, b = -0.68, y = 0.62 + i * this.step(r), k = (i / 22) ** 1.5;
    return [p.x + Math.sin(p.ry) * b + Math.cos(p.ry) * side + this.lean.x * k, y, p.z + Math.cos(p.ry) * b - Math.sin(p.ry) * side + this.lean.z * k];
  }
  private step = (r: Kind) => r === 'wood' ? 0.255 : r === 'meat' ? 0.165 : r === 'gem' ? 0.27 : 0.105;
  private take(r: Res, from: [number, number, number]) {
    this.carry[r]++; sfx('pick');
    this.fly(r, from, () => this.back(r, Math.min(this.carry[r], 34)), () => { this.stackShown[r] = Math.min(this.carry[r], this.stackShown[r] + 1); }, 0.28);
  }
  private drops(r: Res, x: number, z: number, n: number) {
    for (let i = 0; i < n; i++) this.ground.push({ k: r, x, z, y: 0.8, vx: rnd(-3, 3), vz: rnd(-3, 3), vy: rnd(4, 7), age: 0 });
  }
  private toPile(r: Res, x: number, z: number, n: number) {
    for (let i = 0; i < n; i++) this.fly(r, [x + rnd(-0.6, 0.6), 0.6, z + rnd(-0.6, 0.6)], () => [PILE[r][0], 0.6, PILE[r][1]], () => { this.pile[r]++; }, 0.5 + i * 0.07);
  }

  // ---------- simulação ----------
  update(dt: number) {
    this.time += dt; this.fullCd -= dt;
    this.idle = this.pads.some(q => q.u.id !== 'base' && this.cash >= q.cost - q.paid) ? this.idle + dt : 0;
    this.stepPlayer(dt); this.stepAxes(dt); this.stepHorde(dt); this.stepBears(dt); this.stepPowers(dt); this.stepWall(dt); this.stepTown(dt); this.stepHunters(dt); this.stepTowers(dt); this.stepWorkers(dt); this.stepEconomy(dt);
    for (const t of this.trees) { t.shake *= Math.exp(-9 * dt); t.cd -= dt; if (t.grow < 1) { t.grow += t.grow < 0 ? (dt / 24) * this.biome.regrow : dt * 2.5; if (t.grow >= 0 && t.grow < 0.1 && dist(t, this.player) < 1.6) t.grow = -0.05; } }
    if (this.has('mine')) for (const c of this.crystals) { c.shake *= Math.exp(-9 * dt); c.cd -= dt; if (c.grow < 1) c.grow += c.grow < 0 ? dt / 12 : dt * 2.5; }
    for (let i = this.ground.length - 1; i >= 0; i--) {
      const g = this.ground[i], p = this.player; g.age += dt;
      if (g.y > 0.12 || g.vy > 0) { g.vy -= 24 * dt; g.y = Math.max(0.12, g.y + g.vy * dt); g.x += g.vx * dt; g.z += g.vz * dt; }
      const room = this.held < this.bag;
      if (!room && g.age > 0.4 && !p.dead && dist(g, p) < 1.4 && this.fullCd <= 0) { this.fullCd = 4; this.say('Mochila cheia!', p.x, 3, p.z); }
      if (room && g.age > 0.4 && !p.dead && dist(g, p) < 3.3) { this.ground.splice(i, 1); this.take(g.k, [g.x, g.y, g.z]); }
      else if (g.age > 45) this.ground.splice(i, 1);
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const f = this.items[i]; f.t += dt / f.dur;
      const k = Math.min(1, f.t), [x, y, z] = f.to(), e = k * k * (3 - 2 * k);
      f.x = f.fx + (x - f.fx) * e; f.z = f.fz + (z - f.fz) * e; f.y = f.fy + (y - f.fy) * e + Math.sin(k * Math.PI) * 1.7;
      if (f.t >= 1) { this.items.splice(i, 1); f.done?.(); }
    }
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const c = this.chips[i]; c.t += dt; c.vy -= c.g * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      if (c.g > 0 && c.y < 0.08) { c.y = 0.08; c.vy *= -0.35; c.vx *= 0.7; c.vz *= 0.7; }
      if (c.t > c.life) this.chips.splice(i, 1);
    }
    if (this.has('base') && Math.random() < dt * 15) this.chips.push({ x: FIRE[0] + rnd(-0.35, 0.35), y: 0.4, z: FIRE[1] + rnd(-0.35, 0.35), vx: rnd(-0.2, 0.2), vy: rnd(1.4, 2.6), vz: rnd(-0.2, 0.2), t: 0, life: rnd(0.5, 0.9), s: rnd(0.5, 0.9), c: ['#ffd23e', '#ff8a1f', '#ff5a1f'][(Math.random() * 3) | 0], g: 0 });
    const sky = this.biome.weather;
    if (sky && this.chips.length < 260 && Math.random() < dt * 22) {
      const up = this.biome.tree === 'burnt', side = this.biome.tree === 'palm';
      this.chips.push({ x: this.focus.x + rnd(-14, 14), y: up ? 0.2 : side ? rnd(0.3, 4) : 9, z: this.focus.z + rnd(-14, 14), vx: side ? 6 : rnd(-0.6, 0.6), vy: up ? rnd(1, 2.2) : side ? 0 : -2.6, vz: side ? -2 : rnd(-0.6, 0.6), t: 0, life: side ? 1.6 : 3.4, s: rnd(0.14, 0.3), c: sky[(Math.random() * sky.length) | 0], g: 0 });
    }
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const w = this.tweens[i];
      if ((w.delay -= dt) > 0) continue;
      w.t = Math.min(1, w.t + dt * 2.6);
      const q = w.t - 1; w.o.scale.setScalar(Math.max(0.001, 1 + 2.4 * q * q * q + 1.4 * q * q));
      if (w.t >= 1) this.tweens.splice(i, 1);
    }
  }
  /** Mantém o personagem do lado certo dos muros. Só o jogador usa os portões; a brecha vale para todos. */
  private walls(p: Vec, r: number, gates: boolean) {
    if (!this.has('base')) return;
    const w = r + 0.25, N = this.N, W = this.W, [n, l, e] = this.sides;
    const within = (v: number, a: number, b: number) => v > a - 0.3 && v < b + 0.3;
    const row = (z: number, a: number, b: number) => { const d = p.z - z; if (within(p.x, a, b) && Math.abs(d) < w) p.z = z + (d < 0 ? -w : w); };
    const col = (x: number, a: number, b: number) => { const d = p.x - x; if (within(p.z, a, b) && Math.abs(d) < w) p.x = x + (d < 0 ? -w : w); };
    // no vão de um portão, o jogador passa
    if (gates && this.exits.some(e => e.along === 'x' ? Math.abs(p.x - e.x) < GATE_W - 0.15 && Math.abs(p.z - e.z) < w + 0.1 : Math.abs(p.z - e.z) < GATE_W - 0.15 && Math.abs(p.x - e.x) < w + 0.1)) return;
    col(-H, -H, H); col(H, -H, H);
    row(H, -H, H);
    if (p.x > -4.8 && p.x < 5.8 && p.z < H && p.z > H - w - 1.05) p.z = H - w - 1.05; // o balcão é mais fundo que a cerca
    if (!n.broken) row(-N, -W, W);
    if (N > H) { if (!l.broken) col(-W, -N, -H); if (!e.broken) col(W, -N, -H); }
    if (W > H) { row(-H, -W, -H); row(-H, H, W); }
  }
  private circle(p: Vec, x: number, z: number, r: number) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
    if (d < r) { const k = d < 1e-3 ? 1 : r / d; p.x = x + (d < 1e-3 ? 0 : dx) * k; p.z = z + (d < 1e-3 ? r : dz * k); }
  }
  inside = (p: Vec) => p.z < -H ? p.z > -this.N && Math.abs(p.x) < this.W : p.z < H && Math.abs(p.x) < H;

  private stepPlayer(dt: number) {
    const p = this.player;
    if (p.dead > 0) {
      p.dead -= dt;
      if (p.dead <= 0 && this.lives <= 0) { p.dead = 1e9; this.onLose(); return; }
      if (p.dead <= 0) { p.dead = 0; p.hp = this.hpMax; p.x = this.has('base') ? FIRE[0] + 1.8 : 0; p.z = 1.8; this.burst(p.x, 1, p.z, 16, ['#fff', '#ffd23e'], 5);
        p.safe = 4; // proteção ao renascer, com os ursos próximos empurrados
        for (const b of this.bears) { const d = dist(b, p); if (d < 5 && !b.dead) { b.x += ((b.x - p.x) / (d || 1)) * (5 - d); b.z += ((b.z - p.z) / (d || 1)) * (5 - d); } }
      }
      return;
    }
    p.safe = Math.max(0, p.safe - dt);
    const sp = (this.has('boots') ? 8.6 : 6.7) * (1 + 0.03 * this.sk('pace'));
    // a tela é girada 45° em relação ao mundo
    const mx = (this.move.x + this.move.y) * R2, mz = (this.move.y - this.move.x) * R2;
    p.vx += (mx * sp - p.vx) * Math.min(1, dt * 14); p.vz += (mz * sp - p.vz) * Math.min(1, dt * 14);
    const far = Math.max(WORLD, this.W + 14); p.x = clamp(p.x + p.vx * dt, -far, far); p.z = clamp(p.z + p.vz * dt, -this.N - 14, WORLD);
    const v = Math.hypot(p.vx, p.vz);
    if (v > 0.6) p.ry = turn(p.ry, Math.atan2(p.vx, p.vz), dt * 13);
    p.walk += v * dt * 1.9;
    this.lean.x += (-p.vx * 0.2 - this.lean.x) * Math.min(1, dt * 7); this.lean.z += (-p.vz * 0.2 - this.lean.z) * Math.min(1, dt * 7);
    for (const t of this.trees) if (t.grow > 0.2 && Math.abs(t.x - p.x) < 1 && Math.abs(t.z - p.z) < 1) this.circle(p, t.x, t.z, 0.78);
    if (this.has('mine')) for (const c of this.crystals) if (c.grow > 0.2) this.circle(p, c.x, c.z, 1.15);
    for (const t of this.towers) this.circle(p, t.x, t.z, 1.55);
    if (this.has('base')) for (const h of this.houses) this.circle(p, h.x, h.z, h.r + 0.3);
    if (this.has('base')) this.circle(p, FIRE[0], FIRE[1], 1.35);
    this.walls(p, 0.4, true);
    p.hurt += dt; p.flash = Math.max(0, p.flash - dt * 5);
    if (p.hurt > 2.5 && (!this.biome.cold || !this.has('base') || this.inside(p))) p.hp = Math.min(this.hpMax, p.hp + dt * 14);
  }
  private stepAxes(dt: number) {
    const p = this.player, n = this.axes, R = this.reach;
    if (p.dead) return;
    const fast = 1 + 0.2 * this.pw('spin'), prev = p.spin; p.spin += dt * 6.4 * fast;
    const dmg = (1 + 0.35 * (n - 1)) * (1 + 0.08 * this.sk('might')) * (1 + 0.25 * this.pw('sharp'));
    const swept = (t: Vec, tr: number) => { // algum machado varreu este ângulo neste quadro?
      const d = dist(t, p); if (d > R + tr || d < 0.2) return false;
      const w = Math.asin(Math.min(1, tr / d)), a = Math.atan2(t.x - p.x, t.z - p.z);
      for (let i = 0; i < n; i++) { const c = (((a + w - prev - (i / n) * 6.2832) % 6.2832) + 6.2832) % 6.2832; if (c < p.spin - prev + 2 * w) return true; }
      return false;
    };
    for (const t of this.trees) if (t.grow >= 1 && t.cd <= 0 && Math.abs(t.x - p.x) < 5 && Math.abs(t.z - p.z) < 5 && swept(t, 0.6)) {
      this.chop(t, 1 + (n - 1) * 0.5);
      if (t.grow < 0) this.drops('wood', t.x, t.z, 3 + this.pw('lumber'));
      t.cd /= fast;
    }
    if (this.has('mine')) for (const c of this.crystals) if (c.grow >= 1 && c.cd <= 0 && swept(c, 0.8)) {
      this.chop(c, 1 + (n - 1) * 0.5, true);
      if (c.grow < 0) this.drops('gem', c.x, c.z, 3);
    }
    for (const b of this.bears) if (!b.dead && b.cd <= 0 && swept(b, 0.85 * b.s)) {
      b.cd = 0.24 / fast;
      if (this.pw('ice')) { if (b.slow <= 0) this.burst(b.x, 1, b.z, 5, ['#6cd0ff', '#fff'], 3, 0.26); b.slow = 2; }
      if (!b.boss) { const d = dist(b, p) || 1; b.kx = ((b.x - p.x) / d) * 6; b.kz = ((b.z - p.z) / d) * 6; }
      this.hitBear(b, dmg, true);
      if (this.pw('spark') && ++this.hits % 5 === 0) this.zap(b, dmg * 1.3, this.pw('spark') + 1);
    }
  }
  get reach() { return (2 + 0.16 * (this.axes - 1)) * (1 + 0.15 * this.pw('long')); }
  private chop(t: Target, dmg: number, gem = false) {
    t.hp -= dmg; t.shake = 1; t.cd = 0.2; sfx('chop');
    this.burst(t.x, gem ? 0.9 : 1.1, t.z, 5, gem ? ['#a98aff', '#d9caff'] : [...this.biome.leaf, '#c98450'], 4, 0.2);
    if (t.hp <= 0) { t.grow = -1; t.hp = gem ? 4 : 2; this.burst(t.x, 1.4, t.z, 9, gem ? ['#a98aff', '#fff', '#6b43e6'] : this.biome.leaf, 5, 0.34); buzz(8); }
  }
  private hitBear(b: Bear, dmg: number, mine: boolean) {
    if (b.dead) return;
    b.hp -= dmg; b.flash = 1; b.seen = 1.4; sfx('hit');
    this.burst(b.x, 1.2 * b.s, b.z, 4, ['#fff', '#ffe05c'], 4, 0.22);
    if (b.hp > 0) return;
    b.dead = 0.001;
    this.burst(b.x, 0.8, b.z, 12, ['#fff', '#e8ddd0'], 4, 0.5);
    const n = FOES[b.foe].meat, p = this.player;
    if (mine && this.pw('vamp') && !p.dead && p.hp < this.hpMax) { p.hp = Math.min(this.hpMax, p.hp + 3 * this.pw('vamp')); this.burst(p.x, 1.6, p.z, 4, ['#ff6b7a', '#fff'], 2, 0.24); }
    if (b.horde && this.pw('loot') && !p.dead) { const v = Math.round((1 + this.wave * 0.2) * this.pw('loot') * this.mult); this.fly('cash', [b.x, 1, b.z], () => [p.x, 1.3, p.z], () => { if (!p.dead) this.cash += v; }, 0.5); }
    if (mine || !this.has('tower1')) this.drops('meat', b.x, b.z, n); else this.toPile('meat', b.x, b.z, n);
    if (b.boss && this.lives > 0) { this.shake = 1.5; sfx('win'); buzz(200); this.burst(b.x, 2, b.z, 60, ['#ffd23e', '#fff', '#ff8a1f', '#48bb4c'], 11, 0.4); }
  }
  private stepBears(dt: number) {
    const p = this.player, base = this.has('base');
    // na calmaria aparecem alguns ursos soltos, que rendem carne
    if (!this.fight && (this.spawnCd -= dt) <= 0) { this.spawnCd = base ? 1.3 : 4; if (this.bears.length < (base ? 5 + Math.min(6, this.towers.length) : 2)) this.spawnBear(undefined, undefined, 'bear', false, this.pickSide()); }
    const free = !p.dead && !(base && this.inside(p));
    for (const s of this.sides) s.pressed = false;
    for (let i = this.bears.length - 1; i >= 0; i--) {
      const b = this.bears[i];
      b.flash = Math.max(0, b.flash - dt * 6); b.seen -= dt; b.cd -= dt; b.slow -= dt; b.lunge = Math.max(0, b.lunge - dt);
      if (b.dead) { b.dead += dt * 2.2; if (b.dead > 1) this.bears.splice(i, 1); continue; }
      const f = FOES[b.foe], d = dist(b, p);
      if (b.in && !this.inside(b)) b.in = false;
      const hunt = !p.dead && (b.in ? this.inside(p) && d < 6 : free && d < 7.5 + 1.5 * Math.min(4, this.level - 1));
      const wall = this.sides.find(s => s.k === b.side)!, off = this.out(b, b.side);
      let [tx, tz] = this.spot(b.side, b.slot, -0.35 - b.s), prey: Hunter | null = null;
      const line = base && !b.in && off > 0;
      if (hunt) { tx = p.x; tz = p.z; }
      else if (!base) { tx = b.slot * 0.6; tz = -5 + Math.sin(this.time * 0.4 + b.slot) * 3; }
      else if (b.in) { // invadiu: ataca caçadores próximos ou saqueia a caixa
        { let bd = 9; for (const h of this.hunters) { const hd = dist(b, h); if (hd < bd) { bd = hd; prey = h; tx = h.x; tz = h.z; } } } // caçadores são o primeiro alvo
        if (!prey) {
          const k = Math.floor(Math.abs(b.slot) * 7) % 3, r: Res | null = k === 0 ? null : k === 1 ? 'meat' : 'wood', at = r ? PILE[r] : CASH;
          tx = at[0] - Math.sign(at[0]) * 1.2; tz = at[1] - Math.sign(at[1]) * 1.2;
          if (dist(b, { x: tx, z: tz }) < 2.6 && Math.random() < dt * 2 && (r ? this.pile[r] : this.bank) > 0) {
            if (r) this.pile[r]--; else this.bank = Math.max(0, this.bank - 1 - this.wave);
            this.fly(r ?? 'cash', [at[0], 0.6, at[1]], () => [b.x, 1, b.z], undefined, 0.3);
          }
        }
      } else if (wall.broken && line) { [tx, tz] = this.spot(b.side, b.slot, 3); if (off < 0.6) b.in = true; }
      else if (!line && b.side !== 'n') { tx = (b.side === 'w' ? -1 : 1) * (this.W + 3); tz = b.z; } // contorna a vila
      else if (!line && Math.abs(b.x) < this.W + 2.4) { tx = Math.sign(b.x || 1) * (this.W + 2.8); tz = b.z - 3; }
      if (b.in) [tx, tz] = this.via(b, tx, tz);
      const dx = tx - b.x, dz = tz - b.z, dd = Math.hypot(dx, dz), stop = hunt || prey ? 1.05 * b.s + 0.35 : 0.35;
      const sp = (hunt ? 3.7 : b.horde ? 3.2 : 2.6) * f.sp * this.biome.haste * (b.slow > 0 ? 1 - [0, 0.35, 0.5, 0.65][this.pw('ice')] * (b.s > 1.5 ? 0.5 : 1) : 1);
      if (dd > stop) { b.x += (dx / dd) * sp * dt; b.z += (dz / dd) * sp * dt; b.walk += sp * dt * 2.4; b.ry = turn(b.ry, Math.atan2(dx, dz), dt * 7); }
      else if (hunt || prey) b.ry = turn(b.ry, Math.atan2(dx, dz), dt * 9);
      if (line && !hunt && !wall.broken && off < 1.6 + b.s) {
        wall.pressed = true; b.ry = turn(b.ry, b.side === 'n' ? 0 : b.side === 'w' ? Math.PI / 2 : -Math.PI / 2, dt * 6);
        if (b.lunge <= 0 && Math.random() < dt * 1.6) {
          b.lunge = 0.4;
          if (this.pw('thorns')) { this.hitBear(b, this.unit * 0.07 * this.pw('thorns'), false); if (b.dead) continue; }
        }
        // sem torre a cerca cai no dobro da velocidade: quem não compra nada sente a pressão
        this.hitWall(b.horde ? f.wall * (1 + this.wave * 0.07) * (this.has('tower1') ? 1 : 2) * dt : this.wave ? f.wall * 0.07 * dt : 0, wall); // ursos soltos só arranham
      }
      if (prey && dd <= stop + 0.35 && b.lunge <= 0) { b.lunge = 0.95; prey.hp -= f.dmg; this.burst(prey.x, 1, prey.z, 4, ['#fff'], 3); if (prey.hp <= 0) this.killHunter(prey); }
      if (hunt && !p.safe && dd <= stop + 0.35 && b.lunge <= -0 && b.cd < 0.1) {
        b.lunge = 0.95;
        if (this.pw('shield') && !this.guard) { this.guard = [10, 7, 5][this.pw('shield') - 1]; this.say('Bloqueio!', p.x, 3, p.z); this.burst(p.x, 1.2, p.z, 14, ['#4aa8e8', '#fff'], 5); sfx('drop'); continue; }
        p.hp -= f.dmg * 0.75; p.hurt = 0; p.flash = 1; this.shake = Math.max(this.shake, 0.3); sfx('hurt', 120); buzz(25);
        if (p.hp <= 0) this.die();
      }
      b.x += b.kx * dt; b.z += b.kz * dt; b.kx *= Math.exp(-8 * dt); b.kz *= Math.exp(-8 * dt);
      for (const o of this.bears) if (o !== b && !o.dead) {
        const ox = b.x - o.x, oz = b.z - o.z, od = Math.hypot(ox, oz), m = 0.8 * (b.s + o.s);
        if (od < m && od > 1e-3) { const k = ((m - od) / od) * 0.5 * Math.min(1, dt * 12); b.x += ox * k; b.z += oz * k; }
      }
      if (base && this.inside(b) && !b.in && !this.broken) [b.x, b.z] = this.spot(b.side, b.slot, -1.5); // ninguém fica preso dentro da vila
      if (b.in) for (const h of this.houses) this.circle(b, h.x, h.z, h.r + 0.5);
      this.walls(b, b.s, false);
    }
    for (const s of this.sides) if (s.mesh) { const k = s.pressed ? 0.35 + 0.25 * Math.sin(this.time * 9) : 0; (s.mesh.material as THREE.MeshToonMaterial).emissive.setRGB(k, 0, 0.02 * k); }
  }
  /** Morte definitiva: a vaga só volta contratando outra pessoa. */
  private killHunter(h: Hunter) {
    const i = this.hunters.indexOf(h); if (i < 0) return;
    this.hunters.splice(i, 1);
    this.burst(h.x, 1, h.z, 18, ['#fff', '#3f8a43', '#e8474a'], 5); sfx('hurt'); buzz(80);
    this.say('Caçador morto!', h.x, 2.8, h.z);
    this.refreshPads();
  }
  private die() {
    if (this.over) { this.player.hp = 1; return; }
    const p = this.player; p.dead = 1.6; p.hp = 0; p.vx = p.vz = 0;
    this.burst(p.x, 1, p.z, 24, ['#fff', '#ff8a1f', '#c92f36'], 6);
    const lost = this.held, money = Math.floor(this.cash);
    for (const k of ['wood', 'meat', 'gem', 'cash'] as Kind[]) for (let i = 0; i < Math.min(12, k === 'cash' ? money / 5 : this.carry[k]); i++) {
      const a = rnd(0, 6.3), d = rnd(1.5, 4); this.fly(k, [p.x, 1, p.z], () => [p.x + Math.sin(a) * d, -0.6, p.z + Math.cos(a) * d], undefined, rnd(0.5, 0.9));
    }
    this.carry = zero(); this.stackShown = zero(); this.cash = 0;
    // a mesma invasão não cobra duas vidas
    const spared = this.broken && this.breached;
    if (!spared) this.lives--;
    if (spared) banner('Você caiu!', 'Perdeu a carga e o dinheiro que levava');
    else if (this.lives > 0) banner(this.lives === 1 ? 'Última vida!' : `Restam ${this.lives} vidas`, lost || money ? 'Perdeu a carga e o dinheiro que levava' : 'Cuidado com os ursos');
    else this.over = true;
    this.onDeath();
  }
  private aim(from: Vec, range: number): Bear | null {
    let best: Bear | null = null, bd = range;
    for (const b of this.bears) { if (b.dead) continue; const d = dist(from, b) - (b.in ? 4 : 0); if (d < bd) { bd = d; best = b; } } // invasores primeiro
    return best;
  }
  private stepHunters(dt: number) {
    const lvl = this.has('hgun') ? 2 : this.has('hbow') ? 1 : 0, N = this.N, W = this.W;
    const hot = this.sides.filter(s => (s.k === 'n' || this.flanks) && this.bears.some(b => b.horde && !b.dead && b.side === s.k && this.out(b, s.k) < 9));
    for (const [i, h] of this.hunters.entries()) {
      h.kick = Math.max(0, h.kick - dt * 5); h.cd -= dt;
      h.hp = Math.min(55, h.hp + dt * 1.5);
      // cada um corre para uma das muralhas sob ataque
      const foe = this.aim(h, 9), k = hot.length ? hot[i % hot.length].k : 'n', near = foe && !foe.in && foe.side === k;
      const along = k === 'n' ? (near ? clamp(foe.x * 0.35 + h.post * 0.65, -W + 1.2, W - 1.2) : h.post) : clamp((near ? foe.z * 0.5 : -7) - 7 - (i >> 1), -N + 2, -H - 1.6);
      const [tx, tz] = this.spot(k, along, 3.4);
      const dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz);
      if (d > 0.5) { const v = d > 5 ? 5.6 : 3.6; h.x += (dx / d) * v * dt; h.z += (dz / d) * v * dt; h.walk += dt * 10; }
      for (const o of this.hunters) if (o !== h) this.circle(h, o.x, o.z, 0.8);
      for (const o of this.houses) this.circle(h, o.x, o.z, o.r + 0.2);
      if (!hot.length) for (const o of this.pads) this.circle(h, this.at(o.u)[0], this.at(o.u)[1], 2); // não tapa a placa
      if (foe) h.ry = turn(h.ry, Math.atan2(foe.x - h.x, foe.z - h.z), dt * 12); else if (d > 0.5) h.ry = turn(h.ry, Math.atan2(dx, dz), dt * 8);
      if (foe && h.cd <= 0) {
        h.cd = [1.15, 1, 1.1][lvl]; h.kick = 1; sfx('shoot', 90);
        this.bolts.push({ x: h.x + Math.sin(h.ry) * 0.6, y: 1.2, z: h.z + Math.cos(h.ry) * 0.6, b: foe, dmg: [1.6, 4, 7][lvl] * this.army, kind: lvl === 2 ? 'ball' : 'bolt', splash: lvl === 2 ? 1.3 : 0 });
        if (lvl === 2) this.burst(h.x + Math.sin(h.ry) * 1.2, 1.2, h.z + Math.cos(h.ry) * 1.2, 4, ['#fff', '#ffd23e'], 2, 0.3);
      }
    }
  }
  private stepTowers(dt: number) {
    for (const t of this.towers) {
      const [x, z] = this.spot(...t.at, 1.6), k = Math.min(1, dt * 4); t.x += (x - t.x) * k; t.z += (z - t.z) * k; // a torre avança junto com a muralha
      t.root.position.set(t.x, Math.min(1.5, Math.hypot(x - t.x, z - t.z) * 0.4), t.z);
      t.cd -= dt; t.kick = Math.max(0, t.kick - dt * 5);
      const foe = this.aim(t, 11.5);
      if (!foe) continue;
      t.head.rotation.y = turn(t.head.rotation.y, Math.atan2(foe.x - t.x, foe.z - t.z), dt * 12);
      if (t.cd > 0) continue;
      const g = t.gun as Bolt['kind']; t.cd = g === 'ball' ? 1 : g === 'fire' ? 0.6 : 0.95; t.kick = 1; sfx('shoot', 90);
      this.bolts.push({ x: t.x, y: 2.7, z: t.z, b: foe, dmg: (g === 'ball' ? 10 : g === 'fire' ? 4.5 : 2) * this.army, kind: g, splash: g === 'ball' ? 2.4 : 0 });
      if (g === 'ball') this.burst(t.x + Math.sin(t.head.rotation.y) * 1.3, 2.7, t.z + Math.cos(t.head.rotation.y) * 1.3, 5, ['#fff', '#ffd23e'], 2, 0.4);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const o = this.bolts[i], dx = o.b.x - o.x, dy = 1 - o.y, dz = o.b.z - o.z, d = Math.hypot(dx, dy, dz), s = (o.kind === 'ball' ? 19 : 24) * dt;
      if (o.kind === 'fire') this.chips.push({ x: o.x, y: o.y, z: o.z, vx: 0, vy: 0.5, vz: 0, t: 0, life: 0.25, s: 0.32, c: '#ff8a1f', g: 0 });
      if (d < s + 0.4) {
        this.bolts.splice(i, 1);
        if (o.splash) for (const b of this.bears) if (b !== o.b && !b.dead && dist(b, o.b) < o.splash) this.hitBear(b, o.dmg * 0.6, false);
        this.hitBear(o.b, o.dmg, false);
        if (o.kind !== 'bolt') this.burst(o.b.x, 0.9, o.b.z, o.splash > 2 ? 9 : 5, ['#ff8a1f', '#ffd23e', '#fff'], o.splash > 2 ? 7 : 5, o.splash > 2 ? 0.45 : 0.3);
      } else { o.x += (dx / d) * s; o.y += (dy / d) * s; o.z += (dz / d) * s; }
    }
  }
  private stepWorkers(dt: number) {
    for (const w of this.workers) {
      const pool = w.kind === 'wood' ? this.trees : this.crystals;
      if (!w.target || w.target.grow < 1) {
        w.target = null; let bd = 99;
        for (const t of pool) {
          if (t.grow < 1 || t.z > 13 || t.z < (this.W > H ? -H + 1 : -13) || (w.kind === 'wood' && (t.x > -H || t.x < -H - 9))) continue;
          const d = dist(w, t) + dist(t, { x: w.kind === 'wood' ? -H : H, z: -5 }) * 0.5;
          if (d < bd && !this.workers.some(o => o !== w && o.target === t)) { bd = d; w.target = t; }
        }
        if (!w.target) continue;
      }
      const t = w.target, dx = t.x - w.x, dz = t.z - w.z, d = Math.hypot(dx, dz), stop = w.kind === 'wood' ? 1.05 : 1.4;
      w.ry = turn(w.ry, Math.atan2(dx, dz), dt * 9);
      if (d > stop) { w.x += (dx / d) * 3.4 * dt; w.z += (dz / d) * 3.4 * dt; w.walk += dt * 9; w.t = 0; continue; }
      if (this.pile[w.kind] >= 60) continue;
      w.t += dt * 1.7;
      if (w.t >= 1) { w.t = 0; this.chop(t, 1, w.kind === 'gem'); if (t.grow < 0) this.toPile(w.kind, t.x, t.z, 3); }
    }
  }
  private lanes(): Res[] { return this.has('mine') ? RES : ['wood', 'meat']; }
  private stepEconomy(dt: number) {
    const p = this.player;
    for (const q of this.pads) {
      const ready = q.pop >= 1; q.pop = Math.min(1, q.pop + dt * 3);
      const [qx, qz] = this.at(q.u), on = !p.dead && Math.abs(p.x - qx) < 1.35 && Math.abs(p.z - qz) < 1.35;
      q.group.scale.setScalar(Math.max(0.01, q.pop) * (on ? 1.06 : q.u.pay || this.cash >= q.cost - q.paid ? 1.06 + 0.09 * Math.sin(this.time * 7) : 1));
      q.dwell = on ? q.dwell + dt : 0;
      if (!ready || !on || (q.dwell < 0.6 && !q.u.pay)) continue; // um instante para ler o cartão e desistir
      const have = q.u.pay ? this.carry[q.u.pay] : this.cash;
      const n = Math.min(have, q.cost - q.paid, Math.max(1, Math.ceil((q.cost * dt) / 1.1)));
      if (n <= 0) continue;
      p.drop -= dt;
      if (q.u.pay && p.drop > 0) continue; // tora por tora
      const unit = q.u.pay ? 1 : n;
      if (q.u.pay) { p.drop = 0.07; this.carry[q.u.pay]--; this.stackShown[q.u.pay] = Math.min(this.stackShown[q.u.pay], this.carry[q.u.pay]); } else this.cash -= unit;
      q.paid += unit; this.paid[q.u.id] = q.paid;
      if (q.u.pay || Math.random() < 0.6) this.fly(q.u.pay ?? 'cash', [p.x, 1.4, p.z], () => [qx, 0.2, qz], undefined, 0.25);
      sfx('drop', 60);
      if (q.paid >= q.cost) { this.buy(q); return; }
    }
    if (!this.has('base')) return;

    // entregar no balcão
    if (!p.dead && p.z > H - 3 && p.z < H && p.x > -4.8 && p.x < 5.8) {
      p.drop -= dt;
      if (p.drop <= 0) for (const r of this.lanes()) if (this.carry[r] > 0) {
        p.drop = 0.035; const from = this.back(r, Math.min(this.carry[r], 34));
        this.carry[r]--; this.stackShown[r] = Math.min(this.stackShown[r], this.carry[r]);
        this.fly(r, from, () => [LANE[r], 1.1 + Math.min(this.table[r], 24) * this.step(r), H - 0.35], () => { this.table[r]++; }, 0.3);
        sfx('drop');
      }
    }
    // pegar das pilhas
    for (const r of RES) if (this.pile[r] > 0 && this.held < this.bag && !p.dead && Math.abs(p.x - PILE[r][0]) < 1.9 && Math.abs(p.z - PILE[r][1]) < 2.1) {
      const n = Math.min(this.pile[r], Math.random() < dt * 28 ? 1 : 0);
      if (n) { this.pile[r]--; this.take(r, this.pilePos(r, this.pile[r])); }
    }
    // dinheiro
    const near = !p.dead && Math.abs(p.x - CASH[0]) < 1.7 && Math.abs(p.z - CASH[1]) < 1.7;
    if (this.bank > 0 && (near || this.has('cashier'))) {
      const n = near ? Math.min(this.bank, Math.max(1, Math.ceil(this.bank * dt * 5))) : Math.min(this.bank, Math.ceil(dt * 30));
      this.bank -= n;
      if (near) { this.fly('cash', [CASH[0], 0.5, CASH[1]], () => [p.x, 1.3, p.z], () => { this.cash += n; sfx('cash', 60); }, 0.25); } else this.cash += n;
    }
    // esteiras
    for (const [r, b] of this.belts) {
      b.cd -= dt;
      if (b.cd <= 0 && this.pile[r] > 0 && this.table[r] + b.d.length < 45) { b.cd = 0.3; this.pile[r]--; b.d.push(0); }
      for (let i = 0; i < b.d.length; i++) b.d[i] += dt * 3.4;
      while (b.d.length && b.d[0] >= b.len) {
        b.d.shift(); const e = BELTS[r][BELTS[r].length - 1];
        this.fly(r, [e[0], 0.4, e[1]], () => [LANE[r], 1.1 + Math.min(this.table[r], 24) * this.step(r), H - 0.35], () => { this.table[r]++; }, 0.3);
      }
    }
    // clientes
    if ((this.clientCd -= dt) <= 0) {
      this.clientCd = 0.4;
      for (const r of this.lanes()) if (this.clients.filter(c => c.res === r && !c.leaving).length < (this.demand[r] < 0.6 || this.mood < 0.6 ? 2 : this.demand[r] < 0.85 ? 4 : 5)) this.clients.push({ res: r, x: LANE[r], z: H + 13, need: 2 + ((Math.random() * 3) | 0) + this.size, got: 0, cd: 0, leaving: false, look: (Math.random() * 4) | 0, walk: 0, ry: Math.PI, show: 0 });
    }
    const idx = zero();
    for (let i = this.clients.length - 1; i >= 0; i--) if (this.clients[i].leaving && this.clients[i].z > H + 13) this.clients.splice(i, 1);
    for (const c of this.clients) {
      const q = c.leaving ? -1 : idx[c.res]++;
      const tx = LANE[c.res] + (c.leaving ? 1.15 : 0), tz = c.leaving ? H + 14 : H + 1.35 + q * 1.35;
      const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
      if (d > 0.06) { const s = Math.min(d, 4.6 * dt); c.x += (dx / d) * s; c.z += (c.leaving && Math.abs(dx) > 0.3 ? 0.25 : 1) * (dz / d) * s; c.walk += dt * 11; c.ry = turn(c.ry, Math.atan2(dx, dz), dt * 10); }
      else c.ry = turn(c.ry, Math.PI, dt * 10);
      if (q !== 0 || d > 0.3) continue;
      c.cd -= dt;
      if (c.got < c.need && c.cd <= 0 && this.table[c.res] > 0) {
        this.table[c.res]--; c.got++; c.cd = 0.12;
        this.fly(c.res, [LANE[c.res], 1.2, H - 0.35], () => [c.x, 1.1, c.z], () => { c.show++; }, 0.22);
        if (c.got === c.need) c.cd = 0.3;
      } else if (c.got >= c.need && c.cd <= 0) {
        c.leaving = true; this.sold[c.res] += c.need;
        const v = Math.max(1, Math.round(c.need * this.price(c.res))), bills = Math.min(v, 6);
        for (let i = 0; i < bills; i++) { const part = Math.floor((v * (i + 1)) / bills) - Math.floor((v * i) / bills); this.fly('cash', [c.x, 1.2, c.z], () => [CASH[0], 0.4, CASH[1]], () => { this.bank += part; }, 0.4 + i * 0.05); }
      }
    }
  }
  private pilePos(r: Res, i: number): [number, number, number] {
    const n = i % 6; return [PILE[r][0] + ((n % 2) - 0.5) * (r === 'wood' ? 0.98 : 0.8), 0.24 + Math.floor(i / 6) * this.step(r), PILE[r][1] + (Math.floor(n / 2) - 1) * (r === 'wood' ? 0.34 : 0.62)];
  }

  // ---------- objetivo (seta e robô de teste) ----------
  goal(): { x: number; z: number; text: string } {
    const p = this.player, load = this.held, full = load >= this.bag;
    const to = (a: [number, number], text: string) => ({ x: a[0], z: a[1], text });
    const first = [...this.pads].sort((a, b) => a.cost - a.paid - b.cost + b.paid)[0], N = this.N;
    const nearest = (l: Target[]) => { let b: Target | null = null, bd = 1e9; for (const t of l) if (t.grow >= 1 && Math.abs(t.x) < WORLD - 1 && t.z < WORLD - 1 && t.z > -N - 13) { const d = this.has('base') && this.inside(p) ? Math.min(...this.exits.map(e => dist(t, e) + dist(e, p) * 0.5)) : dist(t, p); if (d < bd) { bd = d; b = t; } } return b; };
    const intruder = this.bears.find(b => b.in && !b.dead);
    if (intruder) return { x: intruder.x, z: intruder.z, text: 'Expulse os invasores!' };
    const near = <T extends Vec>(l: T[]) => l.reduce<T | null>((a, b) => (!a || dist(p, b) < dist(p, a) ? b : a), null);
    const burning = near(this.houses.filter(h => h.burn > 0));
    if (burning && !this.has('fire1')) return { x: burning.x, z: burning.z + 2.9, text: 'Apague o incêndio!' };
    const weak = this.weakest;
    if (this.broken) { if (this.carry.wood > 5) return to(this.mendSpot(weak), 'Conserte a muralha com lenha'); if (this.pile.wood > 5) return to(PILE.wood, 'Pegue lenha para a muralha'); }
    else if (this.fight && weak.hp < 0.5 && this.carry.wood > 5) return to(this.mendSpot(weak), 'A muralha precisa de lenha');
    const boss = this.bears.find(b => b.boss && !b.dead && !b.in && this.out(b, b.side) < 4);
    if (boss) return { x: clamp(boss.x, -H + 2, H - 2), z: -N + 0.7, text: '' };
    if (first?.u.id === 'base') {
      if (this.carry.wood + first.paid >= first.cost) return to(this.at(first.u), 'Leve a lenha até a placa');
      const t = nearest(this.trees)!; return { x: t.x, z: t.z, text: 'Arraste para andar e corte árvores' };
    }
    for (const q of this.pads) if (this.cash >= q.cost - q.paid) return to(this.at(q.u), !this.has('axe2') || this.idle > 8 ? 'Você já pode comprar uma melhoria!' : '');
    const ruined = near(this.houses.filter(h => h.ruin));
    if (ruined && !this.has('mason1') && this.carry.wood >= 12) return { x: ruined.x, z: ruined.z + 2.9, text: 'Reconstrua a casa com lenha' };
    if (this.mood < 0.72 && this.trash.length) { const q = near(this.trash)!; return { x: q.x, z: q.z, text: 'Limpe o lixo: sujeira derruba os preços' }; }
    const need = first ? first.cost - first.paid - this.cash : 1e9;
    if (this.bank > 0 && (this.bank >= need || this.bank > 50)) return to(CASH, this.has('axe2') ? '' : 'Pegue o dinheiro');
    if (load >= Math.min(45, this.bag) || (load >= 12 && this.inside(p) && p.z > 4)) return to([this.carry.meat ? 0.5 : -1.5, H - 2.2], full ? 'Mochila cheia: venda no balcão' : this.has('axe2') ? '' : 'Venda no balcão');
    let best: Res | null = null;
    for (const r of RES) if (!this.belts.has(r) && this.pile[r] >= 12 && (!best || this.pile[r] * this.price(r) > this.pile[best] * this.price(best))) best = r;
    if (best) return to([PILE[best][0], PILE[best][1] + 1.3], '');
    if (this.has('mine') && !this.has('miners')) { const c = nearest(this.crystals); if (c) return { x: c.x, z: c.z, text: '' }; }
    const glut = this.demand.wood < 0.7 && this.demand.meat > 1 && !this.belts.has('meat');
    if (glut || (!this.has('tower1') && this.carry.meat < 9 && this.carry.wood >= 12)) {
      let bx = 0, bd = 1e9;
      for (const b of this.bears) if (!b.dead && b.z < -N && b.z > -N - 2.5 && Math.abs(b.x - p.x) < bd) { bd = Math.abs(b.x - p.x); bx = b.x; }
      return to([clamp(bx, -H + 1, H - 1), -N + 0.7], glut ? 'Lenha sobrando, preço baixo: traga carne' : 'Acerte os ursos por cima da cerca');
    }
    const t = nearest(this.trees); return t ? { x: t.x, z: t.z, text: this.has('axe2') ? '' : 'Corte mais lenha' } : to([0, 0], '');
  }
  /** Ponto de um portão, do lado de fora (1) ou de dentro (-1). */
  private door = (e: Gate, side: number): Vec => e.along === 'x' ? { x: e.x, z: e.z + e.out * side * 1.4 } : { x: e.x + e.out * side * 1.4, z: e.z };
  /** Caminho por fora, contornando a vila. */
  private around(p: Vec, t: Vec): Vec {
    const N = this.N, W = this.W, zone = (q: Vec) => q.z < -N ? 'n' : q.x < 0 ? 'l' : 'r', a = zone(p), b = zone(t), s = p.x < 0 ? -1 : 1, x = s * (W + 1.4);
    if (a !== b) {
      if (a === 'n') { const k = b === 'l' ? -1 : 1; return Math.abs(p.x) < W + 1 || Math.sign(p.x) !== k ? { x: k * (W + 1.4), z: -N - 1.4 } : { x: k * (W + 1.4), z: -N + 1 }; }
      if (b === 'n') return p.z > -H && Math.abs(p.x) < W + 1 && W > H ? { x, z: Math.max(p.z, -H + 1.4) } : { x: Math.max(Math.abs(p.x), W + 1.4) * s, z: -N - 1.4 };
      return p.z < H + 0.9 ? { x: s * (H + 1.4), z: p.z < -H ? -H + 1.4 : H + 1.3 } : { x: -s * (H + 1.4), z: H + 1.3 };
    }
    if (a !== 'n' && W > H) {
      if (p.z < -H - 0.5 && t.z > -H && Math.abs(t.x) < W + 1) return { x, z: -H + 1.4 };
      if (p.z > -H && t.z < -H && Math.abs(p.x) < W + 1) return { x, z: Math.max(p.z, -H + 1.4) };
    }
    return t;
  }
  /** Próximo ponto do caminho, pelo portão que encurta mais a viagem. */
  route(g: Vec): Vec {
    const p = this.player;
    if (!this.has('base')) return g;
    const a = this.inside(p), b = this.inside(g);
    if (a && b) { const [x, z] = this.via(p, g.x, g.z); return x === g.x && z === g.z ? g : { x, z }; }
    if (!a && !b) return this.around(p, g);
    const zone = (q: Vec) => q.z < -this.N ? 0 : (q.x < 0 ? 1 : 2) + (q.z < -H ? 0.5 : 0), far = a ? g : p;
    let e = this.exits[0], best = 1e9;
    for (const o of this.exits) { const u = this.door(o, 1), d = dist(p, o) + dist(o, g) + (zone(u) === zone(far) ? 0 : Math.floor(zone(u)) === Math.floor(zone(far)) ? 12 : 30); if (d < best) { best = d; e = o; } }
    const near = this.door(e, a ? -1 : 1), beyond = this.door(e, a ? 1 : -1);
    const off = e.along === 'x' ? Math.abs(p.x - e.x) : Math.abs(p.z - e.z), deep = e.along === 'x' ? Math.abs(p.z - e.z) : Math.abs(p.x - e.x);
    if (off < 0.8 && deep < 2.4) return beyond;
    if (a) { const [x, z] = this.via(p, near.x, near.z); return { x, z }; }
    return this.around(p, near);
  }

  // ---------- desenho ----------
  resize(w: number, h: number) {
    const hw = w < h ? clamp(7.4 * Math.sqrt((w / h) / 0.46), 7.2, 11.5) : (10.4 * w) / h, hh = (hw * h) / w;
    this.view = { w, h, hw, hh };
    Object.assign(this.camera, { left: -hw, right: hw, top: hh, bottom: -hh });
    this.camera.updateProjectionMatrix();
  }
  private v = new THREE.Vector3();
  private toScreen(x: number, y: number, z: number): [number, number] {
    this.v.set(x, y, z).project(this.camera);
    return [((this.v.x + 1) / 2) * this.view.w, ((1 - this.v.y) / 2) * this.view.h];
  }
  private seen(x: number, z: number, m = 3) {
    const dx = x - this.focus.x, dz = z - this.focus.z;
    return Math.abs((dx - dz) * R2) < this.view.hw + m && Math.abs((dx + dz) * R2) * CAM.y < this.view.hh + m + 1.5;
  }
  draw(dt: number) {
    const p = this.player, t = this.time;
    // câmera antecipa um pouco o movimento
    this.focus.x += (p.x + p.vx * 0.16 - this.focus.x) * Math.min(1, dt * 6); this.focus.z += (p.z + p.vz * 0.16 - this.focus.z) * Math.min(1, dt * 6);
    this.shake *= Math.exp(-6 * dt);
    this.camera.position.set(this.focus.x + Math.sin(t * 61) * this.shake * 0.25, 1 + Math.cos(t * 53) * this.shake * 0.25, this.focus.z).addScaledVector(CAM, 60);
    this.camera.lookAt(this.camera.position.clone().sub(CAM));
    this.camera.updateMatrixWorld();
    const sx = Math.round(this.focus.x * 4) / 4, sz = Math.round(this.focus.z * 4) / 4;
    this.sun.position.set(sx - 9, 26, sz + 7); this.sun.target.position.set(sx, 0, sz);

    const all = [this.pTree, this.pStump, this.pCrystal, this.pBear, this.pLeg, this.pAlly, this.pScarf, this.pCrown, this.pWolf, this.pBoar, this.pArmor, this.pHunter, this.pBow, this.pXbow, this.pGun, this.pShot, this.pSweep, this.pMason, this.pFireman, this.pTrash, this.pBroom, ...this.pFolk, this.pJack, this.pMiner, this.pFoot, this.pAxe, this.pBolt, this.pChip, this.pBarBg, this.pBar, ...Object.values(this.pools)];
    for (const q of all) q.begin();

    // herói
    const run = Math.min(1, Math.hypot(p.vx, p.vz) / 5), sw = Math.sin(p.walk * 1.7) * 0.85 * run;
    this.hero.visible = !p.dead && (!p.safe || Math.sin(this.time * 24) > -0.4); // pisca enquanto protegido
    this.hero.position.set(p.x, Math.abs(Math.cos(p.walk * 1.7)) * 0.13 * run, p.z);
    this.hero.rotation.set(0.12 * run, p.ry, 0, 'YXZ');
    this.hero.scale.set(1.12 + p.flash * 0.12, 1.12 - p.flash * 0.12 + Math.sin(t * 3) * 0.012, 1.12 + p.flash * 0.12);
    this.limbs[0].rotation.x = sw; this.limbs[1].rotation.x = -sw; this.limbs[2].rotation.set(-sw, 0, 0.25); this.limbs[3].rotation.set(sw, 0, -0.25);
    this.ring.visible = !p.dead; this.ring.position.set(p.x, 0.07, p.z); this.ring.scale.setScalar(this.reach + 0.35);
    if (!p.dead) {
      for (let i = 0; i < this.axes; i++) {
        const a = p.spin + (i / this.axes) * Math.PI * 2, r = this.reach - 0.2;
        this.pAxe.add(p.x + Math.sin(a) * r, 0.95, p.z + Math.cos(a) * r, a, 1.25);
      }
      for (const r of RES) {
        const n = Math.min(this.stackShown[r] = Math.min(this.carry[r], this.stackShown[r] + (this.stackShown[r] < this.carry[r] - 12 ? 1 : 0)), 34);
        for (let i = 0; i < n; i++) { const [x, y, z] = this.back(r, i); this.pools[r].add(x, y + this.hero.position.y, z, p.ry + (r === 'wood' ? 0 : i * 2.4), 0.82); }
      }
      if (p.hp < this.hpMax - 1) this.bar(p.x, 2.95, p.z, p.hp / this.hpMax, 1.5, '#58d65c');
    }
    // floresta: só o que aparece na tela
    for (const o of this.trees) if (this.seen(o.x, o.z)) {
      if (o.grow <= 0.02) this.pStump.add(o.x, 0, o.z, o.ry, o.s);
      else {
        const g = Math.min(1, o.grow), sq = 1 + Math.sin(o.shake * 9) * o.shake * 0.12;
        this.pTree.add(o.x, 0, o.z, o.ry, o.s * g * sq, 0, Math.sin(t * 38) * o.shake * 0.12 + Math.sin(t * 1.3 + o.x) * 0.014, o.s * g * (2 - sq));
        const v = 0.93 + 0.1 * Math.sin(o.ry * 5); this.pTree.tint(v, v, v);
      }
    }
    if (this.has('mine')) for (const c of this.crystals) if (this.seen(c.x, c.z)) this.pCrystal.add(c.x, 0, c.z, c.ry, c.s * (c.grow <= 0 ? 0.3 : 0.3 + 0.7 * Math.min(1, c.grow)), 0, Math.sin(t * 38) * c.shake * 0.08);
    // inimigos
    for (const b of this.bears) if (this.seen(b.x, b.z, 4)) {
      const s = b.s * 1.12, w = Math.sin(b.walk) * 0.55, L = b.lunge > 0.6 ? (b.lunge - 0.6) / 0.35 : b.lunge > 0 && b.lunge <= 0.4 ? Math.sin((b.lunge / 0.4) * Math.PI) * 0.7 : 0;
      const roll = b.dead ? Math.min(1, b.dead * 1.6) * 1.5 : 0, sc = s * (b.dead > 0.6 ? Math.max(0.01, (1 - b.dead) / 0.4) : 1), y = roll * 0.45 + Math.abs(Math.cos(b.walk)) * 0.06;
      const sn = Math.sin(b.ry), cs = Math.cos(b.ry);
      const pool = b.foe === 'wolf' ? this.pWolf : b.foe === 'boar' ? this.pBoar : this.pBear, thin = b.foe === 'wolf' ? 0.62 : b.foe === 'boar' ? 0.8 : 1;
      pool.add(b.x + sn * L * 0.4, y, b.z + cs * L * 0.4, b.ry, sc, -L * 0.3, roll);
      const f = b.flash, wh = b.foe === 'white', [fr, fg, fb] = wh ? [3, 9.2, 17] : b.slow > 0 ? [0.75, 1.9, 3.6] : this.biome.fur; pool.tint(fr + f * 2.2, fg + f * 1.1, fb + f);
      if (b.foe === 'iron') this.pArmor.add(b.x + sn * L * 0.4, y, b.z + cs * L * 0.4, b.ry, sc, -L * 0.3, roll);
      if (!b.dead) for (const [lx, lz, k] of [[0.36, 0.55, 1], [-0.36, 0.55, -1], [0.36, -0.65, -1], [-0.36, -0.65, 1]]) { this.pLeg.add(b.x + (cs * lx * thin + sn * lz) * s, 0.63 * s * (thin < 0.7 ? 0.95 : 1), b.z + (-sn * lx * thin + cs * lz) * s, b.ry, s * thin, w * k - (lz > 0 ? L : 0)); this.pLeg.tint(fr, fg, fb); }
      if (b.boss && !b.dead) this.pCrown.add(b.x + sn * 0.95 * s, 1.74 * s, b.z + cs * 0.95 * s, b.ry, s * 0.9);
      if (!b.dead && b.hp < b.max && (b.s > 1.5 || b.seen > 0)) this.bar(b.x, 2.25 * s, b.z, b.hp / b.max, b.s > 1.5 ? 3.2 : 1.4, '#ff5247');
    }
    for (const w of this.allies) {
      const m = Math.sin(w.walk) * 0.55, sn = Math.sin(w.ry), cs = Math.cos(w.ry), y = Math.abs(Math.cos(w.walk)) * 0.06, x = w.x + sn * w.bite * 0.35, z = w.z + cs * w.bite * 0.35;
      this.pAlly.add(x, y, z, w.ry, 0.95, -w.bite * 0.3); this.pAlly.tint(2.1, 1.9, 1.7);
      this.pScarf.add(x, y, z, w.ry, 0.95, -w.bite * 0.3);
      for (const [lx, lz, k] of [[0.22, 0.52, 1], [-0.22, 0.52, -1], [0.22, -0.62, -1], [-0.22, -0.62, 1]]) { this.pLeg.add(w.x + (cs * lx + sn * lz) * 0.95, 0.57, w.z + (-sn * lx + cs * lz) * 0.95, w.ry, 0.6, m * k); this.pLeg.tint(2.1, 1.9, 1.7); }
    }
    if (this.pw('shield') && !this.guard && !p.dead) for (let i = 0; i < 3; i++) this.pChip.add(p.x + Math.sin(t * 2 + i * 2.1) * 0.95, 1.2, p.z + Math.cos(t * 2 + i * 2.1) * 0.95, t, 0.3, 0, 0, undefined, '#6cd0ff');
    // gente
    const folk = (pool: Pool, x: number, z: number, ry: number, walk: number, moving = true) => {
      const w = Math.sin(walk) * 0.6 * +moving; pool.add(x, Math.abs(Math.cos(walk)) * 0.08 * +moving, z, ry, 1.05);
      for (const k of [1, -1]) this.pFoot.add(x + Math.cos(ry) * 0.15 * k, 0.48, z - Math.sin(ry) * 0.15 * k, ry, 1.05, w * k);
    };
    for (const c of this.clients) if (this.seen(c.x, c.z, 2)) {
      folk(this.pFolk[c.look], c.x, c.z, c.ry, c.walk);
      for (let i = 0; i < c.show; i++) this.pools[c.res].add(c.x + Math.sin(c.ry) * 0.5, 0.85 + i * this.step(c.res) * 0.85, c.z + Math.cos(c.ry) * 0.5, c.ry, 0.72);
    }
    for (const w of this.workers) {
      folk(w.kind === 'wood' ? this.pJack : this.pMiner, w.x, w.z, w.ry, w.walk);
      const a = w.t > 0 ? -1.5 + w.t * w.t * 2.2 : -0.6;
      this.pAxe.add(w.x + Math.sin(w.ry + 0.7) * 0.55, 1.15, w.z + Math.cos(w.ry + 0.7) * 0.55, w.ry, 0.85, a, 1.57);
    }
    for (const h of this.hunters) {
      folk(this.pHunter, h.x, h.z, h.ry, h.walk);
      const gun = this.has('hgun') ? this.pGun : this.has('hbow') ? this.pXbow : this.pBow, k = 0.55 - h.kick * 0.2;
      gun.add(h.x + Math.sin(h.ry) * k + Math.cos(h.ry) * 0.18, gun === this.pXbow ? 0.8 : 1.12, h.z + Math.cos(h.ry) * k - Math.sin(h.ry) * 0.18, h.ry, gun === this.pXbow ? 0.55 : 1.15);
      if (h.hp < 53) this.bar(h.x, 2.5, h.z, h.hp / 55, 1.1, '#58d65c');
    }
    for (const w of this.helpers) if (this.seen(w.x, w.z)) {
      folk(w.job === 'sweep' ? this.pSweep : w.job === 'mason' ? this.pMason : this.pFireman, w.x, w.z, w.ry, w.walk);
      const hx = w.x + Math.sin(w.ry + 0.6) * 0.6, hz = w.z + Math.cos(w.ry + 0.6) * 0.6;
      if (w.job === 'sweep') this.pBroom.add(hx, 0.75, hz, w.ry, 1, 0.25 + (w.t ? Math.sin(t * 16) * 0.35 : 0));
      if (w.job === 'mason') this.pAxe.add(hx, 1.1, hz, w.ry, 0.8, w.t ? -1 + w.t * 3 : -0.6, 1.57);
    }
    for (const q of this.trash) if (this.seen(q.x, q.z)) this.pTrash.add(q.x, 0.04, q.z, q.ry, 1.15);
    for (const h of this.houses) if (h.burn) this.bar(h.x, 3.6, h.z, 1 - h.burn / 32, 1.8, '#ff8a1f'); else if (h.ruin) this.bar(h.x, 2.4, h.z, h.wood / 12, 1.8, '#ffd23e');
    // vila
    if (this.has('base')) for (const s of this.sides) if (s.mesh) {
      const m = s.mesh;
      if (!this.tweens.some(w => w.o === m)) m.scale.y += ((s.broken ? 0.16 : 0.6 + 0.4 * s.hp) - m.scale.y) * Math.min(1, dt * 8);
      if (s.hp < 0.97) { const [x, z] = this.spot(s.k, s.k === 'n' ? clamp(p.x, -this.W + 5, this.W - 5) : clamp(p.z, -this.N + 3, -H - 3), 0); this.bar(x, 2.6, z, s.hp, 4.2, s.broken ? '#ff5247' : '#ffd23e'); }
    }
    for (const w of this.towers) { w.head.position.y = 1.95; w.head.scale.set(1.15 + w.kick * 0.15, 1.15, 1.15 - w.kick * 0.25); }
    for (const o of this.bolts) if (o.kind === 'ball') this.pShot.add(o.x, o.y, o.z, 0, o.splash > 2 ? 1.25 : 0.65); else this.pBolt.add(o.x, o.y, o.z, Math.atan2(o.b.x - o.x, o.b.z - o.z), 1.2, 0.25);
    for (const g of this.gates) {
      const e = g.gate, broken = this.sides.some(s => s.k === e.wall && s.broken);
      g.g.visible = !broken; // a muralha caída leva o portão junto
      g.s += ((dist(p, e) < 2.9 ? 1 : 0) - g.s) * Math.min(1, dt * 9);
      g.g.rotation.y = g.base + g.dir * g.s * 1.75 * ((e.along === 'x' ? p.z > e.z : p.x > e.x) ? 1 : -1);
    }
    if (this.has('base')) {
      for (const r of RES) {
        for (let i = 0; i < Math.min(this.table[r], 26); i++) this.pools[r].add(LANE[r] + Math.sin(i * 1.7) * 0.03, 1.12 + i * this.step(r), H - 0.35, r === 'wood' ? 0 : i * 2.4);
        for (let i = 0; i < Math.min(this.pile[r], 72); i++) { const [x, y, z] = this.pilePos(r, i); this.pools[r].add(x, y, z, r === 'wood' ? 0 : i * 1.3, 0.96); }
      }
      const bills = Math.min(66, Math.ceil(this.bank / Math.max(1, this.mult)));
      for (let i = 0; i < bills; i++) this.pools.cash.add(CASH[0] + ((i % 2) - 0.5) * 0.74, 0.2 + Math.floor(i / 6) * 0.105, CASH[1] + ((Math.floor(i / 2) % 3) - 1) * 0.46, 0, 1.05);
      for (const [r, b] of this.belts) for (const d of b.d) {
        let left = d; const pts = BELTS[r];
        for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az); if (left <= l || i === pts.length - 1) { const k = Math.min(1, left / l); this.pools[r].add(ax + (bx - ax) * k, 0.46, az + (bz - az) * k, Math.atan2(bx - ax, bz - az), 0.8); break; } left -= l; }
      }
    }
    for (const g of this.ground) this.pools[g.k].add(g.x, g.y + (g.y < 0.2 ? 0.1 + Math.sin(t * 5 + g.x) * 0.06 : 0), g.z, g.age * 2, 1);
    for (const f of this.items) this.pools[f.k].add(f.x, f.y, f.z, f.ry + f.t * 5, 0.9);
    for (const c of this.chips) this.pChip.add(c.x, c.y, c.z, c.t * 6, c.s * (c.g ? 1 - (c.t / c.life) ** 2 : 1 - c.t / c.life), c.t * 5, 0, undefined, c.c);
    for (const q of all) q.end();
    for (const q of this.pads) this.drawPad(q);

    // seta-guia: flutua no alvo quando perto; senão, aponta o caminho ao lado do herói
    const g = this.goal(), way = this.route(g), d = dist(p, g), dw = dist(p, way);
    this.goalText = g.text;
    this.arrow.visible = !p.dead && !this.over && d > 1.5;
    if (way === g && d < 5.5) { this.arrow.position.set(g.x, 3.3 + Math.sin(t * 5) * 0.25, g.z); this.arrow.rotation.set(0, Math.PI / 4, Math.PI, 'YXZ'); this.arrow.scale.setScalar(1.05); }
    else if (dw > 0.1) { const ux = (way.x - p.x) / dw, uz = (way.z - p.z) / dw, r = 3.1 + Math.sin(t * 6) * 0.15; this.arrow.position.set(p.x + ux * r, 0.9, p.z + uz * r); this.arrow.rotation.set(Math.PI / 2, Math.atan2(ux, uz), 0, 'YXZ'); this.arrow.scale.setScalar(0.85); }
    this.drawUi(dt);
  }
  private bar(x: number, y: number, z: number, k: number, w: number, c: string) {
    // retângulos voltados para a câmera
    const q = this.camera.quaternion, m = this.pBarBg.mesh, M4 = new THREE.Matrix4(), right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    if (this.pBar.n >= 70) return;
    m.setMatrixAt(this.pBarBg.n++, M4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w + 0.14, 0.34, 1)));
    this.pBar.mesh.setMatrixAt(this.pBar.n, M4.compose(new THREE.Vector3(x, y, z).addScaledVector(right, -w / 2), q, new THREE.Vector3(w * clamp(k, 0.01, 1), 0.2, 1)));
    this.pBar.mesh.setColorAt(this.pBar.n++, new THREE.Color(c));
  }
  private drawUi(dt: number) {
    for (const r of RES) setRes(r, this.carry[r]);
    setRes('cash', Math.floor(this.cash));
    const left = this.queue.length + this.bears.filter(b => b.horde && !b.dead).length;
    setLives(this.lives, LIVES);
    setMood(this.has('base') ? this.mood : 1);
    alarm(this.has('base') && !this.over && (this.broken || this.wall < 0.4 || this.bears.some(b => b.in && !b.dead)));
    waveBar(this.has('base'), this.fight ? this.wave : this.wave + 1, this.fight ? left / this.hordeSize : 1 - this.waveT / CALM, this.fight, this.last);
    const p = this.player, card = p.dead || this.over ? undefined : this.pads.filter(q => q.pop > 0.5 && Math.hypot(this.at(q.u)[0] - p.x, this.at(q.u)[1] - p.z) < 2.9).sort((a, b) => Math.hypot(this.at(a.u)[0] - p.x, this.at(a.u)[1] - p.z) - Math.hypot(this.at(b.u)[0] - p.x, this.at(b.u)[1] - p.z))[0];
    if (card) {
      const need = card.cost - card.paid, have = card.u.pay ? this.carry[card.u.pay] : Math.floor(this.cash), ok = have >= need, unit = card.u.pay ? 'lenhas' : 'em dinheiro';
      info({ icon: card.u.icon, name: card.u.name, text: INFO[card.u.id], ok, status: ok ? 'Pare em cima da placa para comprar' : `Custa ${need}. Faltam ${need - have} ${unit}` });
    } else info(null);
    hint(this.over || card ? '' : this.goalText);
    // um balão por fila, só do cliente da vez
    const front: Partial<Record<Res, Client>> = {};
    if (this.has('base')) for (const c of this.clients) if (!c.leaving && !front[c.res]) front[c.res] = c;
    for (const r of RES) {
      const c = front[r]; let b = this.bubbles[r];
      const show = !!c && c.z < H + 1.9 && c.got < c.need && this.seen(c.x, c.z, 0);
      if (!show) { if (b) b.el.style.display = 'none'; continue; }
      if (!b) { const el = document.createElement('div'); el.className = 'bub'; el.innerHTML = svg(r) + '<b></b><em></em>'; $('float').append(el); b = this.bubbles[r] = { el, b: el.children[1] as HTMLElement, e: el.children[2] as HTMLElement, v: '' }; }
      // verde = em falta e valendo mais; vermelho = sobrando e valendo menos
      const pay = Math.max(1, Math.round(c.need * this.price(r))), q = this.demand[r], v = `${c.need - c.got}|${pay}|${q > 1.15 ? 'up' : q < 0.8 ? 'down' : ''}`;
      if (b.v !== v) { b.v = v; b.b.textContent = String(c.need - c.got); b.e.textContent = '$' + pay; b.el.className = 'bub ' + v.split('|')[2]; }
      const [x, y] = this.toScreen(c.x, 2.5, c.z);
      b.el.style.display = card && y > this.view.h - 200 ? 'none' : ''; b.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const o = this.pops[i]; o.t += dt;
      if (o.t > 1.5) { o.el.remove(); this.pops.splice(i, 1); continue; }
      const [x, y] = this.toScreen(o.x, o.y + o.t * 1.1, o.z), hw = o.el.offsetWidth / 2 + 8;
      o.el.style.transform = `translate(${clamp(x, hw, this.view.w - hw)}px,${y}px) translate(-50%,-50%) scale(${Math.min(1, o.t * 7)})`;
      o.el.style.opacity = String(Math.min(1, (1.5 - o.t) * 3));
    }
  }
  /** Limpa o que está no DOM ao trocar de fase. */
  dispose() { $('float').replaceChildren(); this.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); }
}
