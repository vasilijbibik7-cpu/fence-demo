// МОДУЛЬ «ЗДАНИЕ» — сборка модулей в целый киберпанк-дом.
//
// Собирает: стены с окнами по этажам, плиты перекрытий, кровлю с вентиляцией
// и антенной, а также навесные детали (кондиционеры, трубы, неон, мостки, балконы).
// Всё на модульной сетке 3×3 м, поэтому стены/плиты можно вынимать по одной.

import * as THREE from 'three';

import { partStats, add } from '../shared.js';
import { slab, pipe, wallSurface, floorSlab, neonSign, hvacUnit, pipeRun, rng } from './common.js';
import { createResidentialFloor } from './apartments.js';

export const TOWER_MODULE_DEFAULTS = {
  floors: 6,          // число этажей
  bays: 2,            // число пролётов по фасаду
  bayWidth: 3.0,      // ширина пролёта, м
  depth: 4.5,          // глубина здания, м
  floorHeight: 3.0,   // высота этажа, м
  wallThickness: 0.25,
  litChance: 0.5,     // доля светящихся окон
  seed: 11,
  neonSigns: 2,       // число неоновых вывесок
  acUnits: 3,         // кондиционеры
  pipeRuns: 2,        // пучки труб
  catwalks: 1,        // мостки
  balconies: 2,       // балконы
  roofVents: 3,
  antenna: true,
  columns: true,      // угловые колонны
  floorSlabs: true,   // плиты перекрытий
  apartments: true,   // квартиры внутри этажей
  merge: true,        // слить меши по материалу (меньше объектов и draw call)
};

/**
 * @param {{surface?, metal?, glass?, neon?}} materials
 */
