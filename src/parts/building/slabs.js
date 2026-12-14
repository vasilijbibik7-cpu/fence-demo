// МОДУЛИ ЗДАНИЯ: плита перекрытия, кровля, балкон.

import * as THREE from 'three';

import { partStats, add } from '../shared.js';
import { slab, pipe, floorSlab, slabHoleRects, extrudedSlabGeometry } from './common.js';

export const FLOOR_MODULE_DEFAULTS = {
  width: 3.0,        // ширина плиты, м
  depth: 3.0,        // глубина, м
  thickness: 0.12,   // толщина плиты, м — плоский пол, боковая грань не читается бортом
  edge: 'none',      // none (плоский пол) | parapet | grate
  parapet: 0.9,      // высота парапета, м
  beams: 0,          // число балок снизу (0 — совсем плоский пол)
  clip: null,        // контур обрезки плиты [[x,z],...] в локальных осях (заливка комнаты)
  clipHoles: null,   // отверстия в клипованной плите [[[x,z],...], ...] (авто-проёмы)
  holesAuto: null,   // авто-проёмы [{x,z,w,d,kind}] — может быть несколько (лестница+шахта)
  hole: 'none',      // none | stair | elevator — проём в перекрытии
  holeW: 1.2,        // ширина проёма, м
  holeD: 1.2,        // глубина проёма, м
  holeX: 0.3,        // отступ проёма от левого края, м
  holeZ: 0.3,        // отступ проёма от переднего края, м
  holeRail: false,   // ограждение вокруг проёма
  holeRailH: 0.9,    // высота ограждения, м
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
  clip: null,        // контур обрезки настила [[x,z],...] в локальных осях (заливка комнаты)
  clipHoles: null,   // отверстия в клипованном настиле [[[x,z],...], ...] (авто-проёмы)
  holesAuto: null,   // авто-проёмы [{x,z,w,d,kind}] — может быть несколько (лестница+шахта)
  hole: 'none',      // none | stair | elevator — проём в кровле
  holeW: 1.2,
  holeD: 1.2,
  holeX: 0.3,
  holeZ: 0.3,
};

