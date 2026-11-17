/* ------------------------------------------------ озеленение и улица -- */

import * as THREE from 'three';

import { partStats, add, place } from '../shared.js';
import { slab, pipe, rng } from './common.js';

export const TREE_DEFAULTS = {
  height: 4.2,        // высота дерева, м
  trunkRadius: 0.11,  // радиус ствола, м
  crown: 'round',     // round — шар/кластер, column — колонновидная, palm — «пальма»
  crownRadius: 1.15,  // радиус кроны, м
  planter: true,      // приствольная клумба-короб
  planterSize: 1.5,   // сторона клумбы, м
  neon: true,         // неоновая подсветка кроны/клумбы
  seed: 11,
};

/** Дерево для киберпанк-улицы: ствол, синтетическая крона, неон, клумба. */
export function createTree(options = {}, materials) {
  const o = { ...TREE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Tree';

  const metal = materials.metal || materials.frame;
  const dark = materials.poly || materials.surface || metal;
  const neon = materials.neon;
  const H = Math.max(1.2, o.height);
  const R = Math.max(0.3, o.crownRadius);
  const rand = rng(o.seed);

  // клумба-короб с землёй
  let y = 0;
  if (o.planter) {
    const s = Math.max(0.7, o.planterSize);
    add(group, slab(s, 0.32, s, metal, 1), 'Planter', 0, 0.16, 0);
    add(group, slab(s - 0.16, 0.06, s - 0.16, dark, 1), 'Soil', 0, 0.33, 0);
    if (o.neon && neon) {
      add(group, slab(s + 0.02, 0.035, s + 0.02, neon, 1), 'PlanterNeon', 0, 0.3, 0);
    }
    y = 0.36;
  }

  // ствол: утолщение у земли + основной ствол
  const trunkH = H * 0.55;
  add(group, pipe(trunkH, o.trunkRadius, 'y', metal, 1), 'Trunk', 0, y + trunkH / 2, 0);
  add(group, pipe(0.28, o.trunkRadius * 1.5, 'y', metal, 1), 'TrunkBase', 0, y + 0.14, 0);

  const topY = y + trunkH;
  const crownMat = dark;

  if (o.crown === 'palm') {
    // «пальма»: пучок изогнутых листьев из тонких планок
    const fronds = 7;
    for (let i = 0; i < fronds; i++) {
      const a = (i / fronds) * Math.PI * 2 + 0.3;
      const len = R * 1.5;
      const leaf = slab(len, 0.045, 0.22, crownMat, 1);
      leaf.rotation.z = -0.42;
      add(group, leaf, `Frond_${i}`, Math.cos(a) * len * 0.42, topY + 0.1, Math.sin(a) * len * 0.42);
      leaf.rotation.y = -a;
      if (o.neon && neon) {
        const strip = slab(len * 0.92, 0.012, 0.03, neon, 1);
        strip.rotation.z = -0.42;
        strip.rotation.y = -a;
        add(group, strip, `FrondNeon_${i}`,
          Math.cos(a) * len * 0.42, topY + 0.13, Math.sin(a) * len * 0.42);
      }
    }
    add(group, new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), crownMat), 'CrownCore', 0, topY + 0.16, 0);
  } else if (o.crown === 'column') {
    // колонновидная: два усечённых объёма + неоновые кольца
    const h1 = H * 0.3, h2 = H * 0.22;
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(R * 0.55, R * 0.9, h1, 10), crownMat),
      'CrownLower', 0, topY + h1 / 2, 0);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(R * 0.22, R * 0.55, h2, 10), crownMat),
      'CrownUpper', 0, topY + h1 + h2 / 2, 0);
    if (o.neon && neon) {
      add(group, pipe(0.04, R * 0.92, 'y', neon, 1), 'CrownNeon0', 0, topY + 0.2, 0);
      add(group, pipe(0.03, R * 0.6, 'y', neon, 1), 'CrownNeon1', 0, topY + h1 + h2 * 0.5, 0);
    }
  } else {
    // круг: кластер из 4–6 низкополигональных сфер
    const blobs = 4 + Math.round(rand() * 2);
    for (let i = 0; i < blobs; i++) {
      const a = rand() * Math.PI * 2;
      const rr = i === 0 ? 0 : rand() * R * 0.55;
      const rad = R * (i === 0 ? 0.85 : 0.45 + rand() * 0.25);
      const cy = topY + R * 0.55 + (i === 0 ? 0 : (rand() - 0.35) * R * 0.8);
      add(group, new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 1), crownMat),
        `Crown_${i}`, Math.cos(a) * rr, cy, Math.sin(a) * rr);
    }
    if (o.neon && neon) {
      // светящаяся «жила» по кроне
      add(group, pipe(R * 0.9, 0.03, 'y', neon, 1), 'CrownNeon', 0, topY + R * 0.6, 0);
      add(group, slab(R * 1.1, 0.025, 0.025, neon, 1), 'CrownNeonBar', 0, topY + R * 0.15, 0);
    }
  }

  group.userData = { part: 'bld-tree', options: o, stats: partStats(group) };
  return group;
}