export function createTowerModule(options = {}, materials) {
  const o = { ...TOWER_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingTower';

  const rand = rng(o.seed);
  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;
  const W = o.bays * o.bayWidth;
  const D = o.depth;
  const H = o.floors * o.floorHeight;
  const t = o.wallThickness;

  /* ------------------------------------------------------------ стены -- */
  const wallParams = (width) => ({
    width,
    height: o.floorHeight,
    thickness: t,
    cols: Math.max(1, Math.round(width / 1.5)),
    rows: 1,
    sill: 0.9,
    topMargin: 0.45,
    marginX: 0.3,
    gapX: 0.5,
    gapY: 0.5,
  });

  for (let f = 0; f < o.floors; f++) {
    const y = f * o.floorHeight;

    // фасад (пролёты по X)
    for (let b = 0; b < o.bays; b++) {
      const { group: wall } = wallSurface(wallParams(o.bayWidth), materials, {
        litWindows: () => rand() < o.litChance, tile: 2,
      });
      wall.position.set(b * o.bayWidth, y, 0);
      group.add(wall);
    }

    // боковые стены (в глубину): панель растёт от левого края, поэтому
    // левую поворачиваем на -90° (тянется в +Z), правую на +90° (тянется в -Z)
    for (const side of [0, 1]) {
      const { group: wall } = wallSurface(wallParams(D), materials, {
        litWindows: () => rand() < o.litChance * 0.6, tile: 2,
      });
      if (side === 0) {
        wall.rotation.y = -Math.PI / 2;
        wall.position.set(0, y, 0);
      } else {
        wall.rotation.y = Math.PI / 2;
        wall.position.set(W, y, D);
      }
      group.add(wall);
    }

    // задняя стена (развёрнута, чтобы смотреть наружу)
    if (o.bays > 1) {
      const { group: wall } = wallSurface({ ...wallParams(W), cols: o.bays }, materials, {
        litWindows: () => rand() < o.litChance * 0.4, tile: 2,
      });
      wall.position.set(W, y, D);
      wall.rotation.y = Math.PI;
      group.add(wall);
    }

    // плита перекрытия
    if (o.floorSlabs && f < o.floors) {
      const s = floorSlab({
        width: W, depth: D, thickness: 0.25, edge: 'none', beams: 0,
      }, materials, { tile: 2, metalTile: 1 });
      s.position.set(0, y + o.floorHeight - 0.25, 0);
      group.add(s);
    }

    // квартиры внутри этажа
    if (o.apartments) {
      const band = D - 1.5;          // полоса под квартиры, коридор 1 м сзади
      if (band >= 2.4) {
        const rf = createResidentialFloor({
          width: W - 0.6, depth: band, height: o.floorHeight - 0.5,
          seed: o.seed * 11 + f * 3 + 7,
          mix: f % 3 === 2 ? 'service' : 'living',
          maxRooms: 2,
        }, materials);
        rf.name = `Residential_${f}`;
        rf.position.set(0.3, y, 0.15);
        group.add(rf);
      }
    }
  }

  /* --------------------------------------------------------- угловые колонны -- */
  if (o.columns) {
    for (const [cx, cz] of [[0, 0], [W, 0], [0, D], [W, D]]) {
      const col = slab(0.45, H, 0.45, surf, 2);
      add(group, col, `Column_${cx > 0 ? 'R' : 'L'}${cz > 0 ? 'B' : 'F'}`, cx, H / 2, cz);
    }
  }

  /* ------------------------------------------------------------- кровля -- */
  const roofY = H;
  add(group, slab(W, 0.2, D, surf, 2), 'RoofDeck', W / 2, roofY + 0.1, D / 2);
  // парапет
  add(group, slab(W, 0.9, 0.14, surf, 2), 'Parapet_F', W / 2, roofY + 0.55, 0.07);
  add(group, slab(W, 0.9, 0.14, surf, 2), 'Parapet_B', W / 2, roofY + 0.55, D - 0.07);
  add(group, slab(0.14, 0.9, D, surf, 2), 'Parapet_L', 0.07, roofY + 0.55, D / 2);
  add(group, slab(0.14, 0.9, D, surf, 2), 'Parapet_R', W - 0.07, roofY + 0.55, D / 2);

  for (let i = 0; i < o.roofVents; i++) {
    const x = W * ((i + 1) / (o.roofVents + 1));
    add(group, pipe(0.9, 0.15, 'y', metal, 1), `Vent_${i}`, x, roofY + 0.65, D * 0.4);
    add(group, pipe(0.25, 0.22, 'y', metal, 1), `VentCap_${i}`, x, roofY + 1.2, D * 0.4);
  }
  if (o.antenna) {
    add(group, pipe(3.0, 0.05, 'y', metal, 1), 'Antenna', W * 0.2, roofY + 1.7, D * 0.3);
    for (let i = 0; i < 3; i++) {
      add(group, slab(0.7, 0.03, 0.03, metal, 1), `AntennaArm_${i}`,
        W * 0.2, roofY + 2.2 + i * 0.4, D * 0.3);
    }
  }

  /* ------------------------------------------------------------- детали -- */
  // неоновые вывески на фасаде
  for (let i = 0; i < o.neonSigns; i++) {
    const floor = 1 + Math.floor(rand() * Math.max(1, o.floors - 1));
    const x = 0.4 + rand() * Math.max(0.1, W - 1.6);
    const sign = neonSign({ length: 1.2 + rand() * 1.2, radius: 0.04, shape: 'tube' },
      materials, { metalTile: 1 });
    sign.position.set(x, floor * o.floorHeight + 2.1, -0.08);
    sign.rotation.y = Math.PI;
    group.add(sign);
  }

  // кондиционеры
  for (let i = 0; i < o.acUnits; i++) {
    const floor = Math.floor(rand() * o.floors);
    const x = 0.5 + rand() * Math.max(0.1, W - 1.4);
    const unit = hvacUnit({ width: 0.85, height: 0.55, depth: 0.35, fins: 5 },
      materials, { metalTile: 1 });
    unit.position.set(x, floor * o.floorHeight + 1.6, -0.36);
    unit.rotation.y = Math.PI;
    group.add(unit);
  }

  // пучки труб по углам
  for (let i = 0; i < o.pipeRuns; i++) {
    const x = i % 2 === 0 ? W - 0.25 : 0.25;
    const z = i % 2 === 0 ? 0.25 : D - 0.25;
    const run = pipeRun({
      count: 3, diameter: 0.14, spacing: 0.24, length: H * 0.9, clamps: 4, x: 0,
    }, materials, { metalTile: 1 });
    run.position.set(x, 0, z);
    group.add(run);
  }

  // мостки
  for (let i = 0; i < o.catwalks; i++) {
    const floor = 1 + Math.floor(rand() * Math.max(1, o.floors - 2));
    const cw = new THREE.Group();
    cw.name = 'Catwalk';
    const metalDeck = slab(3.2, 0.05, 1.0, metal, 1.5);
    add(cw, metalDeck, 'Deck', 1.6, 0, 0.5);
    for (let p = 0; p <= 3; p++) {
      add(cw, pipe(1.0, 0.022, 'y', metal, 1), `Post_${p}`, (3.2 * p) / 3, 0.5, 0.95);
    }
    add(cw, pipe(3.2, 0.025, 'x', metal, 1), 'Handrail', 1.6, 1.0, 0.95);
    cw.position.set(0, floor * o.floorHeight + 0.2, -0.9);
    group.add(cw);
  }

  // балконы
  for (let i = 0; i < o.balconies; i++) {
    const floor = Math.floor(rand() * o.floors);
    const x = rand() * Math.max(0.1, W - 2.2);
    const b = new THREE.Group();
    b.name = 'Balcony';
    add(b, slab(2.0, 0.16, 1.1, surf, 2), 'Slab', 1.0, -0.08, 0.55);
    for (let p = 0; p <= 2; p++) {
      add(b, pipe(1.0, 0.022, 'y', metal, 1), `Post_${p}`, (2.0 * p) / 2, 0.5, 1.05);
    }
    add(b, pipe(2.0, 0.025, 'x', metal, 1), 'Handrail', 1.0, 1.0, 1.05);
    b.position.set(x, floor * o.floorHeight + 0.1, -1.0);
    group.add(b);
  }

  group.userData = { part: 'bld-tower', options: o, stats: partStats(group) };
  return group;
}
