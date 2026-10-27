// МОДУЛИ ЗДАНИЯ: плита перекрытия, кровля, балкон.

import * as THREE from 'three';

import { partStats, add } from '../shared.js';
import { slab, pipe, floorSlab, rng } from './common.js';

export const FLOOR_MODULE_DEFAULTS = {
  width: 3.0,        // ширина плиты, м
  depth: 3.0,        // глубина, м
  thickness: 0.25,   // толщина плиты, м
  edge: 'parapet',   // none | parapet | grate
  parapet: 0.9,      // высота парапета, м
  beams: 3,          // число балок снизу
};

/** Плита перекрытия (пол этажа). */
export function createFloorModule(options = {}, materials) {
  const o = { ...FLOOR_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingFloor';
  const slabGroup = floorSlab(o, materials, { tile: 2, metalTile: 1 });
  group.add(slabGroup);
  group.userData = { part: 'bld-floor', options: o, stats: partStats(group) };
  return group;
}

export const ROOF_MODULE_DEFAULTS = {
  width: 3.0,
  depth: 3.0,
  parapet: 1.0,      // высота парапета, м
  deckThickness: 0.2,
  vents: 2,          // вентиляционные трубы на кровле
  antenna: true,     // антенна-мачта
  antennaHeight: 2.2,
  hatch: true,       // люк
  ac: true,          // кондиционер на кровле
};

/** Кровля: настил, парапет, вентиляция, антенна. */
export function createRoofModule(options = {}, materials) {
  const o = { ...ROOF_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingRoof';

  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;

  // настил
  add(group, slab(o.width, o.deckThickness, o.depth, surf, 2), 'Deck',
    o.width / 2, o.deckThickness / 2, o.depth / 2);

  // парапет
  const p = o.parapet;
  if (p > 0) {
    add(group, slab(o.width, p, 0.12, surf, 2), 'Parapet_F', o.width / 2, p / 2, 0.06);
    add(group, slab(o.width, p, 0.12, surf, 2), 'Parapet_B', o.width / 2, p / 2, o.depth - 0.06);
    add(group, slab(0.12, p, o.depth, surf, 2), 'Parapet_L', 0.06, p / 2, o.depth / 2);
    add(group, slab(0.12, p, o.depth, surf, 2), 'Parapet_R', o.width - 0.06, p / 2, o.depth / 2);
  }

  // вентиляционные трубы
  const vents = Math.max(0, Math.round(o.vents));
  for (let i = 0; i < vents; i++) {
    const x = o.width * ((i + 1) / (vents + 1));
    const z = o.depth * 0.35;
    add(group, pipe(0.8, 0.14, 'y', metal, 1), `Vent_${i}`, x, o.deckThickness + 0.4, z);
    add(group, pipe(0.26, 0.2, 'y', metal, 1), `VentCap_${i}`, x, o.deckThickness + 0.9, z);
  }

  // люк
  if (o.hatch) {
    add(group, slab(0.8, 0.5, 0.8, metal, 1), 'Hatch', o.width * 0.75, o.deckThickness + 0.25, o.depth * 0.7);
  }

  // блок кондиционера
  if (o.ac) {
    add(group, slab(0.9, 0.6, 0.5, metal, 1), 'AC', o.width * 0.25, o.deckThickness + 0.3, o.depth * 0.65);
  }

  // антенна
  if (o.antenna) {
    const h = o.antennaHeight;
    add(group, pipe(h, 0.04, 'y', metal, 1), 'Antenna', o.width * 0.15, o.deckThickness + h / 2, o.depth * 0.25);
    for (let i = 0; i < 3; i++) {
      add(group, slab(0.6, 0.03, 0.03, metal, 1), `AntennaArm_${i}`,
        o.width * 0.15, o.deckThickness + h * (0.55 + i * 0.15), o.depth * 0.25);
    }
  }

  group.userData = { part: 'bld-roof', options: o, stats: partStats(group) };
  return group;
}

export const BALCONY_MODULE_DEFAULTS = {
  width: 2.4,       // ширина балкона, м
  depth: 1.2,       // глубина, м
  thickness: 0.18,
  kind: 'open',     // open — открытый, covered — крытый (навес + стойки + боковые стекла)
  roofHeight: 2.35, // высота навеса от плиты балкона, м (для covered)
  glass: true,      // боковые стеклянные экраны (для covered)
  railings: true,   // ограждение
  railHeight: 1.05,
  brackets: true,   // консольные кронштейны
  grating: false,   // настил из решётки (иначе бетонная плита)
};

/** Балкон / козырёк: открытый или крытый (навес на стойках). */
export function createBalconyModule(options = {}, materials) {
  const o = { ...BALCONY_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingBalcony';

  const metal = materials.metal || materials.frame;
  const surf = materials.surface || materials.frame;

  // плита
  if (o.grating) {
    add(group, slab(o.width, o.thickness * 0.5, o.depth, metal, 1), 'Deck', o.width / 2, -o.thickness * 0.25, o.depth / 2);
  } else {
    add(group, slab(o.width, o.thickness, o.depth, surf, 2), 'Slab', o.width / 2, -o.thickness / 2, o.depth / 2);
  }

  // ограждение
  if (o.railings) {
    const posts = Math.max(2, Math.round(o.width / 0.9));
    for (let i = 0; i <= posts; i++) {
      const x = (o.width * i) / posts;
      add(group, pipe(o.railHeight, 0.022, 'y', metal, 1), `Post_${i}`, x, o.railHeight / 2, o.depth - 0.05);
    }
    add(group, pipe(o.width, 0.025, 'x', metal, 1), 'Handrail', o.width / 2, o.railHeight, o.depth - 0.05);
    add(group, pipe(o.width, 0.02, 'x', metal, 1), 'MidRail', o.width / 2, o.railHeight * 0.5, o.depth - 0.05);
  }

  // кронштейны
  if (o.brackets) {
    const n = Math.max(2, Math.round(o.width / 1.2));
    for (let i = 0; i < n; i++) {
      const x = (o.width * (i + 0.5)) / n;
      const g = slab(0.06, 0.5, 0.06, metal, 1);
      add(group, g, `Bracket_${i}`, x, -0.3, o.depth * 0.5, [0.5, 0, 0]);
    }
  }

  // крытый: навес на двух фасадных стойках + боковые стеклянные экраны
  if (o.kind === 'covered') {
    const H = Math.max(1.9, o.roofHeight);
    for (const sx of [0, 1]) {
      add(group, slab(0.08, H, 0.08, metal, 1), `CanopyPost_${sx}`,
        sx * o.width, H / 2, o.depth - 0.07);
      add(group, slab(0.14, 0.05, 0.14, metal, 1), `CanopyPostBase_${sx}`,
        sx * o.width, 0.025, o.depth - 0.07);
    }
    add(group, slab(o.width + 0.3, 0.1, o.depth + 0.24, surf, 2), 'Canopy',
      o.width / 2, H + 0.05, o.depth / 2);
    add(group, pipe(o.width, 0.035, 'x', metal, 1), 'CanopyBeam', o.width / 2, H - 0.07, o.depth - 0.07);
    if (o.glass) {
      const gl = materials.glass || materials.surface;
      for (const sx of [0, 1]) {
        const pane = slab(0.03, H - 0.14, o.depth - 0.08, gl, 1);
        pane.castShadow = false;
        pane.receiveShadow = false;
        add(group, pane, `SideGlass_${sx}`,
          sx ? o.width - 0.02 : 0.02, (H - 0.14) / 2, o.depth / 2 - 0.02);
      }
    }
  }

  group.userData = { part: 'bld-balcony', options: o, stats: partStats(group) };
  return group;
}
