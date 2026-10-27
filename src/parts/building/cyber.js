// CYBERPUNK-МОДУЛИ: угловые трубы, провода по стене, полимерная стена,
// технологические панели. Origin строительных партий — точка крепления на стене.

import * as THREE from 'three';

import { partStats, add } from '../shared.js';
import { slab, pipe, rng } from './common.js';

/* --------------------------------------------------- угловая труба -- */

export const PIPE_CORNER_DEFAULTS = {
  height: 3.0,       // высота стояка, м
  diameter: 0.12,    // диаметр, м
  offset: 0.16,      // отступ от каждого из угловых стен, м
  clamps: 3,         // пар хомутов (к обеим стенам)
  jog: 0.5,          // горизонтальный отвод у верха, м (0 — без отвода)
  insulated: false,  // кожух с бандажами
  valve: false,      // вентиль с маховиком
};

/** Труба, идущая по углу здания: стояк, хомуты на обе стены, отвод. */
export function createPipeCorner(options = {}, materials) {
  const o = { ...PIPE_CORNER_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingPipeCorner';

  const metal = materials.metal || materials.frame;
  const r = Math.max(0.02, o.diameter / 2);
  const H = Math.max(0.4, o.height);
  const off = Math.max(r + 0.03, o.offset);
  const core = o.insulated ? r * 1.32 : r;

  // стояк в углу
  add(group, pipe(H, core, 'y', metal, 1), 'Riser', off, H / 2, off);

  // кожух с бандажами
  if (o.insulated) {
    const bands = Math.max(2, Math.round(H / 0.7));
    for (let b = 0; b <= bands; b++) {
      const y = Math.min(H - 0.03, Math.max(0.03, (H * b) / bands));
      add(group, pipe(0.035, core * 1.06, 'y', metal, 1), `Band_${b}`, off, y, off);
    }
  }

  // хомуты: кольцо + два плеча к стенам (стена A — XY, стена B — YZ)
  const clamps = Math.max(1, Math.round(o.clamps));
  for (let c = 0; c < clamps; c++) {
    const y = (H * (c + 0.5)) / clamps;
    add(group, pipe(0.05, core * 1.16, 'y', metal, 1), `ClampRing_${c}`, off, y, off);
    add(group, slab(0.035, 0.035, off + core + 0.02, metal, 1), `ClampArmA_${c}`, off, y, (off + core) / 2);
    add(group, slab(off + core + 0.02, 0.035, 0.035, metal, 1), `ClampArmB_${c}`, (off + core) / 2, y, off);
  }

  // отвод у верха: локоть + горизонтальное плечо вдоль стены A
  if (o.jog > 0.05) {
    add(group, new THREE.Mesh(new THREE.SphereGeometry(core * 1.12, 10, 8), metal), 'JogElbow', off, H, off);
    const jl = Math.min(o.jog, 2.5);
    add(group, pipe(jl, core, 'x', metal, 1), 'JogRun', off + jl / 2, H, off);
    add(group, pipe(0.06, core * 1.18, 'x', metal, 1), 'JogCap', off + jl, H, off);
    add(group, slab(0.035, 0.035, off + core + 0.02, metal, 1), 'JogBracket', off + jl * 0.5, H, (off + core) / 2);
  }

  // вентиль с маховиком на середине стояка
  if (o.valve) {
    const y = H * 0.55;
    add(group, slab(0.14, 0.2, 0.14, metal, 1), 'ValveBody', off, y, off);
    add(group, pipe(0.11, 0.015, 'z', metal, 1), 'ValveStem', off, y, off + core + 0.05);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 6, 16), metal);
    wheel.rotation.y = Math.PI / 2;
    add(group, wheel, 'ValveWheel', off, y, off + core + 0.1);
  }

  group.userData = { part: 'bld-pipe-corner', options: o, stats: partStats(group) };
  return group;
}

/* ------------------------------------------------ провода по стене -- */

export const WIRE_RUN_DEFAULTS = {
  count: 4,          // проводов
  length: 3.0,       // длина участка, м
  seg: 1.0,          // шаг креплений, м
  sag: 0.05,         // провис между креплениями, м
  radius: 0.011,
  layout: 'straight', // straight | corner (поворот на вторую стену)
  insulators: true,  // изоляторы у креплений
  conduit: false,    // кабель-канал под проводами
  seed: 7,
};

/**
 * Провода, идущие по стене с креплениями и лёгким провисом.
 * corner — участок поворачивает на 90° на примыкающую стену.
 */
