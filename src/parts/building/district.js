// МОДУЛЬ «КВАРТАЛ» — композиция из нескольких зданий, улиц и уличных пропов.
//
// Генерирует: сетку домов (башни разной этажности) с переулками, тротуары,
// фонари, висящие кабели между домами, мусорные баки, торговый автомат и вывески.
// Всё на seed — один и тот же квартал собирается одинаково.

import * as THREE from 'three';

import { partStats, add } from '../shared.js';
import { slab, pipe, rng } from './common.js';
import { createTowerModule } from './tower.js';
import { createVending, createBin, createCable, createLamp } from './props.js';

export const DISTRICT_DEFAULTS = {
  blocks: 2,          // домов в ряду
  blockWidth: 6.0,    // ширина дома, м
  blockDepth: 6.0,    // глубина дома, м
  alley: 3.0,         // ширина переулка между домами, м
  floorsMin: 3,
  floorsMax: 9,
  streetWidth: 9.0,   // ширина улицы перед кварталом, м
  lamps: 3,
  cables: 2,
  bins: 2,
  vending: true,
  seed: 17,
  litChance: 55,
  merge: true,        // слить меши по материалу (меньше объектов и draw call)
};

/**
 * @param {{surface?, metal?, glass?, neon?, poly?, plastic?}} materials
 */
export function createDistrict(options = {}, materials) {
  const o = { ...DISTRICT_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'District';

  const rand = rng(o.seed);
  const metal = materials.metal || materials.frame;
  const surf = materials.surface || materials.frame;

  const totalW = o.blocks * o.blockWidth + (o.blocks - 1) * o.alley;
  const D = o.blockDepth;

  /* ------------------------------------------------------------- дома -- */
  for (let i = 0; i < o.blocks; i++) {
    const floors = o.floorsMin + Math.floor(rand() * (o.floorsMax - o.floorsMin + 1));
    const tower = createTowerModule({
      floors,
      bays: 1,
      bayWidth: o.blockWidth,
      depth: o.blockDepth,
      floorHeight: 3.0,
      litChance: o.litChance / 100,
      neonSigns: rand() < 0.7 ? 1 : 0,
      acUnits: 1 + Math.floor(rand() * 3),
      pipeRuns: 1,
      catwalks: rand() < 0.5 ? 1 : 0,
      balconies: Math.floor(rand() * 3),
      antenna: rand() < 0.6,
      columns: false,
      seed: o.seed + i * 13,
    }, materials);
    tower.position.set(i * (o.blockWidth + o.alley), 0, 0);
    group.add(tower);
  }

  /* ------------------------------------------------------------ улица -- */
  // фасады домов смотрят в -Z, поэтому улица — перед ними (отрицательный Z)
  const asphalt = materials.asphalt || surf;
  const roadZ = -o.streetWidth / 2;
  const road = slab(totalW + 6, 0.05, o.streetWidth, asphalt, 4);
  add(group, road, 'Road', (totalW + 6) / 2 - 3, 0.025, roadZ);
  // тротуар перед домами
  const walk = slab(totalW + 6, 0.16, 2.0, surf, 2);
  add(group, walk, 'Sidewalk', (totalW + 6) / 2 - 3, 0.08, -1.0);

  /* ----------------------------------------------------------- фонари -- */
  const lamps = Math.max(0, Math.round(o.lamps));
  const lampStyles = ['neon', 'street', 'ring', 'flood', 'globe'];
  for (let i = 0; i < lamps; i++) {
    const x = (totalW * (i + 0.5)) / lamps;
    const style = lampStyles[Math.floor(rand() * lampStyles.length)];
    const lamp = createLamp({ height: 4.2 + rand(), arm: 0.9, double: rand() < 0.4, style }, materials);
    lamp.position.set(x, 0.16, -1.6);
    group.add(lamp);
  }

  /* ----------------------------------------------------------- кабели -- */
  const cables = Math.max(0, Math.round(o.cables));
  for (let i = 0; i < cables; i++) {
    const x = rand() * Math.max(0.5, totalW - 6);
    const cable = createCable({
      count: 3, span: 5 + rand() * 3, sag: 0.5 + rand() * 0.6,
      drop: 3.4 + rand() * 1.6, seed: o.seed + i * 7,
    }, materials);
    cable.position.set(x, 0, -0.3);
    group.add(cable);
  }

  /* -------------------------------------------------------------- баки -- */
  const bins = Math.max(0, Math.round(o.bins));
  for (let i = 0; i < bins; i++) {
    const bin = createBin({ shape: rand() < 0.5 ? 'square' : 'round', seed: o.seed + i }, materials);
    bin.position.set(0.8 + rand() * Math.max(0.5, totalW - 2), 0.16, -1.3);
    bin.rotation.y = rand() * 3;
    group.add(bin);
  }

  /* ------------------------------------------------------------ автомат -- */
  if (o.vending) {
    const vend = createVending({ body: 'plastic', seed: o.seed + 3 }, materials);
    vend.position.set(totalW - 1.4, 0.16, -0.75);
    group.add(vend);
  }

  /* --------------------------------------------------- вывески на домах -- */
  for (let i = 0; i < o.blocks; i++) {
    if (rand() < 0.55) continue;
    const x = i * (o.blockWidth + o.alley) + o.blockWidth * 0.5;
    const y = 2.6 + rand() * 3.5;
    const sign = slab(1.4 + rand(), 0.5, 0.06, metal, 1);
    add(group, sign, `Sign_${i}`, x, y, -0.06);
    const tube = pipe(1.1, 0.035, 'x', materials.neon, 1);
    add(group, tube, `SignNeon_${i}`, x, y, -0.11);
  }

  group.userData = { part: 'bld-district', options: o, stats: partStats(group) };
  return group;
}
