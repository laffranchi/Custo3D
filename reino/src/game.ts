import * as THREE from 'three';
import * as A from './models';
import { Pool, solid } from './models';
import { lord } from './models-units';
import { BUILDS, CAMPS, FIRST_CALM, HALF, RES, SIDES, biome, type Cost, type Order, type Res, type Side, type UKind } from './config';
import { addFoeStructs, addStruct, buildWalls, leaderHp, refreshPads, stepPads, stepWalls, ready } from './buildings';
import { addVillager, popMax, stepEconomy } from './economy';
import { addSoldier, rebuildLooks, retune, soldiers, stepSoldiers } from './units';
import { stepCombat } from './combat';
import { hotSides, planWave, refillCamps, stepFoes, stepWaves } from './enemies';
import { stepLeader } from './leader';
import { buildFloor, buildGround, clearForest, openNodes, plantForest, stepTerrain } from './terrain';
import { burst, stepEffects } from './effects';
import { makePools, render } from './render';
import { LESSONS } from './tutorial';
import { banner } from './ui';
import { buzz, sfx } from './audio';
import { clamp, zero, type Chip, type Deer, type Ground, type Item, type Leader, type Node, type Pad, type Save, type Shot, type Struct, type Unit, type Villager, type Wall, type Wave } from './state';

