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
  endNode: 'flange',   // торец: flange — фланцы с болтами, header — торцевая плита (стык под 90°), none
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

  // ---- торцевые узлы: фланцы с болтами / плита-коллектор ----
  if ((o.endNode || 'flange') !== 'none') {
    const L = o.length;
    for (let i = 0; i < big; i++) {
      const y = o.height - (i % 2) * (D * 1.3);
      const z = z0 + i * D * 1.25;
      const r = D / 2;
      add(group, pipe(0.07, r * 1.16, 'x', metal, 1), `EndFlange_${i}`, L - 0.035, y, z);
      for (const [dy, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        add(group, pipe(0.075, 0.02, 'x', metal, 1), `EndBolt_${i}_${dy}_${dz}`,
          L - 0.035, y + dy * r * 0.82, z + dz * r * 0.82);
      }
    }
    for (let i = 0; i < small; i++) {
      const y = 0.45 + (i % 2) * (o.smallDiameter * 1.4);
      const z = 0.08 + i * (o.smallDiameter * 1.3);
      add(group, pipe(0.05, o.smallDiameter * 0.62, 'x', metal, 1),
        `EndFlangeS_${i}`, L - 0.025, y, z);
    }

    // плита-коллектор: все трубы упираются в неё — торец годится под стык 90°
    if (o.endNode === 'header') {
      const yTop = o.height + D * 0.5 + 0.2;
      const yBot = 0.2;
      const zTop = backZ + 0.12;
      const zBot = -0.08;
      add(group, slab(0.07, yTop - yBot, zTop - zBot, metal, 1),
        'EndPlate', L + 0.035, (yTop + yBot) / 2, (zTop + zBot) / 2);
      [zBot + 0.16, zTop - 0.16].forEach((z, k) => {
        add(group, slab(0.2, 0.08, 0.08, metal, 1), `EndPlateRib_${k}`, L + 0.17, yTop - 0.12, z);
      });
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

/* --------------------------------------------------------- ВЕНТШАХТА -- */

export const VENT_SHAFT_DEFAULTS = {
  width: 0.9,          // сторона шахты по X, м
  depth: 0.7,          // сторона по Z, м
  height: 4.5,         // высота, м
  shape: 'rect',       // rect — прямоугольная | round — круглая
  grilles: 3,          // решёток по высоте
  cap: true,           // зонт-дефлектор сверху
  base: true,          // опорная рама с анкерами
  bands: true,         // бандажи-хомуты
  brackets: 0,         // кронштейны к стене, шт.
  neon: false,         // неоновая полоса
};

/** Вентиляционная шахта/стояк: ствол, решётки, зонт, опорная рама. */
export function createVentShaft(options = {}, materials) {
  const o = { ...VENT_SHAFT_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'VentShaft';

  const metal = materials.metal || materials.frame;
  const dark = materials.plastic || materials.poly || metal;
  const W = Math.max(0.3, o.width);
  const D = Math.max(0.3, o.depth);
  const H = Math.max(1, o.height);

  // ствол
  if (o.shape === 'round') {
    const r = Math.min(W, D) / 2;
    add(group, pipe(H, r, 'y', metal, 1), 'Shaft', 0, H / 2, 0);
    if (o.bands) {
      const nb = Math.max(2, Math.round(H / 1.2));
      for (let i = 0; i < nb; i++) {
        add(group, pipe(0.05, r * 1.06, 'y', metal, 1), `Band_${i}`, 0, (H * (i + 0.5)) / nb, 0);
      }
    }
  } else {
    add(group, slab(W, H, D, metal, 1), 'Shaft', 0, H / 2, 0);
    if (o.bands) {
      const nb = Math.max(2, Math.round(H / 1.2));
      for (let i = 0; i < nb; i++) {
        add(group, slab(W + 0.04, 0.06, D + 0.04, metal, 1), `Band_${i}`, 0, (H * (i + 0.5)) / nb, 0);
      }
    }
  }

  // решётки: утопленная панель + горизонтальные ламели
  const ng = Math.max(0, Math.round(o.grilles));
  for (let i = 0; i < ng; i++) {
    const y = H * ((i + 0.75) / (ng + 0.5));
    const gw = W * 0.72, gh = Math.min(0.7, H / (ng + 1.5));
    add(group, slab(gw, gh, 0.03, dark, 1), `Grille_${i}`, 0, y, D / 2 + 0.015);
    const rows = Math.max(3, Math.round(gh / 0.08));
    for (let k = 0; k < rows; k++) {
      add(group, slab(gw * 0.94, 0.025, 0.02, metal, 1), `GrilleSlat_${i}_${k}`,
        0, y - gh / 2 + (gh * (k + 0.5)) / rows, D / 2 + 0.035);
    }
  }

  // опорная рама с анкерами
  if (o.base) {
    add(group, slab(W + 0.3, 0.14, D + 0.3, metal, 1), 'Base', 0, 0.07, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        add(group, pipe(0.03, 0.016, 'y', metal, 1), `BaseBolt_${sx}_${sz}`,
          sx * (W / 2 + 0.09), 0.16, sz * (D / 2 + 0.09));
      }
    }
  }

  // зонт-дефлектор
  if (o.cap) {
    add(group, slab(W + 0.34, 0.07, D + 0.34, metal, 1), 'Cap', 0, H + 0.22, 0);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.06, Math.min(W, D) * 0.42, 0.22, 10), metal);
    add(group, cone, 'CapCone', 0, H + 0.36, 0);
    for (const sx of [-1, 1]) {
      add(group, slab(0.05, 0.2, 0.05, metal, 1), `CapPost_${sx}`, sx * (W / 2 - 0.04), H + 0.1, 0);
    }
  }

  // кронштейны к стене
  const nb = Math.max(0, Math.round(o.brackets || 0));
  for (let i = 0; i < nb; i++) {
    add(group, slab(0.08, 0.08, 0.5, metal, 1), `Bracket_${i}`,
      0, H * ((i + 0.7) / (nb + 0.4)), -D / 2 - 0.22);
  }

  // неон
  if (o.neon && materials.neon) {
    add(group, slab(0.04, H * 0.8, 0.04, materials.neon, 1), 'NeonStrip', W / 2 + 0.02, H * 0.42, D / 2 + 0.02);
  }

  group.userData = { part: 'bld-vent-shaft', options: o, stats: partStats(group) };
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