export function createWireRun(options = {}, materials) {
  const o = { ...WIRE_RUN_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingWireRun';

  const metal = materials.metal || materials.frame;
  const rand = rng(o.seed);
  const n = Math.max(1, Math.round(o.count));
  const L = Math.max(0.4, o.length);
  const step = Math.max(0.25, o.seg);
  const off = 0.05;         // вынос от стены
  const corner = o.layout === 'corner';
  // доля длины на стене A (остальное — на стене B после поворота)
  const turnAt = corner ? L * 0.55 : L;
  const bends = Math.max(1, Math.round(turnAt / step));

  for (let i = 0; i < n; i++) {
    const y = 0.35 + i * 0.055;
    const pts = [];
    for (let k = 0; k <= bends + (corner ? 8 : 0); k++) {
      const t = k / (bends + (corner ? 8 : 0));
      let x, z;
      if (t <= 0.55 || !corner) {
        // стена A: вдоль X с провисом между креплениями
        x = t * L;
        z = off;
        const segT = (x % step) / step;
        pts.push(new THREE.Vector3(x, y - Math.sin(segT * Math.PI) * o.sag * (0.8 + rand() * 0.4), z));
      } else {
        // дуга поворота и стена B: вдоль Z
        const u = (t - 0.55) / 0.45;
        const arc = 0.12;
        if (u * (L - turnAt) < arc) {
          const a = (u * (L - turnAt)) / arc;
          x = turnAt + Math.sin(a * Math.PI / 2) * arc - arc;
          z = off + (1 - Math.cos(a * Math.PI / 2)) * arc;
        } else {
          x = turnAt - arc + 0.0;
          z = off + arc + (u * (L - turnAt) - arc);
        }
        pts.push(new THREE.Vector3(x, y - o.sag * 0.5, z));
      }
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, 48, Math.max(0.005, o.radius), 6, false);
    const m = new THREE.Mesh(g, metal);
    m.name = `Wire_${i}`;
    m.castShadow = true;
    group.add(m);
  }

  // крепления: изоляторы на стыках сегментов (и кабель-канал опционально)
  if (o.insulators) {
    const mounts = [];
    for (let s = 0; s <= bends; s++) mounts.push(Math.min(turnAt, s * step));
    if (corner) mounts.push(turnAt, L);
    let mi = 0;
    for (const mx of mounts) {
      for (let i = 0; i < n; i++) {
        const y = 0.35 + i * 0.055;
        const nearCorner = corner && Math.abs(mx - turnAt) < 0.01;
        // у поворота крепления на обеих стенах
        add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.05, 8), metal),
          `Insulator_${mi}_${i}`, mx, y, nearCorner ? off * 0.6 : off);
        if (nearCorner) {
          add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.05, 8), metal),
            `InsulatorCorner_${mi}_${i}`, off * 0.6, y, mx - turnAt + off);
        }
      }
      mi++;
    }
  }

  if (o.conduit) {
    const ch = slab(L, 0.05, 0.02, metal, 1);
    add(group, ch, 'Conduit', L / 2, 0.2, off * 0.5);
  }

  group.userData = { part: 'bld-wire-run', options: o, stats: partStats(group) };
  return group;
}

/* --------------------------------------------- полимерная стена -- */

export const POLY_WALL_DEFAULTS = {
  width: 3.0,        // ширина стены, м
  height: 3.0,       // высота, м
  cols: 3,           // панелей по ширине
  rows: 3,           // панелей по высоте
  frameSize: 0.05,   // сечение рамки, м
  neon: 2,           // светящихся вставок
  seed: 5,
};

