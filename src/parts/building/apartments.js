// ЖИЛЫЕ ЭТАЖИ — квартиры и служебные помещения внутри многоэтажных зданий.
//
// Планировка: ряд помещений вдоль фасада (z = 0), у каждого — дверь в коридор
// (сзади), между помещениями — глухие перегородки. Помещения — те же модули,
// что и в каталоге квартир (apt-*), но без оболочки: пол, стены и потолок
// здания уже есть, поэтому снимаем оболочку (stripShell).
//
// Модуль не привязан к конкретному зданию: его можно поставить в любой этаж.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { partStats, add, chamferGeometry } from '../shared.js';
import { rng } from './common.js';
import { stripShell, interiorWall } from '../interior/shell.js';
import {
  createStudio, createTwoRoom, createLoft, createBathroomModule, createKitchenModule,
  createServerRoom, createStorageModule, createShopModule, createGarageModule,
} from '../interior/rooms.js';

/**
 * Типы помещений этажа: размеры по умолчанию, минимальная глубина (ниже
 * помещение не влезет по мебели) и конструктор модуля.
 */
export const ROOM_TYPES = [
  { id: 'studio', label: 'Студия', kind: 'living', w: 4.0, d: 4.0, minDepth: 2.4, weight: 3, make: createStudio },
  { id: 'two', label: 'Двушка', kind: 'living', w: 6.0, d: 4.0, minDepth: 2.5, weight: 2, make: createTwoRoom },
  { id: 'loft', label: 'Лофт', kind: 'living', w: 6.5, d: 5.3, minDepth: 4.6, weight: 1, make: createLoft },
  { id: 'kitchen', label: 'Кухня', kind: 'service', w: 3.6, d: 4.0, minDepth: 2.4, weight: 2, make: createKitchenModule },
  { id: 'bath', label: 'Санузел', kind: 'service', w: 2.2, d: 2.6, minDepth: 2.2, weight: 1, make: createBathroomModule },
  { id: 'server', label: 'Серверная', kind: 'service', w: 3.6, d: 4.5, minDepth: 2.6, weight: 1, make: createServerRoom },
  { id: 'storage', label: 'Кладовая', kind: 'service', w: 4.5, d: 5.0, minDepth: 2.8, weight: 1, make: createStorageModule },
  { id: 'shop', label: 'Магазин', kind: 'service', w: 5.0, d: 5.0, minDepth: 4.0, weight: 1, make: createShopModule },
  { id: 'garage', label: 'Гараж', kind: 'service', w: 4.0, d: 6.0, minDepth: 4.0, weight: 1, make: createGarageModule },
];

/** Взвешенный выбор помещения из списка. */
function pickRoom(cands, rand, mix) {
  const pool = cands.filter((r) => mix === 'mixed' || r.kind === mix);
  const use = pool.length ? pool : cands;
  const total = use.reduce((s, r) => s + r.weight, 0);
  let t = rand() * total;
  for (const r of use) {
    t -= r.weight;
    if (t <= 0) return r;
  }
  return use[use.length - 1];
}

/**
 * Стена с проёмом под дверь: полотно с вырезанным проёмом + металлическая
 * рама (одним мешем) + неоновая подсветка над дверью.
 */
function wallWithDoor(group, mat, metal, neon, { x0, x1, z, height, doorX, doorW = 0.9, name }) {
  const w = x1 - x0;
  const holeX = Math.max(0.05, doorX - x0 - doorW / 2);
  const doorH = 2.05;

  const wall = interiorWall(w, height, 0.12, [{ x: holeX, w: doorW, y: 0, h: doorH }], mat, 1.2);
  wall.name = name;
  wall.position.set(x0, 0, z);
  group.add(wall);

  // рама проёма: две стойки и перемычка — одним мешем
  const post = chamferGeometry(0.08, doorH + 0.05, 0.16, 0.01);
  const top = chamferGeometry(doorW + 0.16, 0.1, 0.16, 0.01);
  const frame = mergeGeometries([
    post.clone().translate(doorX - doorW / 2 - 0.04, (doorH + 0.05) / 2, 0),
    post.clone().translate(doorX + doorW / 2 + 0.04, (doorH + 0.05) / 2, 0),
    top.clone().translate(doorX, doorH + 0.05, 0),
  ], false);
  post.dispose();
  top.dispose();
  const frameMesh = new THREE.Mesh(frame, metal);
  frameMesh.name = `${name}_Frame`;
  frameMesh.position.set(0, 0, z);
  frameMesh.castShadow = true;
  frameMesh.receiveShadow = true;
  group.add(frameMesh);

  if (neon) {
    add(group, new THREE.Mesh(chamferGeometry(doorW * 0.7, 0.05, 0.04, 0.008), neon),
      `${name}_Neon`, doorX, doorH + 0.18, z - 0.09);
  }
}