/** Кровля: настил, парапет, вентиляция, антенна. */
export function createRoofModule(options = {}, materials) {
  const o = { ...ROOF_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingRoof';

  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;

  // проёмы в кровле (под лестницу/лифт): один — настил полосами, несколько — экструзией;
  // клипованный настил (заливка комнаты) — экструзия по контуру с отверстиями
  const holeRects = slabHoleRects(o);
  const clipped = Array.isArray(o.clip) && o.clip.length >= 3;
  const hole = holeRects.length === 1 ? holeRects[0] : null;
  const overHole = (cx, cz) => holeRects.some((r) => cx > r.x - 0.15 && cx < r.x + r.w + 0.15 && cz > r.z - 0.15 && cz < r.z + r.d + 0.15);
  const dt = o.deckThickness;
  if (clipped) {
    const m = new THREE.Mesh(extrudedSlabGeometry(o.width, o.depth, dt, holeRects, 2, o.clip, dt), surf);
    m.name = 'Deck';
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  } else if (hole) {
    const x0 = hole.x, z0 = hole.z, x1 = hole.x + hole.w, z1 = hole.z + hole.d;
    const band = (bw, bd, bx, bz) => {
      if (bw <= 0.01 || bd <= 0.01) return;
      add(group, slab(bw, dt, bd, surf, 2), `Deck_${Math.round(bx * 10)}_${Math.round(bz * 10)}`, bx + bw / 2, dt / 2, bz + bd / 2);
    };
    band(o.width, z0, 0, 0);
    band(o.width, o.depth - z1, 0, z1);
    band(x0, hole.d, 0, z0);
    band(o.width - x1, hole.d, x1, z0);
  } else if (holeRects.length > 1) {
    const m = new THREE.Mesh(extrudedSlabGeometry(o.width, o.depth, dt, holeRects, 2, null, dt), surf);
    m.name = 'Deck';
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  } else {
    add(group, slab(o.width, o.deckThickness, o.depth, surf, 2), 'Deck',
      o.width / 2, o.deckThickness / 2, o.depth / 2);
  }

  // парапет (вокруг проёма не строим; у клипованных кусков кровли парапета нет)
  const p = o.parapet;
  if (p > 0 && !holeRects.length && !clipped) {
    add(group, slab(o.width, p, 0.12, surf, 2), 'Parapet_F', o.width / 2, p / 2, 0.06);
    add(group, slab(o.width, p, 0.12, surf, 2), 'Parapet_B', o.width / 2, p / 2, o.depth - 0.06);
    add(group, slab(0.12, p, o.depth, surf, 2), 'Parapet_L', 0.06, p / 2, o.depth / 2);
    add(group, slab(0.12, p, o.depth, surf, 2), 'Parapet_R', o.width - 0.06, p / 2, o.depth / 2);
  }

  // вентиляционные трубы (не над проёмом; клипованные куски — голый настил)
  const vents = clipped ? 0 : Math.max(0, Math.round(o.vents));
  for (let i = 0; i < vents; i++) {
    const x = o.width * ((i + 1) / (vents + 1));
    const z = o.depth * 0.35;
    if (overHole(x, z)) continue;
    add(group, pipe(0.8, 0.14, 'y', metal, 1), `Vent_${i}`, x, o.deckThickness + 0.4, z);
    add(group, pipe(0.26, 0.2, 'y', metal, 1), `VentCap_${i}`, x, o.deckThickness + 0.9, z);
  }

  // люк
  if (o.hatch && !clipped && !overHole(o.width * 0.75, o.depth * 0.7)) {
    add(group, slab(0.8, 0.5, 0.8, metal, 1), 'Hatch', o.width * 0.75, o.deckThickness + 0.25, o.depth * 0.7);
  }

  // блок кондиционера
  if (o.ac && !clipped && !overHole(o.width * 0.25, o.depth * 0.65)) {
    add(group, slab(0.9, 0.6, 0.5, metal, 1), 'AC', o.width * 0.25, o.deckThickness + 0.3, o.depth * 0.65);
  }

  // антенна
  if (o.antenna && !clipped && !overHole(o.width * 0.15, o.depth * 0.25)) {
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

export const GABLE_ROOF_DEFAULTS = {
  width: 6.0,        // ширина по плану (вдоль конька), м
  depth: 4.5,        // глубина по плану (поперёк конька), м
  pitch: 1.8,        // высота конька над карнизом, м
  overhang: 0.3,     // свес за периметр плана, м
  type: 'gable',     // gable | mono | hip | pyramid
};

/** Призма крыши из треугольных граней: плоские нормали, UV по доминирующей оси грани. */
function prismGeometry(faces, tile = 2) {
  const positions = [];
  const uvs = [];
  for (const [a, b, c] of faces) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const anx = Math.abs(nx), any = Math.abs(ny), anz = Math.abs(nz);
    for (const v of [a, b, c]) {
      positions.push(v[0], v[1], v[2]);
      if (any >= anx && any >= anz) uvs.push(v[0] / tile, v[2] / tile);
      else if (anz >= anx) uvs.push(v[0] / tile, v[1] / tile);
      else uvs.push(v[2] / tile, v[1] / tile);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Крыша разной формы одним модулем на план: origin в левом нижнем углу плана, карниз в y=0. */
export function createGableRoofModule(options = {}, materials) {
  const o = { ...GABLE_ROOF_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'GableRoof';
  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;
  const W = Math.max(0.5, o.width);
  const D = Math.max(0.5, o.depth);
  const oh = Math.max(0, o.overhang || 0);
  const pitch = Math.max(0.1, o.pitch || 1.5);
  const x0 = -oh, x1 = W + oh, z0 = -oh, z1 = D + oh;
  const zm = D / 2;
  const faces = [];
  const quad = (a, b, c, d) => { faces.push([a, b, c], [a, c, d]); };
  const bottom = [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]];
  let ridge = null;
  if (o.type === 'mono') {
    quad([x0, pitch, z0], [x1, pitch, z0], [x1, 0, z1], [x0, 0, z1]);
    faces.push([[x0, pitch, z0], [x0, 0, z1], [x0, 0, z0]]);
    faces.push([[x1, pitch, z0], [x1, 0, z0], [x1, 0, z1]]);
    ridge = { from: [x0, pitch, z0], to: [x1, pitch, z0] };
  } else if (o.type === 'hip' || o.type === 'pyramid') {
    const inset = o.type === 'pyramid' ? (x1 - x0) / 2 : Math.min((D + 2 * oh) / 2, (W + 2 * oh) / 2);
    const r1 = [x0 + inset, pitch, zm];
    const r2 = [x1 - inset, pitch, zm];
    quad([x0, 0, z0], [x1, 0, z0], r2, r1);
    quad([x1, 0, z1], [x0, 0, z1], r1, r2);
    faces.push([[x0, 0, z0], [x0, 0, z1], r1]);
    faces.push([[x1, 0, z1], [x1, 0, z0], r2]);
    if (r1 !== r2 && Math.hypot(r2[0] - r1[0], r2[2] - r1[2]) > 0.01) ridge = { from: r1, to: r2 };
  } else {
    quad([x0, 0, z0], [x1, 0, z0], [x1, pitch, zm], [x0, pitch, zm]);
    quad([x1, 0, z1], [x0, 0, z1], [x0, pitch, zm], [x1, pitch, zm]);
    faces.push([[x0, 0, z0], [x0, 0, z1], [x0, pitch, zm]]);
    faces.push([[x1, 0, z1], [x1, 0, z0], [x1, pitch, zm]]);
    ridge = { from: [x0, pitch, zm], to: [x1, pitch, zm] };
  }
  quad(bottom[0], bottom[1], bottom[2], bottom[3]);
  const mat = surf.clone();
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(prismGeometry(faces, 2), mat);
  mesh.name = 'Roof';
  group.add(mesh);
  if (ridge) {
    const len = Math.hypot(ridge.to[0] - ridge.from[0], ridge.to[1] - ridge.from[1], ridge.to[2] - ridge.from[2]);
    if (len > 0.05) {
      add(group, slab(len + 0.06, 0.09, 0.26, metal, 1), 'Ridge',
        (ridge.from[0] + ridge.to[0]) / 2, pitch + 0.03, (ridge.from[2] + ridge.to[2]) / 2);
    }
  }
  group.userData = { part: 'bld-gable-roof', options: o, stats: partStats(group) };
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