/** Стена-обшивка из полимерных панелей: рамки, неоновые вставки. */
export function createPolyWall(options = {}, materials) {
  const o = { ...POLY_WALL_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingPolyWall';

  const poly = materials.poly || materials.surface;
  const metal = materials.metal || materials.frame;
  const neon = materials.neon || metal;
  const W = Math.max(0.5, o.width);
  const H = Math.max(0.5, o.height);
  const cols = Math.max(1, Math.round(o.cols));
  const rows = Math.max(1, Math.round(o.rows));
  const s = o.frameSize;
  const rand = rng(o.seed);

  const cellW = W / cols;
  const cellH = H / rows;
  const inset = Math.min(cellW, cellH) * 0.06;

  // светящиеся ячейки: детерминированный выбор по seed
  const glowSet = new Set();
  const want = Math.min(o.neon, cols * rows);
  while (glowSet.size < want) glowSet.add(Math.floor(rand() * cols * rows));

  let idx = 0;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const x0 = cx * cellW;
      const y0 = cy * cellH;
      const px = x0 + cellW / 2;
      const py = y0 + cellH / 2;
      const glow = glowSet.has(idx);
      idx++;

      if (glow) {
        // светящаяся панель: неоновая плашка за полупрозрачным листом
        add(group, slab(cellW - inset * 2, cellH - inset * 2, 0.012, neon, 1),
          `Glow_${cx}_${cy}`, px, py, 0.012);
        add(group, slab(cellW - inset * 2, cellH - inset * 2, 0.01, poly, 1.5),
          `GlowCover_${cx}_${cy}`, px, py, 0.022);
      } else {
        add(group, slab(cellW - inset * 2, cellH - inset * 2, o.thickness ?? 0.012, poly, 1.5),
          `Panel_${cx}_${cy}`, px, py, 0);
      }

      // рамка ячейки
      add(group, slab(cellW, s, s, metal, 1), `FrameH_${cx}_${cy}_b`, px, y0 + s / 2, s / 2);
      add(group, slab(cellW, s, s, metal, 1), `FrameH_${cx}_${cy}_t`, px, y0 + cellH - s / 2, s / 2);
      add(group, slab(s, cellH - s * 2, s, metal, 1), `FrameV_${cx}_${cy}_l`, x0 + s / 2, py, s / 2);
      add(group, slab(s, cellH - s * 2, s, metal, 1), `FrameV_${cx}_${cy}_r`, x0 + cellW - s / 2, py, s / 2);
    }
  }

  group.userData = { part: 'bld-poly-wall', options: o, stats: partStats(group) };
  return group;
}

/* --------------------------------------- технологические панели -- */

export const PANEL_VENTS_DEFAULTS = {
  width: 2.0,        // ширина блока панелей, м
  height: 1.6,       // высота, м
  rows: 2,           // рядов вентиляционных решёток
  slats: 7,          // жалюзи в решётке
  hatches: 2,        // лючков
  neonStrip: true,   // неоновая полоса-предупреждение
  seed: 3,
};

/** Блок технологических панелей: решётки с жалюзи, лючки, неоновая полоса. */
export function createPanelVents(options = {}, materials) {
  const o = { ...PANEL_VENTS_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingPanelVents';

  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;
  const neon = materials.neon || metal;
  const W = Math.max(0.5, o.width);
  const H = Math.max(0.5, o.height);
  const rows = Math.max(1, Math.round(o.rows));
  const slats = Math.max(3, Math.round(o.slats));
  const rand = rng(o.seed);

  // базовая плита-обшивка
  add(group, slab(W, H, 0.04, surf, 1.5), 'Backing', W / 2, H / 2, 0);

  // решётки: ряды с жалюзи, разной ширины
  const rowH = H / rows;
  for (let ry = 0; ry < rows; ry++) {
    const cy = ry * rowH + rowH / 2;
    // рамка решётки
    const gw = W * (0.55 + rand() * 0.3);
    const gx = rand() * (W - gw);
    const gh = rowH * 0.62;
    add(group, slab(gw, gh, 0.05, metal, 1), `VentFrame_${ry}`, gx + gw / 2, cy, 0.045);
    // жалюзи: планки под углом
    for (let sI = 0; sI < slats; sI++) {
      const ly = cy - gh / 2 + 0.03 + ((gh - 0.06) * sI) / (slats - 1);
      add(group, slab(gw - 0.04, 0.02, 0.075, metal, 1),
        `Slat_${ry}_${sI}`, gx + gw / 2, ly, 0.05, [0.6, 0, 0]);
    }
  }

  // лючки с болтами по углам
  const hatches = Math.max(0, Math.round(o.hatches));
  for (let hIdx = 0; hIdx < hatches; hIdx++) {
    const hs = 0.16 + rand() * 0.06;
    const hx = 0.2 + rand() * (W - hs - 0.4);
    const hy = H - 0.25 - rand() * (H - hs - 0.4);
    add(group, slab(hs, hs, 0.025, metal, 1), `Hatch_${hIdx}`, hx + hs / 2, hy + hs / 2, 0.052);
    for (const [bx, by] of [[0.02, 0.02], [hs - 0.02, 0.02], [0.02, hs - 0.02], [hs - 0.02, hs - 0.02]]) {
      add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.012, 6), metal),
        `HatchBolt_${hIdx}`, hx + bx, hy + by, 0.068).rotation.x = Math.PI / 2;
    }
  }

  // неоновая полоса-предупреждение понизу
  if (o.neonStrip) {
    add(group, slab(W * 0.92, 0.035, 0.02, neon, 1), 'NeonStrip', W / 2, 0.07, 0.03);
  }

  group.userData = { part: 'bld-panel-vents', options: o, stats: partStats(group) };
  return group;
}
