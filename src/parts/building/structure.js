// МОДУЛИ ЗДАНИЯ: колонна и мостки (catwalk) с лестницей.

import * as THREE from 'three';

import { partStats, add } from '../shared.js';
import { slab, pipe, rng } from './common.js';

export const COLUMN_MODULE_DEFAULTS = {
  shape: 'rect',     // rect | round
  size: 0.45,        // сторона / диаметр, м
  height: 3.0,       // высота, м
  base: true,        // база (утолщение)
  capital: true,     // капитель
  neonStripe: false, // неоновая полоса
  rust: true,        // подтёки/заклёпки
};

/** Колонна здания. */
export function createColumnModule(options = {}, materials) {
  const o = { ...COLUMN_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingColumn';

  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;

  // тело
  if (o.shape === 'round') {
    add(group, pipe(o.height, o.size / 2, 'y', surf, 2), 'Shaft', 0, o.height / 2, 0);
  } else {
    add(group, slab(o.size, o.height, o.size, surf, 2), 'Shaft', 0, o.height / 2, 0);
  }

  if (o.base) {
    add(group, slab(o.size * 1.35, 0.22, o.size * 1.35, surf, 2), 'Base', 0, 0.11, 0);
  }
  if (o.capital) {
    add(group, slab(o.size * 1.3, 0.18, o.size * 1.3, surf, 2), 'Capital', 0, o.height - 0.09, 0);
  }
  if (o.neonStripe) {
    add(group, slab(o.size * 1.02, 0.06, o.size * 1.02, materials.neon, 1), 'NeonStripe',
      0, o.height * 0.25, 0);
  }
  if (o.rust) {
    // заклёпки/стяжки
    for (let i = 0; i < 4; i++) {
      add(group, slab(o.size * 1.03, 0.04, 0.04, metal, 1), `Band_${i}`,
        0, o.height * (0.2 + i * 0.2), 0);
    }
  }

  group.userData = { part: 'bld-column', options: o, stats: partStats(group) };
  return group;
}

export const CATWALK_MODULE_DEFAULTS = {
  length: 4.0,       // длина мостка, м
  width: 1.1,        // ширина, м
  railings: true,    // перила
  railHeight: 1.05,
  ladder: true,      // лестница-стремянка вниз
  brackets: true,    // кронштейны к стене
  bracketStep: 1.5,
  seed: 3,
};

/** Мостки (catwalk) с настилом, перилами и стремянкой — very cyberpunk. */
export function createCatwalkModule(options = {}, materials) {
  const o = { ...CATWALK_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingCatwalk';

  const metal = materials.metal || materials.frame;
  const rand = rng(o.seed);

  // настил
  add(group, slab(o.length, 0.05, o.width, metal, 1.5), 'Deck', o.length / 2, 0, o.width / 2);

  // перила
  if (o.railings) {
    const posts = Math.max(2, Math.round(o.length / 1.1));
    for (let i = 0; i <= posts; i++) {
      const x = (o.length * i) / posts;
      add(group, pipe(o.railHeight, 0.022, 'y', metal, 1), `Post_${i}`, x, o.railHeight / 2, o.width - 0.05);
    }
    add(group, pipe(o.length, 0.025, 'x', metal, 1), 'Handrail', o.length / 2, o.railHeight, o.width - 0.05);
    add(group, pipe(o.length, 0.018, 'x', metal, 1), 'MidRail', o.length / 2, o.railHeight * 0.52, o.width - 0.05);
    // бортик
    add(group, slab(o.length, 0.12, 0.03, metal, 1), 'ToeBoard', o.length / 2, 0.06, 0.02);
  }

  // кронштейны к стене
  if (o.brackets) {
    const n = Math.max(1, Math.round(o.length / o.bracketStep));
    for (let i = 0; i < n; i++) {
      const x = (o.length * (i + 0.5)) / n;
      add(group, slab(0.07, 0.5, 0.07, metal, 1), `Bracket_${i}`, x, -0.3, o.width * 0.25, [0.6, 0, 0]);
      add(group, slab(0.07, 0.07, o.width * 0.7, metal, 1), `BracketArm_${i}`, x, -0.06, o.width * 0.35);
    }
  }

  // стремянка вниз
  if (o.ladder) {
    const ladderH = 2.6;
    const x = o.length * 0.75;
    for (const dz of [-0.22, 0.22]) {
      add(group, pipe(ladderH, 0.025, 'y', metal, 1), `LadderRail_${dz < 0 ? 'L' : 'R'}`,
        x, -ladderH / 2, o.width * 0.5 + dz);
    }
    for (let i = 0; i < 8; i++) {
      add(group, pipe(0.44, 0.018, 'x', metal, 1), `LadderRung_${i}`,
        x, -0.25 - i * (ladderH / 8), o.width * 0.5, [0, Math.PI / 2, 0]);
    }
  }

  // случайный мусор на настиле (ящик) — необязательно
  if (rand() < 0.35) {
    add(group, slab(0.5, 0.35, 0.4, metal, 1), 'Crate', o.length * 0.25, 0.2, o.width * 0.5);
  }

  group.userData = { part: 'bld-catwalk', options: o, stats: partStats(group) };
  return group;
}
