// СБОРНЫЙ КАРКАС ЗДАНИЯ: подвесной потолок, каркасная перегородка и
// двутавровая балка. Модули «строительного набора» — ставятся вместе с
// плитами перекрытия (bld-floor), колоннами (bld-column) и стенами (bld-wall).
//
// Разделочный потолок: Т-сетка, панели, световые панели, вентрешётка, подвесы.
// Перегородка: направляющие, стойки, обшивка, дверной проём с рамой.
// Балка: двутавр с торцевыми пластинами и болтами, ось вдоль X, центр сечения в y 0.

import * as THREE from 'three';

import { partStats, add, chamferGeometry } from '../shared.js';
import { slab, pipe, slabHoleRects, buildFlatSlabBody } from './common.js';

/* ------------------------------------------------------------ потолок -- */

export const CEILING_DEFAULTS = {
  width: 4.0,          // ширина комнаты, м
  depth: 4.0,          // глубина комнаты, м
  height: 3.0,         // высота потолка от пола, м (вровень с этажом)
  thickness: 0.08,     // толщина плоской плиты потолка, м
  style: 'flat',       // flat (плоский гладкий потолок) | grid (подвесной с Т-сеткой)
  clip: null,          // контур обрезки [[x,z],...] в локальных осях (заливка комнаты)
  clipHoles: null,     // полигональные отверстия [[[x,z],...], ...] (авто-проёмы)
  holesAuto: null,     // авто-проёмы [{x,z,w,d,kind,poly?}]
  hole: 'none',        // none | stair | elevator — ручной проём
  holeW: 1.2,
  holeD: 1.2,
  holeX: 0.3,
  holeZ: 0.3,
  // параметры подвесного режима (style === 'grid')
  cell: 1.2,           // шаг ячейки сетки, м
  lightStyle: 'row',   // раскладка света: row (ряд по центру) | lines (линии) | scatter (вразброс)
  lightSpacing: 2,     // шаг линий света в ячейках (для lightStyle=lines)
  lightEvery: 0,       // легаси: световая панель каждые N ячеек вразброс (0 — выкл → lightStyle)
  vents: 0,            // вентрешёток
  hangers: false,      // подвесы к перекрытию
  seed: 4,
};

/**
 * Потолок помещения: по умолчанию плоская гладкая плита без сетки и «шахматки»,
 * с поддержкой произвольного контура (clip) и проёмов под лестницы/лифты.
 * При style='grid' — подвесной кассетный потолок с Т-сеткой.
 * Origin — левый передний угол комнаты на уровне пола; верх потолка на высоте height.
 * @param {{surface?, metal?, neon?}} materials
 */
