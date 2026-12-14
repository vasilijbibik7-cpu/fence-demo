// ВЕРТИКАЛЬНАЯ ИНЖЕНЕРИЯ: лестничный марш и лифтовая шахта.
//
// Оба модуля рассчитаны на этаж 3 м и ставятся одним «штекером» в проём
// перекрытия (offset потолка = высота этажа): лестница опирается на пол и
// приходит на потолочную площадку, лифт — наоборот, шахта до потолка.
//
// КОНВЕНЦИИ:
//   • origin — в переднем левом углу проёма на полу (y=0);
//   • up по +Y, марш/кабина вдоль +X;
//   • точка крепления (plug) — центр проёма в потолке (см. hooksFor).

import * as THREE from 'three';

import { boxUV, partStats, add, tubeGeometry, chamferGeometry } from '../shared.js';

export const BUILD_STAIR_DEFAULTS = {
  storey: 3.0,        // высота этажа (пол → пол), м
  width: 1.0,         // ширина марша, м
  steps: 16,          // число ступеней (при storey=3 и stepHeight 0.19 ≈ 16)
  stepHeight: 0.1875, // высота ступени, м
  treadDepth: 0.27,   // проступь, м
  thickness: 0.05,    // толщина ступени/тетивы, м
  railings: true,     // перила
  railHeight: 0.95,
  landing: true,      // потолочная площадка в проёме
  landingDepth: 1.1,  // глубина площадки, м
  holeW: 1.2,         // ширина проёма под марш, м (для справки/сверки)
  holeD: 2.4,         // длина проёма (марш + площадка), м
};

/** Маршевая лестница на этаж: тетивы, ступени, перила, площадка в проёме потолка. */
export function createBuildStair(options = {}, materials) {
  const o = { ...BUILD_STAIR_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildStair';

  const metal = materials.metal || materials.frame;
  const surf = materials.surface || materials.frame;
  const scale = 1 / 0.5;
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, scale);
    return g;
  };

  const steps = Math.max(2, Math.round(o.steps));
  const sh = o.storey / steps;              // фактическая высота ступени под этаж
  const run = steps * o.treadDepth;
  const H = o.storey;
  const angle = Math.atan2(H, run);
  const stringerLen = Math.hypot(run, H);
  const W = o.width;

  // тетивы
  for (const s of [-1, 1]) {
    add(group, new THREE.Mesh(box(stringerLen, o.thickness, 0.05), metal), `Stringer_${s < 0 ? 'L' : 'R'}`,
      run / 2, H / 2, s * (W / 2 - 0.025), [0, 0, angle]);
  }

  // ступени
  for (let i = 0; i < steps; i++) {
    const x = (i + 0.5) * o.treadDepth;
    const y = (i + 1) * sh - o.thickness / 2;
    add(group, new THREE.Mesh(box(o.treadDepth, o.thickness, W), metal), `Tread_${i}`, x, y, 0);
    add(group, new THREE.Mesh(box(0.03, o.thickness * 0.7, W), metal), `Nose_${i}`,
      x - o.treadDepth / 2 + 0.015, y - 0.01, 0);
  }

  // площадка в проёме потолка: продолжение марша на уровень этажа вверх
  if (o.landing) {
    const ld = Math.max(0.6, o.landingDepth);
    add(group, new THREE.Mesh(box(ld, o.thickness, W), surf), 'Landing', run + ld / 2, -o.thickness / 2 + H, 0);
    // опорные стойки площадки — от пола до площадки (крепление к потолку)
    for (const s of [-1, 1]) {
      add(group, new THREE.Mesh(box(0.06, H, 0.06), metal), `LandingPost_${s < 0 ? 'L' : 'R'}`,
        run + ld - 0.06, H / 2, s * (W / 2 - 0.04));
    }
    add(group, new THREE.Mesh(box(ld, 0.06, 0.06), metal), 'LandingBeam',
      run + ld / 2, H - 0.05, -W / 2 + 0.04);
  }

  // перила
  if (o.railings) {
    for (const s of [-1, 1]) {
      const z = s * (W / 2 - 0.04);
      for (let i = 0; i <= steps; i += 2) {
        const x = Math.min(i, steps) * o.treadDepth;
        const y = Math.min(i, steps) * sh;
        add(group, new THREE.Mesh(box(0.035, o.railHeight, 0.035), metal), `RailPost_${s < 0 ? 'L' : 'R'}_${i}`,
          x, y + o.railHeight / 2, z);
      }
      add(group, new THREE.Mesh(tubeGeometry(stringerLen, 0.02, 'x', 10), metal), `Handrail_${s < 0 ? 'L' : 'R'}`,
        run / 2, H / 2 + o.railHeight, z, [0, 0, angle]);
      if (o.landing) {
        const ld = Math.max(0.6, o.landingDepth);
        add(group, new THREE.Mesh(tubeGeometry(ld, 0.02, 'x', 10), metal), `LandingRail_${s < 0 ? 'L' : 'R'}`,
          run + ld / 2, H + o.railHeight, z);
      }
    }
  }

  group.userData = { part: 'bld-stair', options: o, stats: partStats(group) };
  return group;
}