export const BILLBOARD_DEFAULTS = {
  width: 5.0,         // ширина экрана, м
  height: 2.8,        // высота экрана, м
  legHeight: 2.4,     // высота опор, м
  legs: 2,            // число опор
  screen: 'neon',     // neon | dark — светящийся или выключенный экран
  visor: true,        // козырёк над экраном
  frame: true,        // рама с рёбрами
  seed: 5,
};

/** Рекламный экран/билборд на опорах — для фасадов и улиц. */
export function createBillboard(options = {}, materials) {
  const o = { ...BILLBOARD_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Billboard';

  const metal = materials.metal || materials.frame;
  const glow = materials.neon;
  const W = Math.max(1.2, o.width);
  const H = Math.max(0.8, o.height);
  const legH = Math.max(0.6, o.legHeight);
  const y0 = legH;                    // низ экрана над землёй
  const yc = y0 + H / 2;

  // опоры с плитами и анкерами
  const legs = Math.max(1, Math.round(o.legs));
  for (let i = 0; i < legs; i++) {
    const x = legs === 1 ? 0 : -W / 2 + 0.35 + (i * (W - 0.7)) / (legs - 1);
    add(group, pipe(legH, 0.075, 'y', metal, 1), `Leg_${i}`, x, legH / 2, 0);
    add(group, slab(0.34, 0.12, 0.34, metal, 1), `LegBase_${i}`, x, 0.06, 0);
    // подкос к раме
    const br = pipe(Math.hypot(H * 0.6, 0.9), 0.03, 'z', metal, 1);
    add(group, br, `LegBrace_${i}`);
    place(br, [x, legH + 0.05, 0.02], [x * 0.92, legH + H * 0.55, -0.42]);
  }

  // рама
  if (o.frame) {
    const t = 0.08;
    add(group, slab(W + t * 2, t, 0.16, metal, 1), 'FrameTop', 0, y0 + H + t / 2, 0);
    add(group, slab(W + t * 2, t, 0.16, metal, 1), 'FrameBottom', 0, y0 - t / 2, 0);
    for (const sx of [-1, 1]) {
      add(group, slab(t, H, 0.16, metal, 1), `FrameSide_${sx}_`,
        sx * (W / 2 + t / 2), yc, 0);
    }
    // рёбра жёсткости сзади
    const ribs = Math.max(2, Math.round(W / 1.4));
    for (let i = 1; i < ribs; i++) {
      add(group, slab(0.05, H - 0.1, 0.1, metal, 1), `Rib_${i}`, -W / 2 + (W * i) / ribs, yc, -0.13);
    }
  }

  // экран
  const on = o.screen !== 'dark';
  add(group, slab(W, H, 0.06, on && glow ? glow : (materials.glass || metal), 1),
    'Screen', 0, yc, 0.02);
  if (on && glow) {
    // «строчная развёртка»: тонкие тёмные полосы поверх свечения
    const lines = Math.max(3, Math.round(H / 0.45));
    for (let i = 1; i < lines; i++) {
      add(group, slab(W * 0.94, 0.02, 0.012, metal, 1), `Scan_${i}`,
        0, y0 + (H * i) / lines, 0.055);
    }
  }

  // козырёк
  if (o.visor) {
    add(group, slab(W + 0.5, 0.08, 0.55, metal, 1), 'Visor', 0, y0 + H + 0.14, 0.2);
    if (o.screen !== 'dark' && glow) {
      add(group, slab(W + 0.44, 0.03, 0.03, glow, 1), 'VisorNeon', 0, y0 + H + 0.1, 0.46);
    }
  }

  group.userData = { part: 'bld-billboard', options: o, stats: partStats(group) };
  return group;
}

export const BUS_STOP_DEFAULTS = {
  width: 4.2,         // длина павильона, м
  depth: 1.7,         // глубина, м
  height: 2.7,        // высота, м
  posts: 4,           // стоек
  backWall: true,     // задняя стенка из поликарбоната
  bench: true,        // скамья
  ad: true,           // рекламный лайтбокс с торца
  screen: true,       // информационный экран
  roof: true,         // крыша с неоновой кромкой
  seed: 3,
};

/** Автобусная остановка: павильон, скамья, лайтбокс, экран, неон. */
export function createBusStop(options = {}, materials) {
  const o = { ...BUS_STOP_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BusStop';

  const metal = materials.metal || materials.frame;
  const poly = materials.poly || materials.surface || metal;
  const glow = materials.neon;
  const W = Math.max(1.6, o.width);
  const D = Math.max(0.8, o.depth);
  const H = Math.max(2.0, o.height);

  // стойки по углам + плиты
  const posts = Math.max(2, Math.round(o.posts));
  for (let i = 0; i < posts; i++) {
    const x = -W / 2 + 0.12 + (i * (W - 0.24)) / (posts - 1);
    add(group, pipe(H, 0.055, 'y', metal, 1), `Post_${i}`, x, H / 2, D - 0.12);
    add(group, slab(0.2, 0.06, 0.2, metal, 1), `PostBase_${i}`, x, 0.03, D - 0.12);
  }

  // крыша с козырьком и неоновой кромкой
  if (o.roof) {
    add(group, slab(W + 0.3, 0.1, D + 0.35, metal, 1), 'Roof', 0, H + 0.05, D / 2 - 0.02);
    add(group, slab(W + 0.24, 0.035, 0.035, glow, 1), 'RoofNeon', 0, H - 0.01, D + 0.15);
    if (o.backWall) {
      add(group, slab(W, H - 0.15, 0.03, poly, 1), 'BackPanel', 0, (H - 0.15) / 2, 0.02);
      add(group, slab(W, 0.06, 0.06, metal, 1), 'BackRail', 0, H - 0.12, 0.02);
    }
    // боковая стенка с лайтбоксом
    if (o.ad) {
      add(group, slab(0.05, H - 0.3, D - 0.15, poly, 1), 'SidePanel', -W / 2 + 0.03, (H - 0.3) / 2, D / 2);
      add(group, slab(0.1, 1.25, 0.85, metal, 1), 'AdBox', -W / 2 + 0.09, 1.45, D / 2);
      add(group, slab(0.02, 1.1, 0.7, glow, 1), 'AdLight', -W / 2 + 0.15, 1.45, D / 2);
    }
  }

  // скамья
  if (o.bench) {
    const bl = Math.min(2.2, W - 0.8);
    add(group, slab(bl, 0.07, 0.42, metal, 1), 'BenchSeat', 0, 0.52, 0.34);
    for (const sx of [-1, 1]) {
      add(group, slab(0.06, 0.52, 0.36, metal, 1), `BenchLeg_${sx}`, sx * (bl / 2 - 0.16), 0.26, 0.34);
    }
  }

  // информационный экран на стойке
  if (o.screen) {
    add(group, pipe(2.0, 0.04, 'y', metal, 1), 'ScreenPost', W / 2 - 0.35, 1.0, 0.55);
    add(group, slab(0.9, 0.6, 0.06, metal, 1), 'ScreenFrame', W / 2 - 0.35, 2.05, 0.55);
    add(group, slab(0.8, 0.5, 0.02, glow, 1), 'ScreenFace', W / 2 - 0.35, 2.05, 0.59);
  }

  group.userData = { part: 'bld-bus-stop', options: o, stats: partStats(group) };
  return group;
}
