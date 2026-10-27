// ИНЖЕНЕРНЫЕ МОДУЛИ: эстакада труб, массив кондиционеров, крышный чиллер.
//
// Трубы — от тонких трасс до магистральных (диаметр 0.05…1.2 м), с фланцами,
// вентилями и опорами. Кондиционеры — от сплит-блока на стене до промышленного
// чиллера на крыше.

import * as THREE from 'three';

import { partStats, add, place } from '../shared.js';
import { slab, pipe } from './common.js';

/* ------------------------------------------------------- ЭСТАКАДА ТРУБ -- */

export const PIPE_RACK_DEFAULTS = {
  length: 8.0,         // длина эстакады, м
  height: 2.6,         // высота до большой трубы, м
  bigPipes: 2,         // число магистральных труб
  bigDiameter: 0.6,    // диаметр магистральных, м
  smallPipes: 4,       // число мелких трасс
  smallDiameter: 0.12, // диаметр мелких, м
  flanges: true,       // фланцы на магистралях
  valves: true,        // вентили
  insulation: false,   // теплоизоляция (кожух с бандажами)
  supports: 3,         // число опор
  brackets: true,      // кронштейны к стене
  crossPipes: 0,       // поперечные трубы на втором ярусе
  ladder: false,       // лестница обслуживания
};

/** Эстакада труб: магистрали, трассы, фланцы, вентили, опоры, второй ярус. */
export function createPipeRack(options = {}, materials) {
  const o = { ...PIPE_RACK_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'PipeRack';

  const metal = materials.metal || materials.frame;
  const big = Math.max(0, Math.round(o.bigPipes));
  const small = Math.max(0, Math.round(o.smallPipes));
  const cross = Math.max(0, Math.round(o.crossPipes ?? 0));
  const D = o.bigDiameter;
  const z0 = 0.15;
  const pipeSpan = big > 1 ? (big - 1) * D * 1.25 : 0;
  const rackW = pipeSpan + D + 0.3;
  const saddleZ = z0 + pipeSpan / 2;
  const postH = Math.max(0.5, o.height - D / 2 - 0.08);

  // ---- магистральные трубы ----
  for (let i = 0; i < big; i++) {
    const y = o.height - (i % 2) * (D * 1.3);
    const z = z0 + i * D * 1.25;
    const r = D / 2;

    if (o.insulation) {
      const ro = r * 1.18;
      add(group, pipe(o.length, ro, 'x', metal, 1), `BigPipe_${i}`, o.length / 2, y, z);
      const n = Math.max(2, Math.round(o.length / 0.9));
      for (let b = 0; b <= n; b++) {
        add(group, pipe(0.05, ro * 1.06, 'x', metal, 1),
          `InsBand_${i}_${b}`, (o.length * b) / n, y, z);
      }
    } else {
      add(group, pipe(o.length, r, 'x', metal, 1), `BigPipe_${i}`, o.length / 2, y, z);
    }

    // фланцы
    if (o.flanges) {
      const n = Math.max(2, Math.round(o.length / 2.4));
      for (let f = 0; f <= n; f++) {
        add(group, pipe(0.06, r * (o.insulation ? 1.3 : 1.12), 'x', metal, 1),
          `Flange_${i}_${f}`, (o.length * f) / n, y, z);
      }
    }

    // вентиль (корпус, шпиндель, маховик)
    if (o.valves && i === 0) {
      const vx = o.length * 0.35;
      add(group, pipe(0.24, 0.035, 'y', metal, 1), 'ValveStem', vx, y + r + 0.1, z);
      add(group, slab(0.28, 0.34, 0.34, metal, 1), 'Valve', vx, y + r + 0.3, z);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 6, 14), metal);
      add(group, wheel, 'ValveWheel', vx, y + r + 0.5, z, [Math.PI / 2, 0, 0]);
    }
  }

  // ---- мелкие трассы ----
  for (let i = 0; i < small; i++) {
    const y = 0.45 + (i % 2) * (o.smallDiameter * 1.4);
    const z = 0.08 + i * (o.smallDiameter * 1.3);
    add(group, pipe(o.length, o.smallDiameter / 2, 'x', metal, 1), `SmallPipe_${i}`, o.length / 2, y, z);
  }

  // ---- опоры: две стойки + раскос + седловые балки ----
  const supports = Math.max(1, Math.round(o.supports));
  const backZ = saddleZ + rackW / 2 - 0.03;
  for (let s = 0; s < supports; s++) {
    const x = (o.length * (s + 0.5)) / supports;
    add(group, slab(0.1, postH, 0.1, metal, 1), `Support_${s}`, x, postH / 2, 0.02);
    add(group, slab(0.1, postH, 0.1, metal, 1), `SupportBack_${s}`, x, postH / 2, backZ);

    // раскос в плоскости рамы
    const dl = Math.hypot(postH - 0.3, backZ - 0.08);
    const diag = pipe(dl, 0.028, 'z', metal, 1);
    add(group, diag, `SupportBrace_${s}`);
    place(diag, [x, 0.18, backZ - 0.02], [x, postH - 0.12, 0.06]);

    // балки под магистралями
    for (let i = 0; i < big; i++) {
      const y = o.height - (i % 2) * (D * 1.3);
      add(group, slab(0.12, 0.1, rackW, metal, 1),
        `Saddle_${s}_${i}`, x, y - D / 2 - 0.05, saddleZ);
    }
  }

  // ---- второй ярус: поперечные трубы ----
  if (cross > 0) {
    const cy = o.height + D * 0.5 + 0.75;
    const len = rackW + 0.5;
    for (let i = 0; i < cross; i++) {
      const x = (o.length * (i + 1)) / (cross + 1);
      add(group, pipe(len, 0.075, 'z', metal, 1), `CrossPipe_${i}`, x, cy, saddleZ);
      for (const dz of [-1, 1]) {
        const zz = saddleZ + dz * (len / 2 - 0.25);
        const by = o.height - D / 2;
        add(group, pipe(cy - by, 0.035, 'y', metal, 1),
          `CrossPost_${i}_${dz}`, x, (cy + by) / 2, zz);
      }
    }
  }

  // ---- лестница обслуживания ----
  if (o.ladder) {
    const lx = (o.length * 0.5) / supports;
    const lh = o.height + D * 0.5 + 0.6;
    const zl = -0.42;
    for (const sx of [-1, 1]) {
      add(group, pipe(lh, 0.02, 'y', metal, 1), `LadderRail_${sx}`, lx + sx * 0.22, lh / 2, zl);
    }
    const rungs = Math.max(3, Math.round(lh / 0.3));
    for (let k = 1; k < rungs; k++) {
      add(group, pipe(0.44, 0.012, 'x', metal, 1), `LadderRung_${k}`, lx, (lh * k) / rungs, zl);
    }
  }

  // ---- кронштейны к стене ----
  if (o.brackets) {
    const n = Math.max(2, Math.round(o.length / 2.5));
    for (let b = 0; b < n; b++) {
      const x = (o.length * (b + 0.5)) / n;
      add(group, slab(0.08, 0.08, 0.7, metal, 1), `Bracket_${b}`, x, o.height - 0.15, -0.3);
    }
  }

  group.userData = { part: 'bld-pipe-rack', options: o, stats: partStats(group) };
  return group;
}