export const ELEVATOR_DEFAULTS = {
  storey: 3.0,       // высота шахты (пол → потолок), м
  width: 1.6,        // ширина кабины/шахты, м
  depth: 1.6,        // глубина кабины, м
  thickness: 0.08,   // толщина стенок шахты, м
  doors: true,       // двери на +X (в коридор)
  doorW: 0.9,
  doorH: 2.1,
  glass: false,      // стеклянные вставки-створки
  callPanel: true,   // панель вызова
  railings: true,    // ограждение проёма на этаже
  holeW: 1.8,        // проём в перекрытии (для справки/сверки)
  holeD: 1.8,
};

/** Лифтовая шахта на этаж: стенки, двери, панель вызова, ограждение проёма. */
export function createElevator(options = {}, materials) {
  const o = { ...ELEVATOR_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Elevator';

  const metal = materials.metal || materials.frame;
  const surf = materials.surface || materials.frame;
  const glass = materials.glass || surf;
  const H = o.storey;
  const W = Math.max(0.8, o.width);
  const D = Math.max(0.8, o.depth);
  const th = o.thickness;

  // три глухие стенки шахты (передняя — с дверьми)
  add(group, new THREE.Mesh(new THREE.BoxGeometry(W, H, th), surf), 'WallBack', W / 2, H / 2, D - th / 2);
  add(group, new THREE.Mesh(new THREE.BoxGeometry(th, H, D), surf), 'WallLeft', th / 2, H / 2, D / 2);
  add(group, new THREE.Mesh(new THREE.BoxGeometry(th, H, D), surf), 'WallRight', W - th / 2, H / 2, D / 2);
  // потолок кабины
  add(group, new THREE.Mesh(new THREE.BoxGeometry(W, th, D), metal), 'Ceiling', W / 2, H - th / 2, D / 2);
  // пол кабины (вровень с этажом)
  add(group, new THREE.Mesh(new THREE.BoxGeometry(W, th, D), metal), 'Floor', W / 2, -th / 2, D / 2);

  // передняя стенка с проёмом под двери
  const dw = Math.min(W - 2 * th, Math.max(0.6, o.doorW));
  const dh = Math.min(H - 0.2, Math.max(1.6, o.doorH));
  const dx0 = (W - dw) / 2;
  const frame = (w, h, x, y) => add(group, new THREE.Mesh(new THREE.BoxGeometry(w, h, th), metal), `Frame_${Math.round(x * 10)}_${Math.round(y * 10)}`, x, y, th / 2);
  frame(W, H - dh, W / 2, dh + (H - dh) / 2);          // над дверью
  frame(dx0, dh, dx0 / 2, dh / 2);                     // слева
  frame(W - (dx0 + dw), dh, dx0 + dw + (W - dx0 - dw) / 2, dh / 2);  // справа

  // створки дверей
  if (o.doors) {
    const leafMat = o.glass ? glass : metal;
    const lw = dw / 2 - 0.01;
    add(group, new THREE.Mesh(new THREE.BoxGeometry(lw, dh - 0.08, 0.04), leafMat), 'Leaf_L', dx0 + lw / 2, (dh - 0.08) / 2, th / 2 - 0.03);
    add(group, new THREE.Mesh(new THREE.BoxGeometry(lw, dh - 0.08, 0.04), leafMat), 'Leaf_R', dx0 + dw - lw / 2, (dh - 0.08) / 2, th / 2 - 0.03);
    add(group, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.9, 0.05), metal), 'Handle', dx0 + lw - 0.08, 1.0, th / 2 - 0.06);
  }

  // панель вызова
  if (o.callPanel) {
    add(group, new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.05), metal), 'CallPanel', W + 0.02, 1.15, 0.3);
  }

  // ограждение проёма на этаже (вокруг шахты по переднему краю)
  if (o.railings) {
    const rh = 0.95;
    add(group, new THREE.Mesh(new THREE.BoxGeometry(0.05, rh, 0.05), metal), 'Guard_L', -0.05, rh / 2, -0.05);
    add(group, new THREE.Mesh(new THREE.BoxGeometry(0.05, rh, 0.05), metal), 'Guard_R', W + 0.05, rh / 2, -0.05);
    add(group, new THREE.Mesh(tubeGeometry(0.9, 0.02, 'x', 8), metal), 'GuardRail', W / 2, rh, D + 0.05);
  }

  group.userData = { part: 'bld-elevator', options: o, stats: partStats(group) };
  return group;
}
