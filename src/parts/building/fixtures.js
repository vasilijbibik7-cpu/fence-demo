// МОДУЛИ ЗДАНИЯ: неоновая вывеска, кондиционер, трубы по стене.

import * as THREE from 'three';

import { partStats } from '../shared.js';
import { neonSign, hvacUnit, pipeRun } from './common.js';

export const NEON_MODULE_DEFAULTS = {
  shape: 'tube',     // tube | box | ring
  length: 1.8,       // длина трубки, м
  radius: 0.035,     // радиус трубки, м
  backing: true,     // подложка (короб)
  brackets: true,    // кронштейны к стене
};

/** Неоновая вывеска (трубка + подложка). */
export function createNeonModule(options = {}, materials) {
  const o = { ...NEON_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingNeon';
  const sign = neonSign(o, materials, { metalTile: 1 });
  group.add(sign);
  group.userData = { part: 'bld-neon', options: o, stats: partStats(group) };
  return group;
}

export const HVAC_MODULE_DEFAULTS = {
  width: 0.9,
  height: 0.6,
  depth: 0.35,
  fins: 6,
  fan: true,
  drain: true,
};

/** Кондиционер / вентиляционный блок на стене. */
export function createHvacModule(options = {}, materials) {
  const o = { ...HVAC_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingHVAC';
  const unit = hvacUnit(o, materials, { metalTile: 1 });
  group.add(unit);
  group.userData = { part: 'bld-hvac', options: o, stats: partStats(group) };
  return group;
}

export const PIPE_MODULE_DEFAULTS = {
  count: 4,          // число труб
  diameter: 0.12,    // диаметр, м
  spacing: 0.22,     // шаг, м
  length: 3.0,       // длина, м
  clamps: 3,         // хомуты
  fatPipe: true,     // одна толстая труба (канализация)
  x: 0.2,            // отступ от стены
  style: 'vertical', // vertical | vent | manifold | insulated
  flanges: false,    // фланцы на стыках
  valves: false,     // вентиль с колесом
};

/** Пучок труб и кабель-каналов на стене. */
export function createPipeModule(options = {}, materials) {
  const o = { ...PIPE_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingPipes';
  const run = pipeRun(o, materials, { metalTile: 1 });
  group.add(run);
  group.userData = { part: 'bld-pipes', options: o, stats: partStats(group) };
  return group;
}
