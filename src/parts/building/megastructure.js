// КРУПНЫЕ МОДУЛИ: небоскрёб, парковка ховеркаров, пандус.
//
// Модули спроектированы под перемещения NPC и игрока:
//   • несущие поверхности помечены в userData.nav.walkable — по ним строится навмеш;
//   • пандусы и настилы идут без ступеней (машины и NPC едут/идут свободно);
//   • парапеты дают укрытие (userData.nav.cover).

import * as THREE from 'three';

import { partStats, add } from '../shared.js';
import { slab, pipe, wallSurface, rng } from './common.js';
import { createResidentialFloor } from './apartments.js';

/* ------------------------------------------------------------ НЕБОСКРЁБ -- */

export const SKYSCRAPER_DEFAULTS = {
  floors: 24,          // этажей
  floorHeight: 3.6,    // высота этажа, м
  width: 12.0,         // ширина плана, м
  depth: 10.0,         // глубина плана, м
  setbackEvery: 8,     // каждые N этажей план сужается (0 = без уступов)
  setbackStep: 2.0,    // на сколько сужается, м
  litChance: 55,       // доля светящихся окон, %
  balconyEvery: 0,     // балкон через N этажей (0 = нет)
  balconyWidth: 2.4,
  acUnits: 3,          // кондиционеры на фасаде
  pipeRuns: 2,         // пучки труб по углам
  core: true,          // шахта лифта в центре
  crown: 'helipad',    // helipad | antenna | tanks | none
  crownHeight: 3.0,
  detail: 'full',      // full (рамы стёкол) | simple (гладкие окна) — экономит меши
  apartments: 'some',  // none | some (через этаж) | all — жилые площади внутри
  merge: true,         // слить меши по материалу (меньше объектов и draw call)
  seed: 21,
};