/* --------------------------------------------------- МАССИВ КОНДИЦИОНЕРОВ -- */

export const AC_ARRAY_DEFAULTS = {
  units: 4,            // число блоков в ряду
  unitWidth: 0.85,     // ширина блока, м
  unitHeight: 0.6,
  unitDepth: 0.35,
  spacing: 0.15,       // зазор между блоками
  frame: true,         // общая рама-каркас
  duct: true,          // воздуховод, собирающий поток
  cage: true,          // защитная решётка спереди
  brackets: true,      // кронштейны крепления к стене
  drop: 0.0,           // на сколько опустить ряд относительно origin
};

/** Ряд кондиционеров (сплит-блоки) на общей раме с воздуховодом. */
export function createAcArray(options = {}, materials) {
  const o = { ...AC_ARRAY_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'AcArray';

  const metal = materials.metal || materials.frame;
  const units = Math.max(1, Math.round(o.units));
  const step = o.unitWidth + o.spacing;
  const totalW = units * step - o.spacing;

  for (let i = 0; i < units; i++) {
    const x = i * step + o.unitWidth / 2;
    const body = slab(o.unitWidth, o.unitHeight, o.unitDepth, metal, 1);
    add(group, body, `Unit_${i}`, x, o.drop + o.unitHeight / 2, o.unitDepth / 2);

    // рёбра
    for (let f = 0; f < 5; f++) {
      const fin = slab(o.unitWidth * 0.9, 0.025, 0.02, metal, 1);
      add(group, fin, `Fin_${i}_${f}`, x, o.drop + o.unitHeight * (0.25 + f * 0.13), o.unitDepth + 0.01);
    }
    // вентилятор
    const ring = new THREE.Mesh(new THREE.TorusGeometry(o.unitHeight * 0.28, 0.02, 6, 14), metal);
    add(group, ring, `Fan_${i}`, x, o.drop + o.unitHeight / 2, o.unitDepth + 0.02, [0, 0, 0]);

    // кронштейн
    if (o.brackets) {
      const br = slab(0.06, 0.06, 0.2, metal, 1);
      add(group, br, `Bracket_${i}`, x, o.drop + o.unitHeight * 0.2, -0.1);
    }
  }

  // общая рама
  if (o.frame) {
    add(group, slab(totalW, 0.06, 0.06, metal, 1), 'Frame_Top',
      totalW / 2, o.drop + o.unitHeight + 0.04, 0.05);
    add(group, slab(totalW, 0.06, 0.06, metal, 1), 'Frame_Bottom',
      totalW / 2, o.drop + 0.02, 0.05);
  }

  // воздуховод
  if (o.duct) {
    add(group, slab(totalW * 0.9, 0.22, 0.22, metal, 1), 'Duct',
      totalW / 2, o.drop + o.unitHeight + 0.22, 0.1);
  }

  // защитная решётка
  if (o.cage) {
    for (let i = 0; i <= units * 4; i++) {
      const x = (totalW * i) / (units * 4);
      const bar = pipe(o.unitHeight + 0.1, 0.012, 'y', metal, 1);
      add(group, bar, `CageBar_${i}`, x, o.drop + o.unitHeight / 2, o.unitDepth + 0.06);
    }
  }

  group.userData = { part: 'bld-ac-array', options: o, stats: partStats(group) };
  return group;
}

/* --------------------------------------------------------- КРЫШНЫЙ ЧИЛЛЕР -- */

export const CHILLER_DEFAULTS = {
  width: 3.2,          // ширина корпуса, м
  height: 1.5,
  depth: 1.8,
  fans: 3,             // число вентиляторов сверху
  fanRadius: 0.45,
  pipes: 2,            // число магистральных труб (вход/выход)
  pipeDiameter: 0.3,
  grille: true,        // боковые решётки
  legs: true,          // опорные фундаменты
  ladder: true,        // лесенка для обслуживания
};

/** Промышленный чиллер на крыше: корпус, вентиляторы, трубы, решётки, лесенка. */
export function createChiller(options = {}, materials) {
  const o = { ...CHILLER_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Chiller';

  const metal = materials.metal || materials.frame;
  const surf = materials.surface || materials.frame;

  // корпус
  add(group, slab(o.width, o.height, o.depth, metal, 1), 'Body', o.width / 2, o.height / 2, o.depth / 2);

  // вентиляторы сверху
  const fans = Math.max(0, Math.round(o.fans));
  for (let i = 0; i < fans; i++) {
    const x = (o.width * (i + 0.5)) / fans;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(o.fanRadius, 0.05, 8, 20), metal);
    add(group, ring, `FanRing_${i}`, x, o.height + 0.05, o.depth / 2, [Math.PI / 2, 0, 0]);
    const blades = new THREE.Mesh(new THREE.CircleGeometry(o.fanRadius * 0.95, 14), metal);
    add(group, blades, `FanBlades_${i}`, x, o.height + 0.04, o.depth / 2, [Math.PI / 2, 0, 0]);
    // решётка поверх вентилятора
    for (let b = 0; b < 4; b++) {
      const bar = slab(o.fanRadius * 2, 0.02, 0.02, metal, 1);
      add(group, bar, `FanBar_${i}_${b}`, x, o.height + 0.1, o.depth / 2, [0, 0, (b * Math.PI) / 4]);
    }
  }

  // боковые решётки
  if (o.grille) {
    for (let i = 0; i < 8; i++) {
      const fin = slab(o.width * 0.9, 0.04, 0.02, metal, 1);
      add(group, fin, `Grille_${i}`, o.width / 2, 0.25 + i * (o.height - 0.5) / 8, -o.depth / 2 - 0.01);
    }
  }

  // магистральные трубы
  const pipes = Math.max(0, Math.round(o.pipes));
  for (let i = 0; i < pipes; i++) {
    const p = pipe(o.height * 0.9, o.pipeDiameter / 2, 'y', metal, 1);
    add(group, p, `Pipe_${i}`, o.width + 0.25 + i * (o.pipeDiameter * 1.4), o.height * 0.45, o.depth * 0.3);
  }

  // опоры
  if (o.legs) {
    for (const [lx, lz] of [[0.15, 0.15], [o.width - 0.15, 0.15], [0.15, o.depth - 0.15], [o.width - 0.15, o.depth - 0.15]]) {
      add(group, slab(0.18, 0.25, 0.18, surf, 2), `Leg_${lx > 1 ? 'R' : 'L'}${lz > 1 ? 'B' : 'F'}`,
        lx, -0.125, lz);
    }
  }

  // лесенка для обслуживания
  if (o.ladder) {
    for (const dz of [-0.18, 0.18]) {
      add(group, pipe(o.height, 0.02, 'y', metal, 1), `LadderRail_${dz < 0 ? 'L' : 'R'}`,
        o.width + 0.6, o.height / 2, o.depth * 0.8 + dz);
    }
    for (let i = 0; i < 6; i++) {
      add(group, pipe(0.36, 0.015, 'x', metal, 1), `LadderRung_${i}`,
        o.width + 0.6, 0.2 + i * (o.height / 6), o.depth * 0.8, [0, Math.PI / 2, 0]);
    }
  }

  group.userData = { part: 'bld-chiller', options: o, stats: partStats(group) };
  return group;
}
