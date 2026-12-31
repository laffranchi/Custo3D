import * as THREE from 'three';
import * as A from './models';
import { Pool, solid } from './models';
import { BELTS, CASH, FIRE, GATE_W, GATE_Z, H, LANE, MINE, PILE, PRICE, RES, TOWERS, UPGRADES, type Res, type Upgrade } from './config';
import { images, svg } from './icons';
import { $, hint, setRes } from './ui';
import { buzz, sfx } from './audio';

type Kind = Res | 'cash';
interface Vec { x: number; z: number }
interface Target extends Vec { hp: number; shake: number; cd: number; grow: number; s: number; ry: number }
interface Bear extends Vec { hp: number; max: number; ry: number; s: number; cd: number; flash: number; seen: number; walk: number; slot: number; boss: boolean; dead: number; lunge: number; kx: number; kz: number }
interface Item { k: Kind; x: number; y: number; z: number; fx: number; fy: number; fz: number; t: number; dur: number; to: () => [number, number, number]; done?: () => void; ry: number }
interface Ground extends Vec { k: Res; y: number; vy: number; vx: number; vz: number; age: number }
interface Client extends Vec { res: Res; need: number; got: number; cd: number; leaving: boolean; look: number; walk: number; ry: number; show: number }
interface Worker extends Vec { kind: 'wood' | 'gem'; target: Target | null; t: number; ry: number; walk: number }
interface Tower { x: number; z: number; cd: number; head: THREE.Mesh; root: THREE.Group; kick: number }
interface Bolt { x: number; y: number; z: number; b: Bear; dmg: number }
interface Chip { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; c: string; g: number }
interface Pad { u: Upgrade; cost: number; paid: number; group: THREE.Group; fill: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; shown: number; pop: number }