export function createCeilingModule(options = {}, materials) {
  const o = { ...CEILING_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'CeilingModule';

  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;
  const neon = materials.neon;
  const W = Math.max(0.6, o.width);
  const D = Math.max(0.6, o.depth);
  const H = o.height;
  const th = Math.max(0.03, o.thickness ?? 0.08);
  const holeRects = slabHoleRects(o);
  const clipped = Array.isArray(o.clip) && o.clip.length >= 3;

  // Плоский потолок (по умолчанию, а также всегда для полигональной заливки clip):
  // один чистый гладкий лист без Т-сетки, ячеек и «шахматки».
  if (o.style !== 'grid' || clipped) {
    buildFlatSlabBody(group, {
      width: W, depth: D, thickness: th, clip: o.clip, liftY: H, name: 'CeilingSlab',
    }, holeRects, surf, 2);
    group.userData = { part: 'bld-ceiling', options: o, stats: partStats(group) };
    return group;
  }

  // ---- подвесной режим (style === 'grid') ----
  const cell = Math.min(W, Math.max(0.4, o.cell));
  const nx = Math.max(1, Math.round(W / cell));
  const nz = Math.max(1, Math.round(D / cell));
  const cw = W / nx;
  const cd = D / nz;
  const gridY = H - 0.05;          // уровень направляющих
  const panelY = H - 0.09;         // уровень панелей (ниже сетки)
  const overHole = (cx, cz) => holeRects.some((r) => cx > r.x - 0.05 && cx < r.x + r.w + 0.05 && cz > r.z - 0.05 && cz < r.z + r.d + 0.05);

  // ---- Т-сетка: линии по X и по Z ----
  for (let i = 0; i <= nx; i++) {
    const x = i * cw - (i === nx ? 0.016 : 0);
    if (!holeRects.length) {
      add(group, slab(0.032, 0.045, D, metal, 1), `GridX_${i}`, x, gridY, D / 2);
    } else {
      for (let j = 0; j < nz; j++) {
        const cz = (j + 0.5) * cd;
        if (overHole(x, cz)) continue;
        add(group, slab(0.032, 0.045, cd, metal, 1), `GridX_${i}_${j}`, x, gridY, cz);
      }
    }
  }
  for (let j = 0; j <= nz; j++) {
    const z = j * cd - (j === nz ? 0.016 : 0);
    if (!holeRects.length) {
      add(group, slab(W, 0.032, 0.045, metal, 1), `GridZ_${j}`, W / 2, gridY, z);
    } else {
      for (let i = 0; i < nx; i++) {
        const cx = (i + 0.5) * cw;
        if (overHole(cx, z)) continue;
        add(group, slab(cw, 0.032, 0.045, metal, 1), `GridZ_${j}_${i}`, cx, gridY, z);
      }
    }
  }

  // ---- ячейки: панель / свет / вентрешётка ----
  let ventLeft = Math.max(0, Math.round(o.vents));
  const lightEvery = Math.max(0, Math.round(o.lightEvery));
  const lightStyle = lightEvery > 0 ? 'scatter' : (o.lightStyle || 'row');
  const lightSpacing = Math.max(1, Math.round(o.lightSpacing || 2));
  const rowJ = Math.floor(nz / 2);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const cx = (i + 0.5) * cw;
      const cz = (j + 0.5) * cd;
      if (overHole(cx, cz)) continue;
      const tag = `${i}_${j}`;
      const isLight = !!neon && (
        lightStyle === 'row' ? j === rowJ
          : lightStyle === 'lines' ? j % lightSpacing === 0
            : (lightEvery > 0 && (i + j) % lightEvery === 0));

      if (isLight && lightStyle === 'row') {
        const pane = slab(cw * 0.98, 0.02, cd * 0.82, neon, 1);
        pane.castShadow = false;
        add(group, pane, `LightPane_${tag}`, cx, panelY, cz);
      } else if (isLight) {
        const pane = slab(cw * 0.9, 0.02, cd * 0.9, neon, 1);
        pane.castShadow = false;
        add(group, pane, `LightPane_${tag}`, cx, panelY, cz);
      } else if (ventLeft > 0 && j === nz - 1 && i >= nx - ventLeft) {
        ventLeft--;
        add(group, slab(cw * 0.86, 0.03, cd * 0.8, metal, 1), `VentFrame_${tag}`, cx, panelY + 0.01, cz);
        const slats = 4;
        for (let s = 0; s < slats; s++) {
          add(group, slab(cw * 0.74, 0.014, 0.05, metal, 1), `VentSlat_${tag}_${s}`,
            cx, panelY + 0.035, cz - cd * 0.3 + s * (cd * 0.6) / (slats - 1));
        }
      } else {
        const p = slab(cw - 0.028, 0.02, cd - 0.028, surf, 1.5);
        p.castShadow = false;
        add(group, p, `Panel_${tag}`, cx, panelY, cz);
      }
    }
  }

  // ---- подвесы ----
  if (o.hangers) {
    for (let i = 1; i < nx; i++) {
      for (let j = 1; j < nz; j++) {
        const x = i * cw, z = j * cd;
        if (overHole(x, z)) continue;
        add(group, pipe(0.3, 0.014, 'y', metal, 1.5), `Hanger_${i}_${j}`,
          x, gridY + 0.12, z);
      }
    }
  }

  group.userData = { part: 'bld-ceiling', options: o, stats: partStats(group) };
  return group;
}

/* --------------------------------------------------------- перегородка -- */

export const PARTITION_DEFAULTS = {
  width: 4.0,          // длина перегородки, м
  height: 2.7,         // высота, м
  thickness: 0.09,     // толщина обшивки, м
  bay: 0.62,           // шаг стоек, м
  door: true,          // дверной проём
  doorW: 0.95,         // ширина проёма, м
  skirting: true,      // плинтус
  panelMode: 'sheets', // sheets — детали обшивки
};

/**
 * Каркасная перегородка: нижняя/верхняя направляющие, стойки через bay,
 * обшивка по отсекам, дверной проём с металлической рамой (проём остаются
 * открытым — как во всех модулях). Origin — левый передний угол на полу,
 * фронт смотрит в +Z, длина в +X.
 * @param {{surface?, metal?, neon?}} materials
 */