/** Estado do jogo e ordem das etapas. As regras ficam nos arquivos de cada assunto. */
export class Game {
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 220);
  time = 0; over = false; era = 0;
  // economia
  stock = zero(); carry = zero(); stack = zero(); demand = { food: 1, wood: 1, stone: 1, gold: 1 };
  villagers: Villager[] = []; nodes: Node[] = []; deer: Deer[] = []; ground: Ground[] = [];
  deerCd = 1; fullCd = 0; moved = 0; made = 0;
  // vila
  owned = new Set<string>(); paid: Record<string, Cost> = {}; structs: Struct[] = []; pads: Pad[] = []; smith = 0;
  walls: Wall[] = SIDES.map(k => ({ k, hp: 1, broken: false, calm: 9, pressed: false, flash: 0, root: new THREE.Group(), mesh: null, doors: [], open: 0 }));
  // gente e luta
  leader: Leader = { x: 0, z: 3.4, ry: 0.8, hp: 110, max: 110, hurt: 9, walk: 0, vx: 0, vz: 0, swing: 0, cd: 0, dead: 0, flash: 0, drop: 0, safe: 0, tool: 'axe' };
  move = { x: 0, y: 0 }; faceRy = 0.8; lean = { x: 0, z: 0 };
  units: Unit[] = []; shots: Shot[] = []; order: Order = 'defend';
  // ondas
  wave = 0; waveT = FIRST_CALM; fight = false; alarmed = false; warned = false; next: Wave | null = null; queue: Wave['foes'] = []; waveSize = 1; spawnCd = 0; lastSpawn = 0;
  streak = 0; finale = false; wallLow = 1; centerHurt = false; lostBuilding = false; centerWarn = 0; hurtNow = 0;
  // efeitos e câmera
  chips: Chip[] = []; items: Item[] = []; tweens: { o: THREE.Object3D; t: number; delay: number }[] = []; pops: { el: HTMLElement; x: number; y: number; z: number; t: number }[] = [];
  focus = new THREE.Vector3(0, 0, 2); shake = 0; cine = 0; zoom = 1; view = { w: 1, h: 1, hw: 8, hh: 16 };
  sun = new THREE.DirectionalLight('#fff1d6', 2.5); floorG = new THREE.Group(); looks: Record<string, Pool> = {};
  hero = new THREE.Group(); limbs: THREE.Object3D[] = []; tools: Record<string, THREE.Object3D> = {}; arrow: THREE.Mesh; ring: THREE.Mesh;
  pools: ReturnType<typeof makePools>;
  goalText = '';
  // avisos para quem controla as telas
  onWin = () => {}; onLose = () => {}; onCleared = () => {}; onFounded = () => {}; onEra: (e: number, grew: boolean) => void = () => {}; onLesson: (n: number) => void = () => {};

  constructor(public level = 1) {
    const s = this.scene;
    s.background = new THREE.Color(this.biome.sky);
    s.add(new THREE.HemisphereLight(...this.biome.light, 1.35), this.sun, this.sun.target, this.floorG, this.hero, ...this.walls.map(w => w.root));
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -22, right: 22, top: 24, bottom: -24, near: 1, far: 90 });
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04; this.sun.shadow.intensity = 0.55;
    buildGround(this);
    this.pools = makePools(this);
    this.arrow = solid(A.arrowGeo(), 0.06); s.add(this.arrow);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.98, 1, 48), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.35 }));
    this.ring.rotation.x = -Math.PI / 2; s.add(this.ring);
  }
  // ---------- consultas ----------
  has = (id: string) => this.owned.has(id);
  get H() { return HALF[this.era]; }
  get biome() { return biome(this.level); }
  get wallLevel() { return !this.has('wall1') ? 0 : !this.has('wall2') ? 1 : this.era > 2 ? 3 : 2; }
  get pop() { return this.villagers.length + this.units.reduce((a, u) => a + Number(!u.foe && !u.dead), 0); }
  get popMax() { return popMax(this); }
  wall = (k: Side) => this.walls[SIDES.indexOf(k)];
  hot = () => hotSides(this);
  get center() { return this.structs.find(s => s.kind === 'center'); }

  /** Roupas do líder: mudam a cada era. */
  dressLeader() {
    this.hero.traverse(o => (o as THREE.Mesh).geometry?.dispose()); this.hero.clear(); this.limbs = [];
    this.hero.add(solid(lord.body(this.era)));
    for (const [geo, x, y] of [[lord.leg(this.era), 0.18, 0.58], [lord.leg(this.era), -0.18, 0.58], [lord.arm(this.era), 0.46, 1.22], [lord.arm(this.era), -0.46, 1.22]] as const) { const m = solid(geo); m.position.set(x, y, 0); this.hero.add(m); this.limbs.push(m); }
    this.tools = { axe: solid(A.axeGeo(), 0.035), pick: solid(A.pickGeo(), 0.035), sword: solid(A.swordGeo(this.era > 2), 0.035) };
    for (const t of Object.values(this.tools)) { t.position.set(0, -0.5, 0.32); t.scale.setScalar(1.15); this.limbs[3].add(t); }
  }

  // ---------- salvar e abrir ----------
  save(): Save {
    const carry = { ...this.carry }; for (const o of this.ground) carry[o.k]++; // o que está no chão não se perde
    const paid: Record<string, Cost> = {}; for (const [k, c] of Object.entries(this.paid)) if (Object.keys(c).length) paid[k] = { ...c };
    const army: Partial<Record<UKind, number>> = {}; for (const u of soldiers(this)) army[u.kind] = (army[u.kind] ?? 0) + 1;
    return {
      v: 1, level: this.level, era: this.era, stock: { ...this.stock }, carry, built: [...this.owned], ruins: this.structs.filter(s => s.ruin && !s.foe).map(s => s.id), paid,
      jobs: this.villagers.map(v => v.job), army, smith: this.smith, wave: this.wave - Number(this.fight), next: this.next, center: this.center ? this.center.hp / this.center.max : 1,
      walls: this.walls.map(w => w.hp), camps: CAMPS.map((_, i) => { const s = this.structs.find(o => o.kind === 'camp' && o.camp === i); return s ? s.hp / s.max : 0; }),
      fort: (() => { const s = this.structs.find(o => o.kind === 'fort'); return s ? s.hp / s.max : 0; })(), streak: this.streak, finale: this.finale, order: this.order,
    };
  }
  load(s: Save) {
    this.era = s.era; this.smith = s.smith; this.finale = s.finale; this.streak = s.streak; this.order = s.order; this.wave = s.wave; this.next = s.next;
    Object.assign(this.stock, s.stock); Object.assign(this.carry, s.carry); Object.assign(this.stack, s.carry); this.paid = structuredClone(s.paid);
    for (const id of s.built) this.owned.add(id);
    plantForest(this);
    for (const b of BUILDS) if (this.has(b.id) && b.kind !== 'wall') addStruct(this, b, s.ruins.includes(b.id));
    if (this.center) this.center.hp = this.center.max * Math.max(0.35, s.center);
    s.walls.forEach((v, i) => { this.walls[i].hp = Math.max(0.3, v); });
    if (!this.teach) addFoeStructs(this, s.camps, s.fort);
    if (this.finale) { const f = this.structs.find(o => o.kind === 'fort'); if (f) { f.max *= 0.5; f.hp *= 0.5; } }
    buildFloor(this); buildWalls(this); clearForest(this); openNodes(this); rebuildLooks(this);
    for (const j of s.jobs) { addVillager(this, j); const v = this.villagers[this.villagers.length - 1]; v.x = Math.random() * 8 - 4; v.z = 3.5 + Math.random() * 2; }
    for (const [k, n] of Object.entries(s.army)) for (let i = 0; i < n!; i++) addSoldier(this, k as UKind, Math.random() * 8 - 4, 4 + Math.random() * 3);
    retune(this); for (const u of this.units) u.hp = u.max;
    this.leader.max = this.leader.hp = leaderHp(this.era);
    if (!this.teach) { refillCamps(this, 0); if (s.wave || this.has('center')) this.waveT = s.wave ? 45 : FIRST_CALM * 0.75; if (this.has('center')) this.next ??= planWave(this); }
    refreshPads(this);
  }

  // ---------- fim de jogo ----------
  win() {
    if (this.over) return; this.over = true; this.shake = 2; buzz(300); sfx('era');
    for (const u of this.units) if (u.foe && !u.dead) { u.dead = 0.01; burst(this, u.x, 0.8, u.z, 5, ['#fff', '#e8ddd0'], 4, 0.45); }
    burst(this, this.leader.x, 2, this.leader.z, 70, ['#ffd23e', '#fff', '#ff8a1f', '#2f6fd0'], 11, 0.4);
    banner('Vitória!', 'A fortaleza do reino rival caiu'); this.onWin();
  }
  lose() {
    if (this.over) return; this.over = true; this.shake = 2; buzz(300); sfx('crash'); sfx('lose');
    const c = this.center; if (c) { burst(this, c.x, 1.5, c.z, 80, ['#3a3440', '#8a8fa4', '#ff8a1f', '#fff'], 11, 0.6); c.ruin = true; c.root.scale.y = 0.3; }
    banner('O centro caiu!', 'O reino rival tomou a vila'); setTimeout(() => this.onLose(), 2600);
  }

  // ---------- tutorial ----------
  lesson = -1; explain = false; rest = 0;
  get teach() { return LESSONS[this.lesson]; }
  get praise() { return this.rest > 0; }
  owes(id: string) { return this.pads.find(o => o.id === id); }
  enter(n: number) {
    this.lesson = n; this.rest = 0; const l = this.teach!;
    l.start?.(this); refreshPads(this);
    if (l.pad) for (const q of this.pads) for (const r of RES) this.stock[r] = Math.max(this.stock[r], q.cost[r] ?? 0); // a placa da lição sai de graça
    if (l.exact) Object.assign(this.stock, zero());
    this.explain = !!l.why;
  }
  understood() { this.explain = false; if (this.teach?.read) this.rest = 0.01; }
  private stepLesson(dt: number) {
    const l = this.teach; if (!l) return;
    if (this.rest > 0) {
      if ((this.rest -= dt) > 0) return;
      if (this.lesson + 1 < LESSONS.length) this.enter(this.lesson + 1); else this.lesson = -1;
      this.onLesson(this.lesson);
    } else if (l.done(this)) { this.rest = l.rest ?? 1.5; sfx('up'); }
  }

  // ---------- quadro a quadro ----------
  update(dt: number) {
    if (this.explain) { // tudo parado, menos a placa que está sendo explicada
      this.time += dt;
      for (const q of this.pads) { q.pop = Math.min(1, q.pop + dt * 3); q.group.scale.setScalar(Math.max(0.01, q.pop) * (1.06 + 0.09 * Math.sin(this.time * 7))); }
      return;
    }
    this.time += dt;
    if (this.cine > 0) { this.cine -= dt; stepEffects(this, dt); return; } // passagem de era: o mundo para e assiste
    stepLeader(this, dt);
    if (!this.over) { stepPads(this, dt); stepEconomy(this, dt); stepWaves(this, dt); }
    for (const w of this.walls) w.pressed = false;
    stepSoldiers(this, dt); stepFoes(this, dt); stepCombat(this, dt); stepWalls(this, dt); stepTerrain(this, dt); stepEffects(this, dt); this.stepLesson(dt);
  }
  ready = (p: Pad) => ready(this, p);
  resize(w: number, h: number) { const hw = w < h ? clamp(8.4 * Math.sqrt((w / h) / 0.46), 8, 12.5) : (11 * w) / h; this.view = { w, h, hw, hh: (hw * h) / w }; }
  draw(dt: number) { render(this, dt); }
  dispose() { document.getElementById('float')!.replaceChildren(); this.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); }
  earn(r: Res, n: number) { this.stock[r] += n; }
}