/** Небоскрёб с уступами, лифтовой шахтой и кровлей (вертолётная площадка / антенна). */
export function createSkyscraper(options = {}, materials) {
  const o = { ...SKYSCRAPER_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Skyscraper';

  const rand = rng(o.seed);
  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;
  const nav = { walkable: ['Floor', 'Deck', 'Landing'], cover: ['Parapet', 'Rail'] };

  let W = o.width;
  let D = o.depth;

  for (let f = 0; f < o.floors; f++) {
    // уступ: план сужается
    if (o.setbackEvery > 0 && f > 0 && f % o.setbackEvery === 0) {
      W = Math.max(6, W - o.setbackStep);
      D = Math.max(6, D - o.setbackStep);
    }
    const y = f * o.floorHeight;
    const hw = W / 2, hd = D / 2;

    // ---- стены этажа (фасад смотрит в -Z) ----
    const wallParams = (width) => ({
      width,
      height: o.floorHeight,
      thickness: 0.25,
      cols: Math.max(1, Math.round(width / 2.4)),
      rows: 1,
      sill: 0.9,
      topMargin: 0.45,
      marginX: 0.3,
      gapX: 0.5,
      gapY: 0.5,
    });

    const simple = o.detail === 'simple';
    const front = wallSurface(wallParams(W), materials, {
      litWindows: () => rand() < o.litChance / 100, tile: 2, simple,
    });
    front.group.position.set(0, y, 0);
    group.add(front.group);

    const back = wallSurface(wallParams(W), materials, {
      litWindows: () => rand() < o.litChance / 100, tile: 2, simple,
    });
    back.group.position.set(W, y, D);
    back.group.rotation.y = Math.PI;
    group.add(back.group);

    for (const side of [0, 1]) {
      const w = wallSurface(wallParams(D), materials, {
        litWindows: () => rand() < (o.litChance / 100) * 0.6, tile: 2, simple,
      });
      if (side === 0) {
        w.group.rotation.y = -Math.PI / 2;
        w.group.position.set(0, y, 0);
      } else {
        w.group.rotation.y = Math.PI / 2;
        w.group.position.set(W, y, D);
      }
      group.add(w.group);
    }

    // ---- плита перекрытия (пол следующего этажа) ----
    add(group, slab(W, 0.22, D, surf, 2), `Floor_${f}`, W / 2, y + o.floorHeight - 0.11, D / 2);

    // ---- лифтовая шахта ----
    if (o.core) {
      add(group, slab(3.0, o.floorHeight, 3.0, surf, 2), `Core_${f}`, W / 2, y + o.floorHeight / 2, D / 2);
    }

    // ---- жилые этажи: квартиры у фасада, коридор вокруг ядра ----
    const band = Math.min(3.2, D / 2 - 1.7);
    const isApt = o.apartments === 'all' || (o.apartments === 'some' && f % 2 === 0);
    if (isApt && band >= 2.6) {
      const rf = createResidentialFloor({
        width: W - 0.6, depth: band, height: o.floorHeight - 0.5,
        seed: o.seed * 13 + f * 7 + 3,
        mix: f % 4 === 3 ? 'service' : 'living',
        maxRooms: 3,
      }, materials);
      rf.name = `Residential_${f}`;
      rf.position.set(0.3, y, 0.2);
      group.add(rf);
    }

    // ---- балконы ----
    if (o.balconyEvery > 0 && f % o.balconyEvery === 0 && f > 0) {
      const b = new THREE.Group();
      b.name = `Balcony_${f}`;
      add(b, slab(o.balconyWidth, 0.18, 1.2, surf, 2), 'BalconySlab',
        o.balconyWidth / 2, -0.09, 0.6);
      for (let p = 0; p <= 2; p++) {
        add(b, pipe(1.05, 0.022, 'y', metal, 1), `RailPost_${p}`, (o.balconyWidth * p) / 2, 0.52, 1.15);
      }
      add(b, pipe(o.balconyWidth, 0.025, 'x', metal, 1), 'Rail', o.balconyWidth / 2, 1.05, 1.15);
      b.position.set(rand() * Math.max(0.1, W - o.balconyWidth), y, -1.2);
      group.add(b);
    }
  }

  const H = o.floors * o.floorHeight;

  /* ------------------------------------------------------------- кровля -- */
  add(group, slab(W, 0.25, D, surf, 2), 'RoofDeck', W / 2, H + 0.125, D / 2);
  // парапет
  add(group, slab(W, 1.0, 0.14, surf, 2), 'Parapet_F', W / 2, H + 0.6, 0.07);
  add(group, slab(W, 1.0, 0.14, surf, 2), 'Parapet_B', W / 2, H + 0.6, D - 0.07);
  add(group, slab(0.14, 1.0, D, surf, 2), 'Parapet_L', 0.07, H + 0.6, D / 2);
  add(group, slab(0.14, 1.0, D, surf, 2), 'Parapet_R', W - 0.07, H + 0.6, D / 2);

  if (o.crown === 'helipad') {
    // посадочная площадка для ховеркара: круг + буква H из неона
    const pad = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), materials.asphalt || surf);
    pad.name = 'LandingPad';
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(W / 2, H + 0.26, D / 2);
    group.add(pad);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.05, 6, 28), materials.neon);
    ring.name = 'LandingRing';
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(W / 2, H + 0.28, D / 2);
    group.add(ring);
    for (const dx of [-0.55, 0.55]) {
      const bar = slab(0.16, 0.03, 1.9, materials.neon, 1);
      add(group, bar, `HelipadH_${dx > 0 ? 'R' : 'L'}`, W / 2 + dx, H + 0.28, D / 2);
    }
    nav.walkable.push('LandingPad');
  } else if (o.crown === 'antenna') {
    add(group, pipe(o.crownHeight * 2, 0.09, 'y', metal, 1), 'Spire', W / 2, H + o.crownHeight, D / 2);
    for (let i = 0; i < 4; i++) {
      add(group, slab(1.1, 0.04, 0.04, metal, 1), `SpireArm_${i}`, W / 2, H + 0.8 + i * 0.9, D / 2);
    }
  } else if (o.crown === 'tanks') {
    for (let i = 0; i < 3; i++) {
      add(group, pipe(1.6, 0.5, 'y', metal, 1), `Tank_${i}`, W * (0.3 + i * 0.2), H + 0.8, D * 0.5);
    }
  }

  /* ------------------------------------------------------- инфраструктура -- */
  for (let i = 0; i < o.acUnits; i++) {
    const floor = Math.floor(rand() * o.floors);
    const unit = slab(0.9, 0.6, 0.35, metal, 1);
    add(group, unit, `AC_${i}`, rand() * Math.max(0.2, W - 1.2), floor * o.floorHeight + 1.7, -0.35);
  }
  for (let i = 0; i < o.pipeRuns; i++) {
    const x = i % 2 === 0 ? W - 0.3 : 0.3;
    for (let k = 0; k < 3; k++) {
      add(group, pipe(H * 0.95, 0.09, 'y', metal, 1), `Riser_${i}_${k}`,
        x, H * 0.47, (i === 0 ? 0.3 : D - 0.3) + (k - 1) * 0.2);
    }
  }

  group.userData = { part: 'bld-skyscraper', options: o, nav, stats: partStats(group) };
  return group;
}