export function createPartitionModule(options = {}, materials) {
  const o = { ...PARTITION_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'PartitionModule';

  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;
  const neon = materials.neon;
  const W = Math.max(0.8, o.width);
  const H = Math.max(2.0, o.height);
  const T = Math.max(0.05, o.thickness);
  const bay = Math.min(W / 2, Math.max(0.35, o.bay));
  const dw = o.door ? Math.min(o.doorW, W - 0.8) : 0;
  const dx = o.door ? Math.min(W - dw - 0.25, Math.max(0.25, W / 2 - dw / 2)) : 0;

  // направляющие: низ и верх
  add(group, slab(W, 0.045, T + 0.03, metal, 1), 'Track_Bottom', W / 2, 0.0225, 0);
  add(group, slab(W, 0.045, T + 0.03, metal, 1), 'Track_Top', W / 2, H - 0.0225, 0);

  // стойки: по краям, по краям проёма и шагом bay
  const posts = [0.015, W - 0.015];
  if (o.door) {
    posts.push(dx, dx + dw);
  }
  for (let x = bay; x < W - bay / 3; x += bay) {
    if (o.door && x > dx - 0.1 && x < dx + dw + 0.1) continue;   // проём
    posts.push(x);
  }
  posts.sort((a, b) => a - b);
  let prev = -1;
  for (let i = 0; i < posts.length; i++) {
    if (prev >= 0 && posts[i] - prev < 0.12) continue;           // слипшиеся стойки
    prev = posts[i];
    add(group, slab(0.05, H - 0.1, T + 0.01, metal, 1), `Stud_${i}`, posts[i], H / 2, 0);
  }

  // обшивка по отсекам (пропуская проём)
  for (let i = 0; i < posts.length - 1; i++) {
    const x0 = posts[i], x1 = posts[i + 1];
    const seg = x1 - x0;
    if (seg < 0.14) continue;
    const mid = (x0 + x1) / 2;
    const doorSeg = o.door && x0 >= dx - 0.001 && x1 <= dx + dw + 0.001;
    if (doorSeg) continue;
    add(group, slab(seg - 0.06, H - 0.14, T, surf, 1.5), `Sheet_${i}`, mid, H / 2, 0);
  }

  // дверная рама + неон над проёмом
  if (o.door) {
    for (const s of [-1, 1]) {
      add(group, slab(0.09, H * 0.82, T + 0.05, metal, 1), `DoorPost_${s > 0 ? 'R' : 'L'}`,
        dx + dw / 2 + s * 0.045, H * 0.41, 0);
    }
    add(group, slab(dw + 0.18, 0.09, T + 0.05, metal, 1), 'DoorLintel', dx + dw / 2, H * 0.835, 0);
    if (neon) {
      const n = slab(dw * 0.7, 0.04, 0.03, neon, 1);
      n.castShadow = false;
      add(group, n, 'DoorNeon', dx + dw / 2, H * 0.9, 0);
    }
  }

  // плинтус с обеих сторон
  if (o.skirting) {
    for (const s of [-1, 1]) {
      add(group, slab(W, 0.12, 0.03, surf, 1.5), `Skirting_${s > 0 ? 'F' : 'B'}`, W / 2, 0.06, s * (T / 2 + 0.02));
    }
  }

  group.userData = { part: 'bld-partition', options: o, stats: partStats(group) };
  return group;
}

/* --------------------------------------------------------------- балка -- */

export const BEAM_DEFAULTS = {
  length: 4.0,         // длина балки, м
  height: 0.26,        // высота сечения (полка до полки), м
  flange: 0.15,        // ширина полки, м
  web: 0.02,           // толщина стенки, м
  endPlates: true,     // торцевые пластины с болтами
};

/**
 * Двутавровая балка: две полки, стенка, торцевые пластины и болты.
 * Origin — левый торец, ось вдоль +X, центр сечения в y 0 (крепится к
 * колоннам и перекрытиям на любой высоте).
 * @param {{metal?}} materials
 */
export function createBeamModule(options = {}, materials) {
  const o = { ...BEAM_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BeamModule';

  const metal = materials.metal || materials.frame;
  const L = Math.max(0.6, o.length);
  const H = Math.max(0.1, o.height);
  const F = Math.min(H, Math.max(0.06, o.flange));
  const WT = Math.max(0.012, o.web);

  // полки и стенка
  add(group, new THREE.Mesh(chamferGeometry(L, F, F * 0.75, 0.01), metal), 'Chord_Bottom', L / 2, -H / 2 + F / 2, 0);
  add(group, new THREE.Mesh(chamferGeometry(L, F, F * 0.75, 0.01), metal), 'Chord_Top', L / 2, H / 2 - F / 2, 0);
  add(group, new THREE.Mesh(chamferGeometry(L - F * 0.6, H - F * 2, WT, 0.006), metal), 'Web', L / 2, 0, 0);

  // ребра жёсткости через ~1.5 м
  const ribs = Math.max(1, Math.round(L / 1.5));
  for (let i = 1; i < ribs; i++) {
    const x = (L * i) / ribs;
    add(group, new THREE.Mesh(chamferGeometry(0.03, H - F * 2, F * 0.6, 0.006), metal), `Rib_${i}`, x, 0, 0);
  }

  // торцевые пластины с болтами
  if (o.endPlates) {
    for (const s of [-1, 1]) {
      const x = s < 0 ? 0 : L;
      add(group, new THREE.Mesh(chamferGeometry(0.022, H + 0.06, F + 0.06, 0.008), metal),
        `EndPlate_${s > 0 ? 'R' : 'L'}`, x, 0, 0);
      for (const dy of [-1, 1]) {
        for (const dz of [-1, 1]) {
          const bolt = pipe(0.05, 0.026, 'x', metal, 1.5);
          add(group, bolt, `Bolt_${s > 0 ? 'R' : 'L'}_${dy}_${dz}`,
            x + s * 0.012, dy * (H / 2 - F / 2), dz * (F / 2));
        }
      }
    }
  }

  group.userData = { part: 'bld-beam', options: o, stats: partStats(group) };
  return group;
}