export interface Save { v: 1; level: number; cash: number; carry: Record<Res, number>; pile: Record<Res, number>; table: Record<Res, number>; bank: number; owned: string[]; paid: Record<string, number> }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const turn = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, t);
const zero = (): Record<Res, number> => ({ wood: 0, meat: 0, gem: 0 });
const WORLD = 27, EDGE = 44;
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
  onWin: () => void = () => {};
  player = { x: 0, z: 3.4, ry: 0, hp: 100, hurt: 9, walk: 0, vx: 0, vz: 0, spin: 0, dead: 0, flash: 0, drop: 0 };
  move = { x: 0, y: 0 };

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
  private north!: THREE.Mesh;
  private gates: { g: THREE.Object3D; s: number; side: number }[] = [];
  private mina = new THREE.Group();
  private arrow!: THREE.Mesh;
  private ring!: THREE.Mesh;
  private pools: Record<Kind, Pool>;
  private pTree: Pool; private pStump: Pool; private pCrystal: Pool; private pBear: Pool; private pLeg: Pool; private pCrown: Pool;
  private pFolk: Pool[]; private pJack: Pool; private pMiner: Pool; private pFoot: Pool; private pAxe: Pool; private pBolt: Pool; private pChip: Pool;
  private pBarBg: Pool; private pBar: Pool;
  private bubbles: Partial<Record<Res, { el: HTMLElement; b: HTMLElement; v: number }>> = {};
  private pops: { el: HTMLElement; x: number; y: number; z: number; t: number }[] = [];
  private view = { w: 1, h: 1, hw: 7, hh: 14 };
  goalText = '';

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color('#7cc653');
    s.add(new THREE.HemisphereLight('#eaf6ff', '#7fae5a', 1.35), this.sun, this.sun.target);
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
    this.pTree = new Pool(s, A.treeGeo(), 700, { outline: 0.05, tint: true });
    this.pStump = new Pool(s, A.stumpGeo(), 500);
    this.pCrystal = new Pool(s, A.crystalGeo(), 40);
    this.pBear = new Pool(s, A.bearGeo(), 30, { outline: 0.055, tint: true });
    this.pLeg = new Pool(s, A.bearLegGeo(), 120, { outline: 0.05 });
    this.pCrown = new Pool(s, A.crownGeo(), 1);
    this.pFolk = [A.folkGeo('#3f78b5', 'palha', '#f3d27a'), A.folkGeo('#8d5bb0', 'capuz', '#6f4394'), A.folkGeo('#d9823b', 'palha', '#e9bf62'), A.folkGeo('#3c9a8c', 'capuz', '#2a7367')].map(g => new Pool(s, g, 24));
    this.pJack = new Pool(s, A.folkGeo('#c92f36', 'capuz', '#157a73'), 6);
    this.pMiner = new Pool(s, A.folkGeo('#4a5a7a', 'capacete', '#ffb52e'), 6);
    this.pFoot = new Pool(s, A.smallLegGeo(), 90, { outline: 0.03 });
    this.pAxe = new Pool(s, A.axeGeo(), 14, { outline: 0.035 });
    this.pBolt = new Pool(s, A.boltGeo(), 20, { outline: 0.03 });
    const flat = (color = '#fff') => new THREE.MeshBasicMaterial({ color });
    this.pChip = new Pool(s, new THREE.IcosahedronGeometry(0.5, 0), 500, { outline: 0, mat: flat(), shadow: false, tint: true });
    const bar = new THREE.PlaneGeometry(1, 1);
    const over = (c: string) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true });
    this.pBarBg = new Pool(s, bar, 34, { outline: 0, mat: over('#2b2430'), shadow: false });
    this.pBar = new Pool(s, bar.clone().translate(0.5, 0, 0), 34, { outline: 0, mat: over('#fff'), shadow: false, tint: true });
    this.pBarBg.mesh.renderOrder = 8; this.pBar.mesh.renderOrder = 9;

    this.buildHero();
    this.buildVila();
    this.buildForest();
    s.add(this.vila, this.mina);
  }

  // ---------- construção ----------
  private buildGround() {
    // grama com quadriculado suave, como um tabuleiro
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#97d862'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#8fd15c'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(EDGE / 2, EDGE / 2); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(EDGE * 2.6, EDGE * 2.6), new THREE.MeshLambertMaterial({ map: t }));
    t.repeat.set(EDGE * 2.6 / 4, EDGE * 2.6 / 4);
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
    v.add(this.slab(h * 2 + 0.6, h * 2 + 0.6, '#f3cd8c', 0, 0, 0.02, 0.4), this.slab(h * 2 - 1.2, h * 2 - 1.2, '#f8d79c', 0, 0, 0.03, 2));
    v.add(this.slab(11, 14, '#f3cd8c', 0.5, h + 6.6, 0.015, 2));
    const add = (g: THREE.BufferGeometry, x = 0, z = 0, ry = 0) => { const m = solid(g); m.position.set(x, 0, z); m.rotation.y = ry; v.add(m); return m; };
    this.north = add(A.fenceGeo([-h, -h], [h, -h]));
    this.north.material = A.toon.clone();
    for (const sx of [-1, 1]) {
      add(A.fenceGeo([sx * h, -h + 0.5], [sx * h, GATE_Z - GATE_W]));
      add(A.fenceGeo([sx * h, GATE_Z + GATE_W], [sx * h, h]));
      for (const side of [-1, 1]) {
        const g = add(A.gateGeo(), sx * h, GATE_Z + side * GATE_W, side > 0 ? Math.PI : 0);
        this.gates.push({ g, s: 0, side: sx * -side });
      }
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
  private inMine = (p: Vec, m = 0) => p.x > MINE.x0 - m && p.x < MINE.x1 + m && p.z > MINE.z0 - m && p.z < MINE.z1 + m;
  private buildForest() {
    for (let gx = -EDGE; gx <= EDGE; gx += 2.15) for (let gz = -EDGE; gz <= EDGE; gz += 2.15) {
      const x = gx + rnd(-0.55, 0.55), z = gz + rnd(-0.55, 0.55);
      if (Math.abs(x) < H + 2.2 && Math.abs(z) < H + 1.2) continue; // clareira da vila
      if (z < -H && z > -H - 9.5 && Math.abs(x) < H + 2.5) continue; // campo dos ursos
      if (z > H && z < H + 13.5 && x > -6.6 && x < 7.4) continue; // fila de clientes
      this.trees.push({ x, z, hp: 2, shake: 0, cd: 0, grow: 1, s: rnd(0.88, 1.16), ry: rnd(0, 6.3) });
    }
    for (let i = 0; i < 16; i++) {
      const p = { x: MINE.x0 + 1.6 + (i % 4) * 2.55 + rnd(-0.5, 0.5), z: MINE.z0 + 1.6 + Math.floor(i / 4) * 3.7 + rnd(-0.6, 0.6) };
      if (Math.abs(p.z - GATE_Z) < 1.4 && p.x < MINE.x0 + 3) continue;
      this.crystals.push({ ...p, hp: 4, shake: 0, cd: 0, grow: 1, s: rnd(0.85, 1.1), ry: rnd(0, 6) });
    }
  }

  // ---------- estado ----------
  has = (id: string) => this.owned.has(id);
  get mult() { return 1 + 0.25 * (this.level - 1); }
  get axes() { return 1 + ['axe2', 'axe3', 'axe4'].filter(this.has).length; }
  save(): Save {
    const back = zero(); // o que está em trânsito volta para a pilha de origem
    for (const [r, b] of this.belts) back[r] += b.d.length;
    for (const g of this.ground) back[g.k]++;
    return { v: 1, level: this.level, cash: this.cash, carry: { ...this.carry }, pile: { wood: this.pile.wood + back.wood, meat: this.pile.meat + back.meat, gem: this.pile.gem + back.gem }, table: { ...this.table }, bank: this.bank, owned: [...this.owned], paid: { ...this.paid } };
  }
  load(s: Save | null, level = 1) {
    this.level = s?.level ?? level;
    if (s) {
      Object.assign(this, { cash: s.cash, bank: s.bank });
      for (const r of RES) { this.carry[r] = s.carry[r] | 0; this.pile[r] = s.pile[r] | 0; this.table[r] = s.table[r] | 0; }
      this.paid = { ...s.paid };
      for (const id of s.owned) if (id !== 'boss') this.owned.add(id);
      delete this.paid.boss;
    }
    this.vila.visible = this.has('base');
    if (this.has('tower1')) this.addTower(0);
    if (this.has('tower2')) this.addTower(1);
    if (this.has('jacks')) this.addWorkers('wood');
    if (this.has('miners')) this.addWorkers('gem');
    if (this.has('mine')) this.openMine();
    for (const r of RES) if (this.has('belt' + r[0].toUpperCase() + r.slice(1))) this.addBelt(r);
    if (!this.has('base')) for (let i = 0; i < 2; i++) this.spawnBear(-3 + i * 6, -9);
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
    const open = UPGRADES.filter(u => !this.has(u.id) && u.after.every(this.has)).slice(0, 2);
    for (const p of [...this.pads]) if (!open.includes(p.u)) { this.scene.remove(p.group); p.tex.dispose(); this.pads.splice(this.pads.indexOf(p), 1); }
    for (const u of open) if (!this.pads.some(p => p.u === u)) this.addPad(u);
  }
  private addPad(u: Upgrade) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const group = new THREE.Group(); group.position.set(u.at[0], 0.06, u.at[1]);
    const base = this.slab(2.6, 2.6, '#ffffff', 0, 0, 0, 0.35), dark = this.slab(2.36, 2.36, '#6f6a55', 0, 0, 0.01, 0.28);
    const fill = this.slab(2.36, 2.36, '#2fa8f0', 0, 0, 0.02, 0.28);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    face.rotation.x = -Math.PI / 2; face.position.y = 0.03;
    group.add(base, dark, fill, face);
    group.scale.setScalar(0.01);
    this.scene.add(group);
    const cost = u.pay ? u.cost : Math.round(u.cost * (1 + 0.5 * (this.level - 1)));
    this.pads.push({ u, cost, paid: Math.min(cost - 1, this.paid[u.id] ?? 0), group, fill, canvas, tex, shown: -1, pop: 0 });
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
    const u = p.u;
    this.owned.add(u.id); delete this.paid[u.id];
    sfx('up'); buzz(40);
    this.burst(u.at[0], 0.6, u.at[1], 26, ['#ffd23e', '#fff', '#ff8a1f'], 7);
    this.say(u.name + '!', u.at[0], 3.4, u.at[1], true);
    this.shake = 0.35;
    if (u.id === 'base') {
      this.vila.visible = true;
      this.vila.children.forEach((c, i) => { if (c.visible) this.pop3(c, i < 3 ? 0 : i * 0.035); });
    }
    if (u.id === 'tower1') { this.addTower(0); this.pop3(this.towers[0].root); }
    if (u.id === 'tower2') { this.addTower(1); this.pop3(this.towers[1].root); }
    if (u.id === 'jacks') this.addWorkers('wood');
    if (u.id === 'miners') this.addWorkers('gem');
    if (u.id === 'mine') { this.openMine(); this.shake = 0.8; this.mina.children.forEach(c => this.pop3(c)); this.crystals.forEach(c => { c.grow = -rnd(0, 0.6); }); }
    if (u.id === 'beltWood') this.addBelt('wood');
    if (u.id === 'beltMeat') this.addBelt('meat');
    if (u.id === 'beltGem') this.addBelt('gem');
    if (u.id === 'boss') { this.spawnBear(0, -H - 9, true); sfx('roar'); this.shake = 1.2; buzz(300); }
    this.syncProps();
    if (u.id === 'jacks') this.pop3(this.vila.getObjectByName('tray-wood')!);
    if (u.id === 'miners') this.pop3(this.vila.getObjectByName('tray-gem')!);
    this.refreshPads();
  }
  private addTower(i: number) {
    const [x, z] = TOWERS[i], root = new THREE.Group(), base = solid(A.towerGeo()), head = solid(A.crossbowGeo());
    head.position.y = 1.95; head.scale.setScalar(1.15); head.rotation.y = Math.PI;
    root.add(base, head); root.position.set(x, 0, z);
    this.scene.add(root);
    this.towers.push({ x, z, cd: 0.5, head, root, kick: 0 });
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
  private spawnBear(x = rnd(-H, H), z = -H - rnd(8, 10), boss = false) {
    const g = this.towers.length + this.axes - 1;
    const hp = boss ? 320 * this.mult : Math.round((3 + g * 1.7) * (1 + 0.45 * (this.level - 1)));
    this.bears.push({ x, z, hp, max: hp, ry: 0, s: boss ? 2.1 : rnd(0.88, 1.08), cd: 0, flash: 0, seen: 0, walk: rnd(0, 6), slot: boss ? 0 : rnd(-H + 1, H - 1), boss, dead: 0, lunge: 0, kx: 0, kz: 0 });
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
    this.time += dt;
    this.stepPlayer(dt); this.stepAxes(dt); this.stepBears(dt); this.stepTowers(dt); this.stepWorkers(dt); this.stepEconomy(dt);
    for (const t of this.trees) { t.shake *= Math.exp(-9 * dt); t.cd -= dt; if (t.grow < 1) { t.grow += t.grow < 0 ? dt / 24 : dt * 2.5; if (t.grow >= 0 && t.grow < 0.1 && dist(t, this.player) < 1.6) t.grow = -0.05; } }
    if (this.has('mine')) for (const c of this.crystals) { c.shake *= Math.exp(-9 * dt); c.cd -= dt; if (c.grow < 1) c.grow += c.grow < 0 ? dt / 12 : dt * 2.5; }
    for (let i = this.ground.length - 1; i >= 0; i--) {
      const g = this.ground[i], p = this.player; g.age += dt;
      if (g.y > 0.12 || g.vy > 0) { g.vy -= 24 * dt; g.y = Math.max(0.12, g.y + g.vy * dt); g.x += g.vx * dt; g.z += g.vz * dt; }
      if (g.age > 0.4 && !p.dead && dist(g, p) < 3.3) { this.ground.splice(i, 1); this.take(g.k, [g.x, g.y, g.z]); }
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
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const w = this.tweens[i];
      if ((w.delay -= dt) > 0) continue;
      w.t = Math.min(1, w.t + dt * 2.6);
      const q = w.t - 1; w.o.scale.setScalar(Math.max(0.001, 1 + 2.4 * q * q * q + 1.4 * q * q));
      if (w.t >= 1) this.tweens.splice(i, 1);
    }
  }
  private walls(p: Vec, r: number, gates: boolean) {
    if (!this.has('base')) return;
    // paredes da vila: empurra para o lado mais próximo, exceto nos portões
    const ax = Math.abs(p.x), az = Math.abs(p.z), w = r + 0.25;
    const inGate = gates && Math.abs(p.z - GATE_Z) < GATE_W - 0.15;
    if (ax > H - w && ax < H + w && az < H + w && !inGate) { if (az < H - w || ax - H >= az - H) p.x = Math.sign(p.x) * (ax < H ? H - w : H + w); }
    const top = p.z > 0 && p.x > -4.8 && p.x < 5.8 ? 1.05 : 0; // balcão é mais fundo que a cerca
    if (az > H - w - top && az < H + w && Math.abs(p.x) < H + w) { if (Math.abs(p.x) <= H - w + 0.01) p.z = Math.sign(p.z) * (az < H ? H - w - top : H + w); }
  }
  private circle(p: Vec, x: number, z: number, r: number) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
    if (d < r) { const k = d < 1e-3 ? 1 : r / d; p.x = x + (d < 1e-3 ? 0 : dx) * k; p.z = z + (d < 1e-3 ? r : dz * k); }
  }
  inside = (p: Vec) => Math.abs(p.x) < H && Math.abs(p.z) < H;

  private stepPlayer(dt: number) {
    const p = this.player;
    if (p.dead > 0) {
      p.dead -= dt;
      if (p.dead <= 0) { p.dead = 0; p.hp = 100; p.x = this.has('base') ? FIRE[0] + 1.8 : 0; p.z = 1.8; this.burst(p.x, 1, p.z, 16, ['#fff', '#ffd23e'], 5); }
      return;
    }
    const sp = this.has('boots') ? 8.6 : 6.7;
    // a tela é girada 45° em relação ao mundo
    const mx = (this.move.x + this.move.y) * R2, mz = (this.move.y - this.move.x) * R2;
    p.vx += (mx * sp - p.vx) * Math.min(1, dt * 14); p.vz += (mz * sp - p.vz) * Math.min(1, dt * 14);
    p.x = clamp(p.x + p.vx * dt, -WORLD, WORLD); p.z = clamp(p.z + p.vz * dt, -WORLD, WORLD);
    const v = Math.hypot(p.vx, p.vz);
    if (v > 0.6) p.ry = turn(p.ry, Math.atan2(p.vx, p.vz), dt * 13);
    p.walk += v * dt * 1.9;
    this.lean.x += (-p.vx * 0.2 - this.lean.x) * Math.min(1, dt * 7); this.lean.z += (-p.vz * 0.2 - this.lean.z) * Math.min(1, dt * 7);
    for (const t of this.trees) if (t.grow > 0.2 && Math.abs(t.x - p.x) < 1 && Math.abs(t.z - p.z) < 1) this.circle(p, t.x, t.z, 0.78);
    if (this.has('mine')) for (const c of this.crystals) if (c.grow > 0.2) this.circle(p, c.x, c.z, 1.15);
    for (const t of this.towers) this.circle(p, t.x, t.z, 1.55);
    if (this.has('base')) this.circle(p, FIRE[0], FIRE[1], 1.35);
    this.walls(p, 0.4, true);
    p.hurt += dt; p.flash = Math.max(0, p.flash - dt * 5);
    if (p.hurt > 2.5) p.hp = Math.min(100, p.hp + dt * 14);
  }
  private stepAxes(dt: number) {
    const p = this.player, n = this.axes, R = this.reach;
    if (p.dead) return;
    const prev = p.spin; p.spin += dt * 6.4;
    const dmg = 1 + 0.35 * (n - 1);
    const swept = (t: Vec, tr: number) => { // algum machado varreu este ângulo neste quadro?
      const d = dist(t, p); if (d > R + tr || d < 0.2) return false;
      const w = Math.asin(Math.min(1, tr / d)), a = Math.atan2(t.x - p.x, t.z - p.z);
      for (let i = 0; i < n; i++) { const c = (((a + w - prev - (i / n) * 6.2832) % 6.2832) + 6.2832) % 6.2832; if (c < p.spin - prev + 2 * w) return true; }
      return false;
    };
    for (const t of this.trees) if (t.grow >= 1 && t.cd <= 0 && Math.abs(t.x - p.x) < 4 && Math.abs(t.z - p.z) < 4 && swept(t, 0.6)) {
      this.chop(t, 1 + (n - 1) * 0.5);
      if (t.grow < 0) this.drops('wood', t.x, t.z, 3);
    }
    if (this.has('mine')) for (const c of this.crystals) if (c.grow >= 1 && c.cd <= 0 && swept(c, 0.8)) {
      this.chop(c, 1 + (n - 1) * 0.5, true);
      if (c.grow < 0) this.drops('gem', c.x, c.z, 3);
    }
    for (const b of this.bears) if (!b.dead && b.cd <= 0 && swept(b, 0.85 * b.s)) {
      b.cd = 0.24;
      if (!b.boss) { const d = dist(b, p) || 1; b.kx = ((b.x - p.x) / d) * 6; b.kz = ((b.z - p.z) / d) * 6; }
      this.hitBear(b, dmg, true);
    }
  }
  get reach() { return 2 + 0.16 * (this.axes - 1); }
  private chop(t: Target, dmg: number, gem = false) {
    t.hp -= dmg; t.shake = 1; t.cd = 0.2; sfx('chop');
    this.burst(t.x, gem ? 0.9 : 1.1, t.z, 5, gem ? ['#a98aff', '#d9caff'] : ['#48bb4c', '#84d95a', '#c98450'], 4, 0.2);
    if (t.hp <= 0) { t.grow = -1; t.hp = gem ? 4 : 2; this.burst(t.x, 1.4, t.z, 9, gem ? ['#a98aff', '#fff', '#6b43e6'] : ['#2fa548', '#84d95a', '#1c9444'], 5, 0.34); buzz(8); }
  }
  private hitBear(b: Bear, dmg: number, mine: boolean) {
    if (b.dead) return;
    b.hp -= dmg; b.flash = 1; b.seen = 1.4; sfx('hit');
    this.burst(b.x, 1.2 * b.s, b.z, 4, ['#fff', '#ffe05c'], 4, 0.22);
    if (b.hp > 0) return;
    b.dead = 0.001;
    this.burst(b.x, 0.8, b.z, 12, ['#fff', '#e8ddd0'], 4, 0.5);
    const n = b.boss ? 40 : 3;
    if (mine || !this.has('tower1')) this.drops('meat', b.x, b.z, n); else this.toPile('meat', b.x, b.z, n);
    if (b.boss) { this.over = true; this.shake = 1.5; sfx('win'); buzz(200); this.burst(b.x, 2, b.z, 60, ['#ffd23e', '#fff', '#ff8a1f', '#48bb4c'], 11, 0.4); this.onWin(); }
  }
  private stepBears(dt: number) {
    const p = this.player, base = this.has('base');
    const cap = base ? 5 + this.towers.length * 3 + (this.has('jacks') ? 2 : 0) : 2;
    if ((this.spawnCd -= dt) <= 0) { this.spawnCd = base ? Math.max(0.75, 2 - this.owned.size * 0.13) : 4; if (this.bears.length < cap) this.spawnBear(); }
    const free = !p.dead && !(base && this.inside(p));
    for (let i = this.bears.length - 1; i >= 0; i--) {
      const b = this.bears[i];
      b.flash = Math.max(0, b.flash - dt * 6); b.seen -= dt; b.cd -= dt; b.lunge = Math.max(0, b.lunge - dt);
      if (b.dead) { b.dead += dt * 2.2; if (b.dead > 1) this.bears.splice(i, 1); continue; }
      const d = dist(b, p), hunt = free && d < 7.5 + 1.5 * Math.min(4, this.level - 1);
      let tx = b.slot, tz = -H - 1.3 * b.s;
      if (hunt) { tx = p.x; tz = p.z; } else if (!base) { tx = b.slot * 0.6; tz = -5 + Math.sin(this.time * 0.4 + b.slot) * 3; }
      else if (b.z > -H - 1 && Math.abs(b.x) < H + 2.4) { tx = Math.sign(b.x || 1) * (H + 2.8); tz = b.z - 3; } // contorna a vila
      const dx = tx - b.x, dz = tz - b.z, dd = Math.hypot(dx, dz), stop = hunt ? 1.05 * b.s + 0.35 : 0.35;
      const sp = (hunt ? 3.7 : 2.6) * (b.boss ? 0.8 : 1);
      if (dd > stop) { b.x += (dx / dd) * sp * dt; b.z += (dz / dd) * sp * dt; b.walk += sp * dt * 2.4; b.ry = turn(b.ry, Math.atan2(dx, dz), dt * 7); }
      else if (hunt) b.ry = turn(b.ry, Math.atan2(dx, dz), dt * 9);
      else if (base) { b.ry = turn(b.ry, 0, dt * 6); if (b.lunge <= 0 && Math.random() < dt * 1.3) b.lunge = 0.4; }
      if (hunt && dd <= stop + 0.35 && b.lunge <= -0 && b.cd < 0.1) {
        b.lunge = 0.95; p.hp -= b.boss ? 20 : 9; p.hurt = 0; p.flash = 1; this.shake = Math.max(this.shake, 0.3); sfx('hurt', 120); buzz(25);
        if (p.hp <= 0) this.die();
      }
      b.x += b.kx * dt; b.z += b.kz * dt; b.kx *= Math.exp(-8 * dt); b.kz *= Math.exp(-8 * dt);
      for (const o of this.bears) if (o !== b && !o.dead) {
        const ox = b.x - o.x, oz = b.z - o.z, od = Math.hypot(ox, oz), m = 0.85 * (b.s + o.s);
        if (od < m && od > 1e-3) { const k = ((m - od) / od) * 0.5 * Math.min(1, dt * 12); b.x += ox * k; b.z += oz * k; }
      }
      if (base && this.inside(b)) b.z = -H - 1.5; // ninguém fica preso dentro da vila
      this.walls(b, b.s, false);
    }
    const pressed = base && this.bears.some(b => !b.dead && b.z < -H && b.z > -H - 3.4 && Math.abs(b.x) < H);
    const mat = this.north.material as THREE.MeshToonMaterial, k = pressed ? 0.35 + 0.25 * Math.sin(this.time * 9) : 0;
    mat.emissive.setRGB(k, 0, 0.02 * k);
  }
  private die() {
    const p = this.player; p.dead = 1.6; p.hp = 0; p.vx = p.vz = 0;
    this.burst(p.x, 1, p.z, 24, ['#fff', '#ff8a1f', '#c92f36'], 6);
    for (const r of RES) { const lost = Math.floor(this.carry[r] / 2); this.carry[r] -= lost; this.drops(r, p.x, p.z, Math.min(lost, 12)); }
    this.say('Ai! Perdeu metade da carga', p.x, 2.6, p.z);
  }
  private stepTowers(dt: number) {
    const fire = this.has('fire');
    for (const t of this.towers) {
      t.cd -= dt; t.kick = Math.max(0, t.kick - dt * 5);
      let best: Bear | null = null, bd = 11;
      for (const b of this.bears) { const d = dist(t, b); if (!b.dead && d < bd) { bd = d; best = b; } }
      if (!best) continue;
      t.head.rotation.y = turn(t.head.rotation.y, Math.atan2(best.x - t.x, best.z - t.z), dt * 12);
      if (t.cd <= 0) { t.cd = fire ? 0.6 : 0.95; t.kick = 1; sfx('shoot', 90); this.bolts.push({ x: t.x, y: 2.8, z: t.z, b: best, dmg: fire ? 4.5 : 2 }); }
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const o = this.bolts[i], dx = o.b.x - o.x, dy = 1 - o.y, dz = o.b.z - o.z, d = Math.hypot(dx, dy, dz), s = 24 * dt;
      if (fire) this.chips.push({ x: o.x, y: o.y, z: o.z, vx: 0, vy: 0.5, vz: 0, t: 0, life: 0.25, s: 0.32, c: '#ff8a1f', g: 0 });
      if (d < s + 0.4) { this.bolts.splice(i, 1); this.hitBear(o.b, o.dmg, false); if (fire) this.burst(o.b.x, 1, o.b.z, 5, ['#ff8a1f', '#ffd23e'], 5, 0.3); }
      else { o.x += (dx / d) * s; o.y += (dy / d) * s; o.z += (dz / d) * s; }
    }
  }
  private stepWorkers(dt: number) {
    for (const w of this.workers) {
      const pool = w.kind === 'wood' ? this.trees : this.crystals;
      if (!w.target || w.target.grow < 1) {
        w.target = null; let bd = 99;
        for (const t of pool) {
          if (t.grow < 1 || Math.abs(t.z) > 13 || (w.kind === 'wood' && (t.x > -H || t.x < -H - 9))) continue;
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
      const on = !p.dead && Math.abs(p.x - q.u.at[0]) < 1.35 && Math.abs(p.z - q.u.at[1]) < 1.35;
      q.group.scale.setScalar(Math.max(0.01, q.pop) * (on ? 1.06 : 1 + 0.02 * Math.sin(this.time * 4)));
      if (!ready || !on) continue;
      const have = q.u.pay ? this.carry[q.u.pay] : this.cash;
      const n = Math.min(have, q.cost - q.paid, Math.max(1, Math.ceil((q.cost * dt) / 1.1)));
      if (n <= 0) continue;
      p.drop -= dt;
      if (q.u.pay && p.drop > 0) continue; // tora por tora
      const unit = q.u.pay ? 1 : n;
      if (q.u.pay) { p.drop = 0.07; this.carry[q.u.pay]--; this.stackShown[q.u.pay] = Math.min(this.stackShown[q.u.pay], this.carry[q.u.pay]); } else this.cash -= unit;
      q.paid += unit; this.paid[q.u.id] = q.paid;
      if (q.u.pay || Math.random() < 0.6) this.fly(q.u.pay ?? 'cash', [p.x, 1.4, p.z], () => [q.u.at[0], 0.2, q.u.at[1]], undefined, 0.25);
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
    for (const r of RES) if (this.pile[r] > 0 && !p.dead && Math.abs(p.x - PILE[r][0]) < 1.9 && Math.abs(p.z - PILE[r][1]) < 2.1) {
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
      for (const r of this.lanes()) if (this.clients.filter(c => c.res === r && !c.leaving).length < 5) this.clients.push({ res: r, x: LANE[r], z: H + 13, need: 2 + ((Math.random() * 3) | 0), got: 0, cd: 0, leaving: false, look: (Math.random() * 4) | 0, walk: 0, ry: Math.PI, show: 0 });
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
        c.leaving = true;
        const v = Math.round(c.need * PRICE[c.res] * this.mult), bills = Math.min(v, 6);
        for (let i = 0; i < bills; i++) { const part = Math.floor((v * (i + 1)) / bills) - Math.floor((v * i) / bills); this.fly('cash', [c.x, 1.2, c.z], () => [CASH[0], 0.4, CASH[1]], () => { this.bank += part; }, 0.4 + i * 0.05); }
      }
    }
  }
  private pilePos(r: Res, i: number): [number, number, number] {
    const n = i % 6; return [PILE[r][0] + ((n % 2) - 0.5) * (r === 'wood' ? 0.98 : 0.8), 0.24 + Math.floor(i / 6) * this.step(r), PILE[r][1] + (Math.floor(n / 2) - 1) * (r === 'wood' ? 0.34 : 0.62)];
  }

  // ---------- objetivo (seta e robô de teste) ----------
  goal(): { x: number; z: number; text: string } {
    const p = this.player, load = this.carry.wood + this.carry.meat * 2 + this.carry.gem * 4;
    const to = (a: [number, number], text: string) => ({ x: a[0], z: a[1], text });
    const first = this.pads[0];
    const nearest = (l: Target[]) => { let b: Target | null = null, bd = 1e9; for (const t of l) if (t.grow >= 1 && Math.abs(t.x) < WORLD - 1 && Math.abs(t.z) < WORLD - 1) { const d = this.has('base') && this.inside(p) ? Math.min(dist(t, { x: -H, z: GATE_Z }), dist(t, { x: H, z: GATE_Z })) : dist(t, p); if (d < bd) { bd = d; b = t; } } return b; };
    const boss = this.bears.find(b => b.boss && !b.dead);
    if (boss) return { x: clamp(boss.x, -H + 2, H - 2), z: -H + 0.7, text: 'Derrote o Urso-Rei!' };
    if (first?.u.id === 'base') {
      if (this.carry.wood + first.paid >= first.cost) return to(first.u.at, 'Leve a lenha até a placa');
      const t = nearest(this.trees)!; return { x: t.x, z: t.z, text: 'Arraste para andar e corte árvores' };
    }
    for (const q of this.pads) if (this.cash >= q.cost - q.paid) return to(q.u.at, this.has('axe2') ? '' : 'Compre a melhoria');
    const need = first ? first.cost - first.paid - this.cash : 1e9;
    if (this.bank > 0 && (this.bank >= need || this.bank > 50)) return to(CASH, this.has('axe2') ? '' : 'Pegue o dinheiro');
    if (load >= 36 || (load >= 12 && this.inside(p) && p.z > 4)) return to([this.carry.meat ? 0.5 : -1.5, H - 2.2], this.has('axe2') ? '' : 'Venda no balcão');
    let best: Res | null = null;
    for (const r of RES) if (!this.belts.has(r) && this.pile[r] >= 12 && (!best || this.pile[r] * PRICE[r] > this.pile[best] * PRICE[best])) best = r;
    if (best) return to([PILE[best][0], PILE[best][1] + 1.3], '');
    if (this.has('mine') && !this.has('miners')) { const c = nearest(this.crystals); if (c) return { x: c.x, z: c.z, text: '' }; }
    if (!this.has('tower1') && this.carry.meat < 9 && this.carry.wood >= 12) {
      let bx = 0, bd = 1e9;
      for (const b of this.bears) if (!b.dead && b.z < -H && b.z > -H - 2.5 && Math.abs(b.x - p.x) < bd) { bd = Math.abs(b.x - p.x); bx = b.x; }
      return to([clamp(bx, -H + 1, H - 1), -H + 0.7], 'Acerte os ursos por cima da cerca');
    }
    const t = nearest(this.trees); return t ? { x: t.x, z: t.z, text: this.has('axe2') ? '' : 'Corte mais lenha' } : to([0, 0], '');
  }
  /** Próximo ponto do caminho, passando pelos portões. */
  route(g: Vec): Vec {
    const p = this.player;
    if (!this.has('base')) return g;
    const a = this.inside(p), b = this.inside(g);
    const far = b ? p : g, sx = Math.sign(far.x || 1);
    if (a && !b) return Math.abs(p.z - GATE_Z) < 0.7 && Math.abs(p.x) > H - 2.5 ? { x: Math.sign(p.x) * (H + 1.4), z: GATE_Z } : { x: sx * (H - 1.2), z: GATE_Z };
    if (!a && b) {
      if (Math.abs(p.x) < H + 0.9 && Math.abs(p.z) > H) return { x: sx * (H + 1.4), z: p.z };
      return Math.abs(p.z - GATE_Z) < 0.7 ? { x: sx * (H - 1.4), z: GATE_Z } : { x: sx * (H + 1.2), z: GATE_Z };
    }
    if (!a && !b && Math.sign(p.x) !== Math.sign(g.x) && Math.abs(p.z) < H + 1) return { x: Math.sign(p.x) * (H + 1.4), z: -H - 1.4 };
    return g;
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

    const all = [this.pTree, this.pStump, this.pCrystal, this.pBear, this.pLeg, this.pCrown, ...this.pFolk, this.pJack, this.pMiner, this.pFoot, this.pAxe, this.pBolt, this.pChip, this.pBarBg, this.pBar, ...Object.values(this.pools)];
    for (const q of all) q.begin();

    // herói
    const run = Math.min(1, Math.hypot(p.vx, p.vz) / 5), sw = Math.sin(p.walk * 1.7) * 0.85 * run;
    this.hero.visible = !p.dead;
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
      if (p.hp < 99) this.bar(p.x, 2.95, p.z, p.hp / 100, 1.5, '#58d65c');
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
    // ursos
    for (const b of this.bears) {
      const s = b.s * 1.12, w = Math.sin(b.walk) * 0.55, L = b.lunge > 0.6 ? (b.lunge - 0.6) / 0.35 : b.lunge > 0 && b.lunge <= 0.4 ? Math.sin((b.lunge / 0.4) * Math.PI) * 0.7 : 0;
      const roll = b.dead ? Math.min(1, b.dead * 1.6) * 1.5 : 0, sc = s * (b.dead > 0.6 ? Math.max(0.01, (1 - b.dead) / 0.4) : 1), y = roll * 0.45 + Math.abs(Math.cos(b.walk)) * 0.06;
      const sn = Math.sin(b.ry), cs = Math.cos(b.ry);
      this.pBear.add(b.x + sn * L * 0.4, y, b.z + cs * L * 0.4, b.ry, sc, -L * 0.3, roll);
      const f = b.flash; this.pBear.tint(1 + f * 2.2, 1 + f * 1.1, 1 + f);
      if (!b.dead) for (const [lx, lz, k] of [[0.36, 0.55, 1], [-0.36, 0.55, -1], [0.36, -0.65, -1], [-0.36, -0.65, 1]]) this.pLeg.add(b.x + (cs * lx + sn * lz) * s, 0.63 * s, b.z + (-sn * lx + cs * lz) * s, b.ry, s, w * k - (lz > 0 ? L : 0));
      if (b.boss && !b.dead) this.pCrown.add(b.x + sn * 0.95 * s, 1.74 * s, b.z + cs * 0.95 * s, b.ry, s * 0.9);
      if (!b.dead && b.hp < b.max && (b.boss || b.seen > 0)) this.bar(b.x, 2.25 * s, b.z, b.hp / b.max, b.boss ? 3.4 : 1.4, '#ff5247');
    }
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
    // vila
    for (const w of this.towers) { w.head.position.y = 1.95; w.head.scale.set(1.15 + w.kick * 0.15, 1.15, 1.15 - w.kick * 0.25); }
    for (const o of this.bolts) this.pBolt.add(o.x, o.y, o.z, Math.atan2(o.b.x - o.x, o.b.z - o.z), 1.2, 0.25);
    for (const g of this.gates) {
      const open = Math.hypot(p.x - g.g.position.x, p.z - GATE_Z) < 2.9 ? 1 : 0; g.s += (open - g.s) * Math.min(1, dt * 9);
      const base = g.g.position.z > GATE_Z ? Math.PI : 0; g.g.rotation.y = base + g.side * g.s * 1.75 * (p.x > g.g.position.x ? -1 : 1);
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
    if (this.pBar.n >= 34) return;
    m.setMatrixAt(this.pBarBg.n++, M4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w + 0.14, 0.34, 1)));
    this.pBar.mesh.setMatrixAt(this.pBar.n, M4.compose(new THREE.Vector3(x, y, z).addScaledVector(right, -w / 2), q, new THREE.Vector3(w * clamp(k, 0.01, 1), 0.2, 1)));
    this.pBar.mesh.setColorAt(this.pBar.n++, new THREE.Color(c));
  }
  private drawUi(dt: number) {
    for (const r of RES) setRes(r, this.carry[r]);
    setRes('cash', Math.floor(this.cash));
    hint(this.over ? '' : this.goalText);
    // um balão por fila, só do cliente da vez
    const front: Partial<Record<Res, Client>> = {};
    if (this.has('base')) for (const c of this.clients) if (!c.leaving && !front[c.res]) front[c.res] = c;
    for (const r of RES) {
      const c = front[r]; let b = this.bubbles[r];
      const show = !!c && c.z < H + 1.9 && c.got < c.need && this.seen(c.x, c.z, 0);
      if (!show) { if (b) b.el.style.display = 'none'; continue; }
      if (!b) { const el = document.createElement('div'); el.className = 'bub'; el.innerHTML = svg(r) + '<b></b>'; $('float').append(el); b = this.bubbles[r] = { el, b: el.lastElementChild as HTMLElement, v: -1 }; }
      const v = c.need - c.got; if (b.v !== v) b.b.textContent = String(b.v = v);
      const [x, y] = this.toScreen(c.x, 2.5, c.z);
      b.el.style.display = ''; b.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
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