/* --------------------------------------------------- ПАРКОВКА ХОВЕРКАРОВ -- */

export const PARKING_DEFAULTS = {
  levels: 3,           // ярусов парковки
  bayWidth: 3.0,       // ширина посадочного места, м
  bayDepth: 5.5,       // глубина места, м
  bays: 6,             // мест на ярус
  columns: 4,          // колонн поперёк
  ramp: 'straight',    // straight | spiral | none
  markings: true,      // неоновая разметка мест
  chargePosts: 2,      // зарядные стойки
  railings: true,      // ограждение по периметру
  railHeight: 1.1,
  roof: true,          // перекрытие верхнего яруса
  lit: true,           // подсветка (неон по краю плиты)
  levelHeight: 3.2,
  merge: true,         // слить меши по материалу (меньше объектов и draw call)
  seed: 17,
};

/** Многоярусная парковка ховеркаров: плиты, пиллары, разметка, рампы, зарядки. */
export function createParking(options = {}, materials) {
  const o = { ...PARKING_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'HoverParking';

  const rand = rng(o.seed);
  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;
  const asphalt = materials.asphalt || surf;
  const nav = { walkable: ['Deck', 'Landing', 'Ramp'], cover: ['Rail', 'Parapet'] };

  const W = o.bays * o.bayWidth;
  const D = o.bayDepth;
  const H = o.levels * o.levelHeight;

  for (let l = 0; l < o.levels; l++) {
    const y = l * o.levelHeight;

    // плита яруса
    add(group, slab(W, 0.25, D, asphalt, 4), `Deck_${l}`, W / 2, y - 0.125, D / 2);

    // колонны
    for (let c = 0; c <= o.columns; c++) {
      const x = (W * c) / o.columns;
      const col = slab(0.45, o.levelHeight, 0.45, surf, 2);
      add(group, col, `Column_${l}_${c}`, x, y + o.levelHeight / 2, D - 0.4);
    }

    // разметка посадочных мест (неон)
    if (o.markings) {
      for (let b = 0; b <= o.bays; b++) {
        const x = (W * b) / o.bays;
        const line = slab(0.08, 0.02, D * 0.8, materials.neon, 1);
        add(group, line, `Marking_${l}_${b}`, x, y + 0.02, D * 0.45);
      }
    }

    // перила по краю
    if (o.railings) {
      for (const z of [0.05, D - 0.05]) {
        const rail = pipe(W, 0.03, 'x', metal, 1);
        add(group, rail, `Rail_${l}_${z < 1 ? 'F' : 'B'}`, W / 2, y + o.railHeight, z);
        for (let p = 0; p <= o.bays; p++) {
          add(group, pipe(o.railHeight, 0.022, 'y', metal, 1), `RailPost_${l}_${p}_${z < 1 ? 'F' : 'B'}`,
            (W * p) / o.bays, y + o.railHeight / 2, z);
        }
      }
    }

    // подсветка края плиты
    if (o.lit) {
      const strip = slab(W, 0.05, 0.05, materials.neon, 1);
      add(group, strip, `EdgeLight_${l}`, W / 2, y - 0.06, -0.02);
    }
  }

  /* --------------------------------------------------------- рампы -- */
  if (o.ramp === 'straight') {
    // прямой пандус вдоль торца
    const rampLen = Math.hypot(o.levelHeight, o.levelHeight * 2.4);
    const angle = Math.atan2(o.levelHeight, o.levelHeight * 2.4);
    for (let l = 0; l < o.levels - 1; l++) {
      const y = l * o.levelHeight;
      const ramp = slab(rampLen, 0.2, 3.0, asphalt, 4);
      add(group, ramp, `Ramp_${l}`, W + 1.8, y + o.levelHeight / 2, D / 2, [0, Math.PI / 2, -angle]);
      nav.walkable.push(`Ramp_${l}`);
    }
  } else if (o.ramp === 'spiral') {
    // винтовая рампа по краю
    const radius = D * 0.42;
    const turns = o.levels;
    const steps = 36;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const a = t * Math.PI * 2 * turns;
      const y = t * H;
      const x = W + radius + Math.cos(a) * radius;
      const z = D / 2 + Math.sin(a) * radius;
      const seg = slab(radius * 0.55, 0.18, 2.4, asphalt, 4);
      add(group, seg, `Ramp_${i}`, x, y, z, [0, -a, 0]);
    }
    nav.walkable.push('Ramp');
  }

  /* ------------------------------------------------- зарядные стойки -- */
  for (let i = 0; i < o.chargePosts; i++) {
    const post = slab(0.3, 1.4, 0.3, metal, 1);
    add(group, post, `Charge_${i}`, 1.0 + i * (W - 2) / Math.max(1, o.chargePosts), 0.7, D - 0.9);
    const glow = slab(0.22, 0.22, 0.02, materials.neon, 1);
    add(group, glow, `ChargeGlow_${i}`, 1.0 + i * (W - 2) / Math.max(1, o.chargePosts), 1.25, D - 0.76);
  }

  /* ------------------------------------------------------ перекрытие -- */
  if (o.roof) {
    add(group, slab(W + 0.6, 0.25, D + 0.6, surf, 2), 'RoofDeck', W / 2, H + 0.125, D / 2);
  }

  group.userData = { part: 'bld-parking', options: o, nav, stats: partStats(group) };
  return group;
}

