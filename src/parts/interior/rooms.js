// МОДУЛИ КВАРТИР И ИНТЕРЬЕРОВ (киберпанк).
//
// Каждый модуль — коробка помещения с мебелью: студия, двушка, лофт, санузел,
// общая кухня, серверная, склад, торговый модуль, гараж для ховеркара.
//
// Origin — в левом переднем углу на уровне пола, комната растёт в +X и +Z.

import * as THREE from 'three';

import { partStats, add, chamferGeometry } from '../shared.js';
import { roomShell, ceilingLamp } from './shell.js';
import {
  bed, desk, kitchen, sofa, shelving, serverRack, bathroom, crates, screen,
} from './furniture.js';

/* ------------------------------------------------------------- СТУДИЯ -- */

export const STUDIO_DEFAULTS = {
  width: 4.0, depth: 4.0, height: 2.7,
  kitchenLen: 1.8,
  partition: true,      // перегородка с санузлом
  bed: true,
  desk: true,
  lamp: true,
  monitor: true,
  seed: 3,
};

/** Студия: одна комната, кухонный блок, санузел за перегородкой, койка, стол. */
export function createStudio(options = {}, materials) {
  const o = { ...STUDIO_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'ApartmentStudio';

  const shell = roomShell({
    width: o.width, depth: o.depth, height: o.height,
    doors: [{ wall: 'front', x: o.width * 0.15, w: 0.9 }],
    windows: [{ wall: 'left', x: o.depth * 0.25, w: 1.4, h: 1.5, y: 0.9 }],
  }, materials);
  group.add(shell);

  // кухня вдоль правой стены
  const kit = kitchen(materials, { len: o.kitchenLen });
  add(group, kit, 'Kitchen', o.width - o.kitchenLen - 0.1, 0, o.depth - 0.7);

  // койка
  if (o.bed) {
    const b = bed(materials, { w: 0.95, l: 1.95 });
    add(group, b, 'Bed', 0.35, 0, o.depth - 1.2);
  }
  // стол с монитором
  if (o.desk) {
    const d = desk(materials, { w: 1.1, d: 0.55, chair: true });
    add(group, d, 'Desk', o.width * 0.42, 0, 0.6);
  }
  if (o.monitor) {
    const m = screen(materials, { w: 0.7, h: 0.42 });
    add(group, m, 'Screen', o.width * 0.42, 1.15, 0.35);
  }
  // перегородка санузла
  if (o.partition) {
    const part = new THREE.Mesh(chamferGeometry(0.1, o.height, 1.6), materials.wall || materials.surface);
    add(group, part, 'Partition', o.width * 0.62, o.height / 2, o.depth * 0.5);
    const b = bathroom(materials, { sink: true, toilet: true });
    add(group, b, 'Bathroom', o.width * 0.62, 0, o.depth * 0.5);
  }
  if (o.lamp) {
    const l = ceilingLamp(materials, { w: 0.7 });
    add(group, l, 'CeilingLamp', o.width * 0.5, o.height - 0.06, o.depth * 0.45);
  }

  group.userData = {
    part: 'apt-studio', options: o,
    nav: { walkable: ['Floor'], cover: [] },
    stats: partStats(group),
  };
  return group;
}

/* ------------------------------------------------------------- ДВУШКА -- */

export const TWOROOM_DEFAULTS = {
  width: 6.0, depth: 4.0, height: 2.7,
  partitionX: 3.6,     // где перегородка
  beds: 2,
  sofa: true,
  kitchen: true,
  television: true,
  lamp: true,
  seed: 5,
};

/** Двушка: две комнаты, перегородка с дверью, диван, две кровати, ТВ. */
export function createTwoRoom(options = {}, materials) {
  const o = { ...TWOROOM_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'ApartmentTwoRoom';

  const shell = roomShell({
    width: o.width, depth: o.depth, height: o.height,
    doors: [{ wall: 'front', x: 0.4, w: 0.95 }],
    windows: [
      { wall: 'left', x: o.depth * 0.2, w: 1.5, h: 1.5, y: 0.9 },
      { wall: 'back', x: o.width * 0.55, w: 1.5, h: 1.5, y: 0.9 },
    ],
  }, materials);
  group.add(shell);

  // перегородка с дверным проёмом
  const part = new THREE.Mesh(chamferGeometry(0.12, o.height, o.depth), materials.wall || materials.surface);
  add(group, part, 'Partition', o.partitionX, o.height / 2, o.depth / 2);
  const doorGap = new THREE.Mesh(chamferGeometry(0.14, 2.05, 0.9), materials.wall || materials.surface);
  // «вырезаем» дверь простым зазором: ставим перегородку двумя частями
  part.visible = false;
  add(group, doorGap, 'PartitionDoor', o.partitionX, 1.02, o.depth * 0.5);
  const seg = new THREE.Mesh(chamferGeometry(0.12, o.height, o.depth - 0.9), materials.wall || materials.surface);
  add(group, seg, 'PartitionSeg', o.partitionX, o.height / 2, o.depth / 2 + 0.45);

  if (o.beds > 0) {
    const b1 = bed(materials, { w: 0.9, l: 1.9 });
    add(group, b1, 'Bed_1', 0.4, 0, o.depth - 1.1);
  }
  if (o.beds > 1) {
    const b2 = bed(materials, { w: 0.9, l: 1.9 });
    add(group, b2, 'Bed_2', o.partitionX + 0.5, 0, o.depth - 1.1);
  }
  if (o.sofa) {
    const s = sofa(materials, { w: 1.6 });
    add(group, s, 'Sofa', o.partitionX + 1.2, 0, 0.35);
  }
  if (o.kitchen) {
    const kit = kitchen(materials, { len: 1.6, fridge: false });
    add(group, kit, 'Kitchen', 0.1, 0, 0.2);
  }
  if (o.television) {
    const tv = screen(materials, { w: 1.1, h: 0.62 });
    add(group, tv, 'TV', o.partitionX + 1.2, 1.5, 0.06);
  }
  if (o.lamp) {
    for (const z of [o.depth * 0.3, o.depth * 0.8]) {
      const l = ceilingLamp(materials, { w: 0.55 });
      add(group, l, 'CeilingLamp', o.width * 0.25, o.height - 0.06, z);
    }
  }

  group.userData = {
    part: 'apt-two-room', options: o,
    nav: { walkable: ['Floor'], cover: [] },
    stats: partStats(group),
  };
  return group;
}

/* --------------------------------------------------------------- ЛОФТ -- */

export const LOFT_DEFAULTS = {
  width: 7.0, depth: 5.0, height: 3.4,
  mezzanine: true,      // антресоль
  mezzanineHeight: 2.4,
  panoramic: true,      // панорамное остекление
  sofa: true,
  bed: true,
  lamp: true,
  neonStrip: true,      // неоновая полоса по потолку
  seed: 7,
};

/** Лофт/пентхаус: открытое пространство, антресоль, панорамные окна, неон. */
export function createLoft(options = {}, materials) {
  const o = { ...LOFT_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'ApartmentLoft';

  const windows = [];
  if (o.panoramic) {
    windows.push({ wall: 'left', x: 0.2, w: o.depth - 0.4, h: 2.0, y: 0.7 });
    windows.push({ wall: 'back', x: 0.3, w: o.width - 0.6, h: 2.0, y: 0.7 });
  }
  const shell = roomShell({
    width: o.width, depth: o.depth, height: o.height,
    doors: [{ wall: 'front', x: 0.3, w: 1.1 }],
    windows,
  }, materials);
  group.add(shell);

  // антресоль: настил, опорные стойки, кромка, ограждение и лестница с косоурами
  if (o.mezzanine) {
    const deckW = o.width * 0.45;
    const deckD = o.depth * 0.6;
    const deckX = o.width * 0.775;
    const deckZ = o.depth * 0.3;
    const deckY = o.mezzanineHeight;
    const metal = materials.metal || materials.frame;
    const deckMat = materials.floor || materials.surface;

    const deck = new THREE.Mesh(chamferGeometry(deckW, 0.18, deckD, 0.02), deckMat);
    add(group, deck, 'Mezzanine', deckX, deckY, deckZ);

    // кромка настила и две опоры
    add(group, new THREE.Mesh(chamferGeometry(deckW, 0.14, 0.05, 0.012), metal),
      'MezzanineEdge', deckX, deckY - 0.08, deckZ + deckD / 2 - 0.025);
    for (const sx of [-1, 1]) {
      add(group, new THREE.Mesh(chamferGeometry(0.08, deckY - 0.09, 0.08, 0.012), metal),
        `MezzaninePost_${sx}`, deckX + sx * (deckW / 2 - 0.08), (deckY - 0.09) / 2, deckZ + deckD / 2 - 0.08);
    }

    // ограждение антресоли: стойки + два поручня
    const railY = deckY + 0.09;
    for (const sx of [-1, 0, 1]) {
      add(group, new THREE.Mesh(chamferGeometry(0.04, 0.95, 0.04, 0.01), metal),
        `MezzanineRailPost_${sx}`, deckX + sx * (deckW / 2 - 0.04), railY + 0.475, deckZ + deckD / 2 - 0.06);
    }
    for (const h of [0.95, 0.5]) {
      add(group, new THREE.Mesh(chamferGeometry(deckW, 0.045, 0.045, 0.012), metal),
        `MezzanineRail_${h}`, deckX, railY + h, deckZ + deckD / 2 - 0.06);
    }

    // лестница: ступени + два косоура
    const steps = 9;
    const z0 = o.depth * 0.74;
    const run = 0.27;
    const rise = (o.mezzanineHeight - 0.25) / steps;
    for (let i = 0; i < steps; i++) {
      const st = new THREE.Mesh(chamferGeometry(0.92, 0.055, run - 0.02, 0.008), metal);
      add(group, st, `Step_${i}`, o.width * 0.45, 0.25 + i * rise, z0 - i * run);
    }
    const spanZ = (steps - 1) * run;
    const spanY = (steps - 1) * rise;
    const stringerLen = Math.hypot(spanZ, spanY);
    const angle = Math.atan2(spanY, spanZ);
    for (const sx of [-0.44, 0.44]) {
      const str = new THREE.Mesh(chamferGeometry(0.05, 0.16, stringerLen, 0.008), metal);
      add(group, str, `StairStringer_${sx}`, o.width * 0.45 + sx,
        0.25 + spanY / 2 - 0.1, z0 - spanZ / 2, [angle, 0, 0]);
    }
  }

  if (o.sofa) {
    const s = sofa(materials, { w: 2.0 });
    add(group, s, 'Sofa', 1.2, 0, 0.5);
  }
  if (o.bed) {
    const b = bed(materials, { w: 1.4, l: 2.0 });
    add(group, b, 'Bed', o.width * 0.72, o.mezzanine && o.mezzanine ? o.mezzanineHeight + 0.09 : 0, o.depth * 0.25);
  }
  if (o.neonStrip) {
    const strip = new THREE.Mesh(chamferGeometry(o.width - 0.6, 0.05, 0.05), materials.neon);
    add(group, strip, 'NeonStrip', o.width / 2, o.height - 0.12, 0.25);
  }
  if (o.lamp) {
    const l = ceilingLamp(materials, { w: 0.8 });
    add(group, l, 'CeilingLamp', o.width * 0.3, o.height - 0.06, o.depth * 0.5);
  }

  group.userData = {
    part: 'apt-loft', options: o,
    nav: { walkable: ['Floor', 'Mezzanine', 'Step'], cover: ['MezzanineRail'] },
    stats: partStats(group),
  };
  return group;
}

/* ------------------------------------------------------------ САНУЗЕЛ -- */

export const BATHROOM_MODULE_DEFAULTS = {
  width: 2.2, depth: 2.6, height: 2.5,
  shower: true,
  washing: true,        // стиральная машина
  tiles: true,
  lamp: true,
};

/** Санузел: плитка, раковина с зеркалом, унитаз, душ, стиральная машина. */
export function createBathroomModule(options = {}, materials) {
  const o = { ...BATHROOM_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'ApartmentBathroom';

  const shell = roomShell({
    width: o.width, depth: o.depth, height: o.height,
    doors: [{ wall: 'front', x: o.width * 0.3, w: 0.8 }],
    windows: [{ wall: 'back', x: o.width * 0.35, w: 0.6, h: 0.5, y: 1.7 }],
    ceilingPipes: true,
  }, materials);
  group.add(shell);

  const b = bathroom(materials, { sink: true, toilet: true, shower: o.shower });
  add(group, b, 'Bathroom', 0.1, 0, 0.1);

  if (o.washing) {
    const w = new THREE.Mesh(chamferGeometry(0.6, 0.85, 0.6), materials.surface || materials.frame);
    add(group, w, 'WashingMachine', o.width - 0.7, 0.43, 0.45);
    const drum = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 14), materials.metal || materials.frame);
    add(group, drum, 'Drum', o.width - 0.7, 0.45, 0.16, [0, 0, 0]);
  }
  if (o.lamp) {
    const l = ceilingLamp(materials, { w: 0.4 });
    add(group, l, 'CeilingLamp', o.width * 0.5, o.height - 0.06, o.depth * 0.5);
  }

  group.userData = {
    part: 'apt-bathroom', options: o,
    nav: { walkable: ['Floor'], cover: [] },
    stats: partStats(group),
  };
  return group;
}

/* --------------------------------------------------------- ОБЩАЯ КУХНЯ -- */

export const KITCHEN_MODULE_DEFAULTS = {
  width: 3.6, depth: 4.0, height: 2.7,
  counterLen: 2.6,
  table: true,
  chairs: 4,
  shelves: true,
  fridge: true,
  lamp: true,
};

/** Общая кухня/столовая: стойки, плита, холодильник, стол со стульями, полки. */
export function createKitchenModule(options = {}, materials) {
  const o = { ...KITCHEN_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'ApartmentKitchen';

  const shell = roomShell({
    width: o.width, depth: o.depth, height: o.height,
    doors: [{ wall: 'front', x: o.width * 0.1, w: 0.95 }],
    windows: [{ wall: 'right', x: o.depth * 0.3, w: 1.2, h: 1.2, y: 1.1 }],
  }, materials);
  group.add(shell);

  const kit = kitchen(materials, { len: o.counterLen, fridge: o.fridge });
  add(group, kit, 'Kitchen', 0.1, 0, o.depth - 0.75);

  if (o.table) {
    const table = new THREE.Mesh(chamferGeometry(1.3, 0.06, 0.85), materials.surface || materials.frame);
    add(group, table, 'Table', o.width * 0.45, 0.75, o.depth * 0.4);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Mesh(chamferGeometry(0.05, 0.75, 0.05), materials.metal || materials.frame);
      add(group, leg, `TableLeg_${sx > 0 ? 'R' : 'L'}${sz > 0 ? 'B' : 'F'}`,
        o.width * 0.45 + sx * 0.55, 0.375, o.depth * 0.4 + sz * 0.32);
    }
    for (let i = 0; i < o.chairs; i++) {
      const a = (i / o.chairs) * Math.PI * 2;
      const chair = new THREE.Mesh(chamferGeometry(0.4, 0.05, 0.4), materials.metal || materials.frame);
      add(group, chair, `Chair_${i}`, o.width * 0.45 + Math.cos(a) * 0.95, 0.45, o.depth * 0.4 + Math.sin(a) * 0.75);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), materials.metal || materials.frame);
      add(group, post, `ChairPost_${i}`, o.width * 0.45 + Math.cos(a) * 0.95, 0.22, o.depth * 0.4 + Math.sin(a) * 0.75);
    }
  }
  if (o.shelves) {
    const sh = shelving(materials, { w: 1.2, h: 1.6, d: 0.35, levels: 3 });
    add(group, sh, 'Shelving', o.width - 1.3, 0, 0.2);
  }
  if (o.lamp) {
    const l = ceilingLamp(materials, { w: 0.6 });
    add(group, l, 'CeilingLamp', o.width * 0.45, o.height - 0.06, o.depth * 0.4);
  }

  group.userData = {
    part: 'apt-kitchen', options: o,
    nav: { walkable: ['Floor'], cover: [] },
    stats: partStats(group),
  };
  return group;
}