/**
 * Жилой (или служебный) этаж: ряд помещений с дверями в коридор.
 *
 * Origin — левый передний угол, пол на y = 0, помещения растут в +X,
 * глубина полосы — в +Z. Коридор (если corridor > 0) идёт за полосой.
 *
 * @param {object} options
 * @param {number} options.width  ширина полосы под помещения, м
 * @param {number} options.depth  глубина полосы под помещения, м
 * @param {number} options.height высота этажа, м
 * @param {number} options.seed   зерно раскладки
 * @param {number} options.maxRooms сколько помещений максимум
 * @param {'living'|'service'|'mixed'} options.mix  что ставить
 * @param {number} options.corridor глубина коридора за полосой, м (0 = нет)
 * @param {'back'|'front'} options.doorSide где дверь в коридор: за полосой или перед ней
 */
export function createResidentialFloor(options = {}, materials) {
  const o = {
    width: 9, depth: 3.2, height: 2.7, seed: 5, maxRooms: 3, mix: 'mixed', corridor: 0,
    doorSide: 'back',
    ...options,
  };
  const group = new THREE.Group();
  group.name = 'ResidentialFloor';

  const rand = rng(o.seed);
  const wallMat = materials.wall || materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;
  const neon = materials.neon;
  const band = Math.min(o.depth, 5.2);

  // ---- подбор помещений по ширине полосы ----
  const cands = ROOM_TYPES.filter((r) => r.minDepth <= band + 0.01);
  const plan = [];
  const used = new Set();
  let x = 0;
  let guard = 0;
  while (x < o.width - 1.5 && plan.length < o.maxRooms && guard++ < 16) {
    const rest = o.width - x;
    let fit = cands.filter((r) => r.w <= rest + 0.01);
    if (!fit.length) break;
    // один и тот же тип на этаже не повторяем — так планировка разнообразнее
    const fresh = fit.filter((r) => !used.has(r.id));
    if (fresh.length) fit = fresh;
    const r = pickRoom(fit, rand, o.mix);
    used.add(r.id);
    plan.push(r);
    x += r.w;
  }

  // ---- сами помещения ----
  let px = 0;
  for (let i = 0; i < plan.length; i++) {
    const r = plan[i];
    const opts = { width: r.w, depth: band, height: o.height };
    if (r.id === 'two') opts.partitionX = Math.min(3.6, r.w * 0.55);
    if (r.id === 'loft') opts.mezzanine = false;      // антресоль не влезает в полосу
    if (r.id === 'garage') { opts.door = false; opts.charger = false; }

    const room = r.make(opts, materials);
    stripShell(room);
    room.name = `Room_${r.id}_${i}`;
    room.position.set(px, 0, 0);
    group.add(room);

    // задняя стена помещения с дверью в коридор
    const doorZ = o.doorSide === 'front' ? -0.06 : band;
    wallWithDoor(group, wallMat, metal, neon, {
      x0: px, x1: px + r.w, z: doorZ, height: o.height,
      doorX: px + r.w * (r.kind === 'service' ? 0.35 : 0.62),
      name: `Wall_${r.id}_${i}`,
    });

    // глухая перегородка между помещениями
    if (i > 0) {
      add(group, new THREE.Mesh(chamferGeometry(0.12, o.height, band, 0.012), wallMat),
        `Partition_${i}`, px, o.height / 2, band / 2);
    }
    px += r.w;
  }

  // ---- коридор за полосой помещений ----
  if (o.corridor > 0.2) {
    const zc = band + o.corridor / 2;
    const strip = new THREE.Mesh(chamferGeometry(px, 0.02, 0.1, 0.006), neon);
    add(group, strip, 'CorridorGuide', px / 2, 0.02, zc);
    for (let i = 0; i < Math.max(1, Math.round(px / 4)); i++) {
      const l = new THREE.Mesh(chamferGeometry(0.5, 0.05, 0.14, 0.01), metal);
      add(group, l, `CorridorLight_${i}`, (px / (Math.max(1, Math.round(px / 4)) + 1)) * (i + 1),
        o.height - 0.1, zc);
    }
  }

  group.userData = {
    part: 'bld-residential-floor',
    options: o,
    nav: { walkable: ['Floor', 'Room'], cover: ['Partition', 'Wall'] },
    stats: partStats(group),
  };
  return group;
}

/**
 * Служебный этаж (для нежилых этажей многоэтажек): серверная, кладовая, кухня.
 * @param {object} options те же, что у createResidentialFloor
 */
export function createServiceFloor(options = {}, materials) {
  const o = { width: 9, depth: 3.2, height: 2.7, seed: 5, maxRooms: 3, mix: 'service', corridor: 0, ...options };
  return createResidentialFloor(o, materials);
}