/* -------------------------------------------------------------- ПАНДУС -- */

export const RAMP_DEFAULTS = {
  width: 2.4,          // ширина, м
  rise: 3.2,           // подъём, м
  run: 6.0,            // горизонтальная проекция, м
  thickness: 0.2,
  railings: true,      // перила
  railHeight: 1.0,
  steps: false,        // ступени вместо настила (для NPC пешеходов)
  curb: true,
};

/** Пандус: настил для NPC/машин + перила. */
export function createRamp(options = {}, materials) {
  const o = { ...RAMP_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Ramp';

  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;
  const angle = Math.atan2(o.rise, o.run);
  const len = Math.hypot(o.rise, o.run);

  const slabMesh = slab(len, o.thickness, o.width, surf, 2);
  add(group, slabMesh, 'Ramp', len / 2, o.rise / 2 - o.thickness / 2, 0, [0, 0, angle]);

  if (o.steps) {
    const n = Math.max(2, Math.round(o.rise / 0.17));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const step = slab(o.run / n, 0.05, o.width, metal, 1);
      add(group, step, `Step_${i}`, (o.run * t), o.rise * t, 0);
    }
  }

  if (o.curb) {
    for (const z of [-o.width / 2 + 0.06, o.width / 2 - 0.06]) {
      const curb = slab(len, 0.12, 0.12, metal, 1);
      add(group, curb, 'Curb', len / 2, o.rise / 2 + 0.06, z, [0, 0, angle]);
    }
  }

  if (o.railings) {
    for (const z of [-o.width / 2 + 0.05, o.width / 2 - 0.05]) {
      const rail = pipe(len, 0.025, 'x', metal, 1);
      add(group, rail, 'Rail', len / 2, o.rise / 2 + o.railHeight, z, [0, 0, angle]);
      const posts = Math.max(2, Math.round(len / 1.5));
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        add(group, pipe(o.railHeight, 0.022, 'y', metal, 1), `RailPost_${i}`,
          len * t, o.rise * t + o.railHeight / 2, z);
      }
    }
  }

  group.userData = {
    part: 'bld-ramp', options: o,
    nav: { walkable: ['Ramp'], cover: ['Rail'] },
    stats: partStats(group),
  };
  return group;
}