/* ---------------------------------------------------------- СЕРЕРЕРНАЯ -- */

export const SERVER_ROOM_DEFAULTS = {
  width: 3.6, depth: 4.5, height: 2.8,
  racks: 4,
  rackSpacing: 0.75,
  aircon: 2,           // кондиционеры
  cables: true,
  lamp: true,
};

/** Серверная: стойки с неоновыми индикаторами, кабели, кондиционеры. */
export function createServerRoom(options = {}, materials) {
  const o = { ...SERVER_ROOM_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'ApartmentServerRoom';

  const shell = roomShell({
    width: o.width, depth: o.depth, height: o.height,
    doors: [{ wall: 'front', x: 0.2, w: 0.9 }],
    ceilingPipes: true,
  }, materials);
  group.add(shell);

  const racks = Math.max(1, Math.round(o.racks));
  for (let i = 0; i < racks; i++) {
    const r = serverRack(materials, { h: 2.0, w: 0.6, d: 0.9 });
    add(group, r, `Rack_${i}`, 0.3, 0, 0.4 + i * o.rackSpacing);
  }
  if (o.cables) {
    for (let i = 0; i < racks; i++) {
      const cable = new THREE.Mesh(
        new THREE.TorusGeometry(0.12, 0.02, 5, 12, Math.PI), materials.metal || materials.frame);
      add(group, cable, `Cable_${i}`, 0.9, 2.1, 0.4 + i * o.rackSpacing, [0, 0, 0]);
    }
  }
  for (let i = 0; i < o.aircon; i++) {
    const ac = new THREE.Mesh(chamferGeometry(0.8, 0.5, 0.3), materials.metal || materials.frame);
    add(group, ac, `AC_${i}`, o.width - 0.5, o.height - 0.6, 1 + i * 1.4);
  }
  if (o.lamp) {
    const l = ceilingLamp(materials, { w: 0.5, d: 0.12 });
    add(group, l, 'CeilingLamp', o.width * 0.5, o.height - 0.06, o.depth * 0.5);
  }

  group.userData = {
    part: 'apt-server-room', options: o,
    nav: { walkable: ['Floor'], cover: [] },
    stats: partStats(group),
  };
  return group;
}

/* --------------------------------------------------------------- СКЛАД -- */

export const STORAGE_MODULE_DEFAULTS = {
  width: 4.5, depth: 5.0, height: 3.0,
  shelves: 3,
  crates: 6,
  vent: true,
  lamp: true,
};

/** Техпомещение/склад: стеллажи, ящики, бочки, вентиляция. */
export function createStorageModule(options = {}, materials) {
  const o = { ...STORAGE_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'ApartmentStorage';

  const shell = roomShell({
    width: o.width, depth: o.depth, height: o.height,
    doors: [{ wall: 'front', x: o.width * 0.2, w: 1.2 }],
    ceilingPipes: true,
  }, materials);
  group.add(shell);

  for (let i = 0; i < o.shelves; i++) {
    const sh = shelving(materials, { w: 1.6, h: 2.0, d: 0.5, levels: 4, seed: i });
    add(group, sh, `Shelving_${i}`, 0.2, 0, 0.4 + i * 1.4);
  }
  const c = crates(materials, { count: o.crates, seed: o.seed });
  add(group, c, 'Crates', o.width - 1.4, 0, o.depth - 1.2);

  if (o.vent) {
    const vent = new THREE.Mesh(chamferGeometry(0.6, 0.6, 0.3), materials.metal || materials.frame);
    add(group, vent, 'Vent', o.width - 0.4, o.height - 0.5, 0.2);
  }
  if (o.lamp) {
    const l = ceilingLamp(materials, { w: 0.7 });
    add(group, l, 'CeilingLamp', o.width * 0.5, o.height - 0.06, o.depth * 0.5);
  }

  group.userData = {
    part: 'apt-storage', options: o,
    nav: { walkable: ['Floor'], cover: [] },
    stats: partStats(group),
  };
  return group;
}

/* ------------------------------------------------------- ТОРГОВЫЙ МОДУЛЬ -- */

export const SHOP_MODULE_DEFAULTS = {
  width: 5.0, depth: 5.0, height: 3.2,
  shelves: 3,
  counter: true,
  sign: true,          // неоновая вывеска снаружи
  lamp: true,
  shutter: false,      // ролл-шторы/решётка
};

/** Торговый модуль (первый этаж): витрина, стеллажи, касса, вывеска. */
export function createShopModule(options = {}, materials) {
  const o = { ...SHOP_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'ApartmentShop';

  const shell = roomShell({
    width: o.width, depth: o.depth, height: o.height,
    doors: [{ wall: 'front', x: o.width * 0.6, w: 1.0 }],
    windows: [{ wall: 'front', x: 0.4, w: o.width * 0.4, h: 1.8, y: 0.6 }],
    ceilingPipes: true,
  }, materials);
  group.add(shell);

  for (let i = 0; i < o.shelves; i++) {
    const sh = shelving(materials, { w: 1.4, h: 1.8, d: 0.45, levels: 4, seed: i + 2 });
    add(group, sh, `Shelving_${i}`, 0.4, 0, 0.6 + i * 1.5);
  }
  if (o.counter) {
    const c = new THREE.Mesh(chamferGeometry(1.8, 1.0, 0.6), materials.surface || materials.frame);
    add(group, c, 'Counter', o.width - 1.2, 0.5, o.depth - 1.0);
    const till = new THREE.Mesh(chamferGeometry(0.35, 0.25, 0.3), materials.metal || materials.frame);
    add(group, till, 'Till', o.width - 1.2, 1.12, o.depth - 1.0);
  }
  if (o.sign) {
    const sign = new THREE.Mesh(chamferGeometry(o.width * 0.5, 0.22, 0.1), materials.neon);
    add(group, sign, 'Sign', o.width * 0.3, o.height - 0.35, -0.12);
  }
  if (o.shutter) {
    const sh = new THREE.Mesh(chamferGeometry(o.width * 0.4, 1.8, 0.06), materials.metal || materials.frame);
    add(group, sh, 'Shutter', o.width * 0.2, 1.0, -0.05);
  }
  if (o.lamp) {
    for (let i = 0; i < 2; i++) {
      const l = ceilingLamp(materials, { w: 0.9 });
      add(group, l, `CeilingLamp_${i}`, o.width * 0.3, o.height - 0.06, o.depth * (0.3 + i * 0.4));
    }
  }

  group.userData = {
    part: 'apt-shop', options: o,
    nav: { walkable: ['Floor'], cover: [] },
    stats: partStats(group),
  };
  return group;
}

/* --------------------------------------------------------------- ГАРАЖ -- */

export const GARAGE_MODULE_DEFAULTS = {
  width: 4.0, depth: 6.0, height: 3.0,
  door: true,          // ворота
  charger: true,       // зарядная станция
  pit: false,          // смотровая яма
  tools: true,
  lamp: true,
};

/** Гараж/бокс для ховеркара: ворота, зарядка, яма, инструмент. */
export function createGarageModule(options = {}, materials) {
  const o = { ...GARAGE_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'ApartmentGarage';

  const shell = roomShell({
    width: o.width, depth: o.depth, height: o.height,
    doors: [{ wall: 'front', x: o.width * 0.2, w: o.width * 0.6 }],
    ceilingPipes: true,
  }, materials);
  group.add(shell);

  if (o.door) {
    const door = new THREE.Mesh(chamferGeometry(o.width * 0.6, 2.4, 0.08), materials.metal || materials.frame);
    add(group, door, 'Door', o.width * 0.5, 1.2, -0.04);
    const stripe = new THREE.Mesh(chamferGeometry(o.width * 0.6, 0.12, 0.02), materials.neon);
    add(group, stripe, 'DoorStripe', o.width * 0.5, 1.9, -0.09);
  }
  if (o.charger) {
    const post = new THREE.Mesh(chamferGeometry(0.3, 1.5, 0.3), materials.metal || materials.frame);
    add(group, post, 'Charger', o.width - 0.6, 0.75, o.depth - 1.0);
    const glow = new THREE.Mesh(chamferGeometry(0.2, 0.2, 0.02), materials.neon);
    add(group, glow, 'ChargerGlow', o.width - 0.6, 1.3, o.depth - 0.85);
  }
  if (o.pit) {
    const pit = new THREE.Mesh(chamferGeometry(1.0, 0.2, 2.0), materials.metal || materials.frame);
    add(group, pit, 'Pit', o.width * 0.5, 0.02, o.depth * 0.5);
  }
  if (o.tools) {
    const c = crates(materials, { count: 3, seed: 9 });
    add(group, c, 'Toolbox', 0.5, 0, o.depth - 0.8);
  }
  if (o.lamp) {
    const l = ceilingLamp(materials, { w: 0.7 });
    add(group, l, 'CeilingLamp', o.width * 0.5, o.height - 0.06, o.depth * 0.4);
  }

  group.userData = {
    part: 'apt-garage', options: o,
    nav: { walkable: ['Floor'], cover: [] },
    stats: partStats(group),
  };
  return group;
}
