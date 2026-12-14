// МОДУЛИ ОГРАЖДЕНИЙ ЗДАНИЯ: стена (варианты), угловой блок, отдельное окно
// и дверь с наличниками — набор, из которого собираются стены без щелей.
//
// Модульная сетка: стена 3×3 м, этаж 3 м. Плоскость стены XY, толщина по Z,
// origin в левом нижнем углу, фронт смотрит в +Z.
//
// Варианты стены (variant):
//   solid  — глухая панель;
//   grid   — сетка окон (cols×rows) — как раньше;
//   window — прямоугольный проём под окно (bld-window вставляется точно);
//   door   — дверной проём от пола (bld-door вставляется точно).
// Проёмы обшиваются металлическими откосами с обеих сторон — щелей между
// стеной и вставкой не видно.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { partStats, add, boxUV, chamferGeometry } from '../shared.js';
import { slab, pipe, wallSurface, windowUnit, rng } from './common.js';

export const WALL_MODULE_DEFAULTS = {
  width: 3.0,        // ширина модуля, м
  height: 3.0,       // высота модуля, м
  thickness: 0.25,   // толщина стены, м
  variant: 'grid',   // solid | grid | window | door
  fill: false,       // сразу ставить окно/дверь в проём (одной партией)
  // --- проём под окно (variant: window) ---
  openW: 1.6,        // ширина проёма, м
  openH: 1.5,        // высота проёма, м
  openSill: 0.9,     // низ проёма от пола, м
  openX: 0,          // смещение проёма от центра, м
  // --- дверной проём (variant: door) ---
  doorW: 1.0,        // ширина дверного проёма, м
  doorH: 2.2,        // высота дверного проёма, м
  // --- сетка окон (grid) ---
  cols: 2,           // окон по горизонтали
  rows: 1,           // окон по вертикали
  sill: 0.9,         // высота подоконника, м
  topMargin: 0.5,    // отступ от верха до окон
  marginX: 0.35,     // отступ от краёв по X
  gapX: 0.45,        // расстояние между окнами по X
  gapY: 0.5,         // расстояние между рядами окон
  litChance: 0.45,   // доля светящихся окон
  seed: 7,           // seed рандома (чтобы окна не «прыгали»)
  plinth: true,      // металлический цоколь
  duct: true,        // вентиляционная труба на стене
};

/** Проём в стене: 4 полосы панели одним мешем. Шов закрывается фланцем
 *  вставки (bld-window / bld-door) — см. их параметр face. */
function wallWithOpening(group, o, materials) {
  const surf = materials.surface || materials.frame;
  const W = o.width, H = o.height, T = o.thickness;
  const door = o.variant === 'door';

  const ow = door
    ? Math.max(0.6, Math.min(W - 0.24, o.doorW))
    : Math.max(0.4, Math.min(W - 0.24, o.openW));
  const oh = door
    ? Math.max(1.6, Math.min(H - 0.1, o.doorH))
    : Math.max(0.4, Math.min(H - 0.35, o.openH));
  const y0 = door ? 0 : Math.max(0.05, Math.min(H - oh - 0.15, o.openSill));
  const y1 = y0 + oh;
  const cx = W / 2 + Math.max(-(W - ow) / 2, Math.min((W - ow) / 2, o.openX));
  const x0 = cx - ow / 2;
  const x1 = cx + ow / 2;

  // стена вокруг проёма — одним мешем из полос; сначала сдвигаем в координаты стены,
  // затем считаем boxUV(1/2) — так UV совпадают с глухой стеной без разрывов на стыках
  const tile = 2;
  const geos = [];
  const band = (x, y, bw, bh) => {
    if (bw <= 0.002 || bh <= 0.002) return;
    const g = new THREE.BoxGeometry(bw, bh, T);
    g.translate(x + bw / 2, y + bh / 2, 0);
    boxUV(g, 1 / tile);
    geos.push(g);
  };
  band(0, 0, W, y0);
  band(0, y1, W, H - y1);
  band(0, y0, x0, oh);
  band(x1, y0, W - x1, oh);
  const mesh = new THREE.Mesh(mergeGeometries(geos, false), surf);
  mesh.name = 'WallSurface';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  return { cx, x0, x1, y0, y1, ow, oh };
}

/**
 * Стена-модуль: глухая / с сеткой окон / с проёмом под окно или дверь.
 * @param {{surface?, metal?, glass?, neon?}} materials
 */
export function createWallModule(options = {}, materials) {
  const o = { ...WALL_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingWall';

  let open = null;
  if (o.variant === 'window' || o.variant === 'door') {
    open = wallWithOpening(group, o, materials);
    // по желанию вставки стоят в проёме сразу — одной партией
    if (o.fill) {
      const face = o.thickness / 2 + 0.01;
      const ins = o.variant === 'window'
        ? createWindowModule({ width: open.ow, height: open.oh, face }, materials)
        : createDoorModule({ width: open.ow, height: open.oh, face }, materials);
      ins.position.set(open.cx, o.variant === 'window' ? open.y0 + open.oh / 2 : 0, 0);
      group.add(ins);
    }
  } else {
    const rand = rng(o.seed);
    const litFn = () => rand() < o.litChance;
    const { group: wall } = wallSurface(
      o.variant === 'solid' ? { ...o, cols: 0 } : o, materials, { litWindows: litFn, tile: 2 },
    );
    group.add(wall);
  }

  if (o.plinth) {
    const pm = materials.metal || materials.frame;
    if (o.variant === 'door' && open) {
      // не перегораживаем дверной проём цоколем
      if (open.x0 > 0.04) {
        add(group, slab(open.x0, 0.35, o.thickness + 0.06, pm, 1),
          'Plinth_L', open.x0 / 2, 0.175, 0);
      }
      const rw = o.width - open.x1;
      if (rw > 0.04) {
        add(group, slab(rw, 0.35, o.thickness + 0.06, pm, 1),
          'Plinth_R', open.x1 + rw / 2, 0.175, 0);
      }
    } else {
      add(group, slab(o.width, 0.35, o.thickness + 0.06, pm, 1),
        'Plinth', o.width / 2, 0.175, 0);
    }
  }

  if (o.duct) {
    const duct = pipe(o.height * 0.92, 0.11, 'y', materials.metal || materials.frame, 1);
    add(group, duct, 'Duct', o.width - 0.28, o.height * 0.46, o.thickness / 2 + 0.14);
    for (let i = 0; i < 3; i++) {
      add(group, slab(0.16, 0.05, 0.16, materials.metal || materials.frame, 1),
        `DuctClamp_${i}`, o.width - 0.28, o.height * (0.2 + i * 0.28), o.thickness / 2 + 0.14);
    }
  }

  group.userData = { part: 'bld-wall', options: o, stats: partStats(group) };
  return group;
}

export const WINDOW_MODULE_DEFAULTS = {
  width: 1.6,        // ширина вставки, м (не больше проёма стены)
  height: 1.5,       // высота вставки, м
  shape: 'rect',     // rect | round — круглое | arched — арочное | ribbon — ленточное
  frameSize: 0.07,
  face: 0.135,       // вылет фланца наличника до лицевой плоскости стены, м
  mullion: true,     // средник
  lit: true,         // подсветка изнутри
  sill: true,        // подоконник
  casing: true,      // фланец с двух сторон (закрывает шов в проёме)
  neonFrame: false,  // неоновая окантовка
};

/** Отдельный оконный модуль (вставляется в проём стены). */
export function createWindowModule(options = {}, materials) {
  const o = { ...WINDOW_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingWindow';

  const metal = materials.metal || materials.frame;
  const glass = materials.glass;
  const W = o.width, H = o.height, fs = o.frameSize;
  const shape = o.shape || 'rect';

  if (shape === 'round') {
    // круглое: стеклянный диск, кольцо-рама, крестовина, неон по кольцу
    const R = Math.min(W, H) / 2 - fs * 0.5;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(Math.max(0.1, R), 28), glass);
    disc.name = 'Glass';
    group.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.12, R), fs * 0.55, 10, 32), metal);
    ring.name = 'Frame_Ring';
    ring.castShadow = true;
    group.add(ring);
    const cross = slab(R * 1.9, fs * 0.45, fs * 0.5, metal, 1);
    add(group, cross, 'Mullion_H', 0, 0, 0.01);
    add(group, slab(fs * 0.45, R * 1.9, fs * 0.5, metal, 1), 'Mullion_V', 0, 0, 0.01);
    if (o.neonFrame && materials.neon) {
      const nr = new THREE.Mesh(new THREE.TorusGeometry(R + fs * 0.7, fs * 0.22, 8, 32), materials.neon);
      nr.name = 'NeonRing';
      nr.castShadow = false;
      group.add(nr);
    }
  } else if (shape === 'arched') {
    // арочное: прямоугольная часть + полукруглый верх
    const r = W / 2;
    const hh = Math.max(0.15, H - r);
    const y0 = -H / 2;
    // стекло — единый контур
    const sh = new THREE.Shape();
    sh.moveTo(-r + fs * 0.5, y0 + fs * 0.5);
    sh.lineTo(r - fs * 0.5, y0 + fs * 0.5);
    sh.lineTo(r - fs * 0.5, y0 + hh);
    sh.absarc(0, y0 + hh, r - fs * 0.5, 0, Math.PI, false);
    sh.lineTo(-r + fs * 0.5, y0 + fs * 0.5);
    const gg = new THREE.ShapeGeometry(sh, 24);
    const uv = gg.attributes.uv, pos = gg.attributes.position;
    for (let k = 0; k < pos.count; k++) uv.setXY(k, pos.getX(k) / 1.5, pos.getY(k) / 1.5);
    uv.needsUpdate = true;
    const pane = new THREE.Mesh(gg, glass);
    pane.name = 'Glass';
    group.add(pane);
    // рама: боковины, низ и полукольцо
    for (const sx of [-1, 1]) {
      add(group, slab(fs, hh, fs * 0.8, metal, 1), `Frame_${sx > 0 ? 'R' : 'L'}`,
        sx * (r - fs / 2), y0 + hh / 2, 0);
    }
    add(group, slab(W, fs, fs * 0.8, metal, 1), 'Frame_Bottom', 0, y0 + fs / 2, 0);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.1, r - fs / 2), fs / 2, 8, 28, Math.PI), metal);
    arch.name = 'Frame_Arch';
    arch.position.set(0, y0 + hh, 0);
    arch.castShadow = true;
    group.add(arch);
    if (o.mullion) {
      add(group, slab(fs * 0.5, hh + r * 0.6, fs * 0.5, metal, 1), 'Mullion', 0, y0 + (hh + r * 0.6) / 2, 0.01);
    }
    if (o.neonFrame && materials.neon) {
      const nArch = new THREE.Mesh(new THREE.TorusGeometry(r - fs * 0.4, fs * 0.18, 8, 28, Math.PI), materials.neon);
      nArch.name = 'NeonArch';
      nArch.position.set(0, y0 + hh, 0.03);
      nArch.castShadow = false;
      group.add(nArch);
    }
  } else {
    const win = windowUnit(W, H, materials, {
      frameSize: fs, lit: o.lit,
      mullion: shape === 'ribbon' ? false : o.mullion,
      sill: shape === 'ribbon' ? false : o.sill,
      tile: 1.5, name: 'WindowUnit',
    });
    group.add(win);
  }

  // фланец-наличник по обеим лицевым плоскостям стены (закрывает шов)
  if (o.casing) {
    const metal = materials.metal || materials.frame;
    const cw = 0.07, d = 0.04;
    for (const zs of [-1, 1]) {
      const z = zs * o.face;
      const tag = zs > 0 ? 'F' : 'B';
      add(group, slab(o.width + cw * 2, cw, d, metal, 1), `Casing_Top_${tag}`, 0, o.height / 2 + cw / 2, z);
      add(group, slab(o.width + cw * 2, cw, d, metal, 1), `Casing_Bottom_${tag}`, 0, -o.height / 2 - cw / 2, z);
      add(group, slab(cw, o.height, d, metal, 1), `Casing_Left_${tag}`, -o.width / 2 - cw / 2, 0, z);
      add(group, slab(cw, o.height, d, metal, 1), `Casing_Right_${tag}`, o.width / 2 + cw / 2, 0, z);
    }
  }

  if (o.neonFrame) {
    const n = materials.neon;
    const t = 0.025;
    add(group, slab(o.width + t, t, t, n, 1), 'Neon_Top', 0, o.height / 2 + t / 2, 0.06);
    add(group, slab(o.width + t, t, t, n, 1), 'Neon_Bottom', 0, -o.height / 2 - t / 2, 0.06);
    add(group, slab(t, o.height, t, n, 1), 'Neon_Left', -o.width / 2 - t / 2, 0, 0.06);
    add(group, slab(t, o.height, t, n, 1), 'Neon_Right', o.width / 2 + t / 2, 0, 0.06);
  }

  group.userData = { part: 'bld-window', options: o, stats: partStats(group) };
  return group;
}

export const DOOR_MODULE_DEFAULTS = {
  width: 1.0,
  height: 2.2,
  kind: 'single',    // single | double — двустворчатая | sliding — сдвижная
  frameSize: 0.09,
  face: 0.135,       // вылет фланца наличника до лицевой плоскости стены, м
  threshold: 0.06,
  handle: true,
  casing: true,      // фланец с двух сторон (закрывает шов в проёме)
  neonSign: true,    // неоновая вывеска над дверью
  neonLength: 1.2,
  step: true,        // ступенька
};

/** Дверной модуль (вход в здание; вставляется в дверной проём стены). */
export function createDoorModule(options = {}, materials) {
  const o = { ...DOOR_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingDoor';

  const metal = materials.metal || materials.frame;
  const surf = materials.surface || materials.frame;
  const s = o.frameSize;

  // коробка
  add(group, slab(s, o.height + s, 0.22, metal, 1), 'Frame_Left', -o.width / 2 - s / 2, (o.height + s) / 2, 0);
  add(group, slab(s, o.height + s, 0.22, metal, 1), 'Frame_Right', o.width / 2 + s / 2, (o.height + s) / 2, 0);
  add(group, slab(o.width + s * 2, s, 0.22, metal, 1), 'Frame_Top', 0, o.height + s / 2, 0);

  // ---------- полотно ----------
  if (o.kind === 'double') {
    // двустворчатая: две равные створки, ручки у центра
    const lw = (o.width - 0.02) / 2;
    for (const sx of [-1, 1]) {
      const tag = sx > 0 ? 'R' : 'L';
      const cx = sx * (lw / 2 + 0.01);
      add(group, slab(lw, o.height, 0.08, surf, 2), `Leaf_${tag}`, cx, o.height / 2, -0.04);
      for (let i = 0; i < 3; i++) {
        add(group, slab(lw * 0.86, 0.03, 0.02, metal, 1), `LeafRib_${tag}_${i}`,
          cx, o.height * (0.3 + i * 0.2), -0.085);
      }
      if (o.handle) {
        add(group, slab(0.05, 0.3, 0.05, metal, 1), `Handle_${tag}`, sx * 0.1, o.height * 0.5, -0.1);
      }
    }
  } else if (o.kind === 'sliding') {
    // сдвижная: полотно уезжает вправо по рельсу, проём приоткрыт
    const lw = o.width * 1.02;
    const cx = o.width * 0.5;
    add(group, slab(lw, o.height, 0.07, surf, 2), 'Leaf', cx, o.height / 2, -0.05);
    for (let i = 0; i < 3; i++) {
      add(group, slab(lw * 0.9, 0.03, 0.02, metal, 1), 'LeafRib_' + i,
        cx, o.height * (0.3 + i * 0.2), -0.09);
    }
    if (o.handle) {
      add(group, slab(0.04, 0.42, 0.05, metal, 1), 'Handle', cx + lw / 2 - 0.14, o.height * 0.5, -0.1);
    }
    // направляющая сверху + каретки
    add(group, slab(o.width * 2.2, 0.09, 0.14, metal, 1), 'Track', o.width * 0.5, o.height + 0.1, -0.02);
    for (const x of [o.width * 0.25, o.width * 0.8]) {
      add(group, slab(0.12, 0.06, 0.12, metal, 1), 'TrackCar_' + x.toFixed(2), x, o.height + 0.16, -0.05);
    }
  } else {
    // однстворчатая (по умолчанию): панель с рёбрами
    add(group, slab(o.width, o.height, 0.08, surf, 2), 'Leaf', 0, o.height / 2, -0.04);
    for (let i = 0; i < 3; i++) {
      add(group, slab(o.width * 0.9, 0.03, 0.02, metal, 1), 'LeafRib_' + i, 0, o.height * (0.3 + i * 0.2), -0.085);
    }
    if (o.handle) {
      add(group, slab(0.05, 0.3, 0.05, metal, 1), 'Handle', o.width / 2 - 0.14, o.height * 0.5, -0.1);
    }
  }
  if (o.threshold) {
    add(group, slab(o.width + s * 2, o.threshold, 0.3, metal, 1), 'Threshold', 0, o.threshold / 2, 0);
  }
  if (o.step) {
    add(group, slab(o.width + 0.5, 0.12, 0.45, surf, 2), 'Step', 0, 0.06, 0.3);
  }
  if (o.casing) {
    const cw = 0.07;
    for (const zs of [-1, 1]) {
      const z = zs * o.face;
      const tag = zs > 0 ? 'F' : 'B';
      add(group, slab(o.width + s * 2 + cw, cw, 0.04, metal, 1), `Casing_Top_${tag}`, 0, o.height + s + cw / 2, z);
      for (const sx of [-1, 1]) {
        add(group, slab(cw, o.height + s, 0.04, metal, 1), `Casing_${sx > 0 ? 'Right' : 'Left'}_${tag}`,
          sx * (o.width / 2 + s + cw / 2), (o.height + s) / 2, z);
      }
    }
  }
  if (o.neonSign) {
    add(group, slab(o.neonLength, 0.08, 0.08, materials.neon, 1), 'NeonSign',
      0, o.height + 0.28, 0.02);
    add(group, slab(o.neonLength + 0.1, 0.14, 0.05, metal, 1), 'SignBacking',
      0, o.height + 0.28, -0.04);
  }

  group.userData = { part: 'bld-door', options: o, stats: partStats(group) };
  return group;
}

export const SHUTTER_MODULE_DEFAULTS = {
  width: 2.4,        // ширина полотна, м
  height: 2.4,       // высота, м
  kind: 'roller',    // roller — рулонные (вал сверху) | sectional — секционные
  slatHeight: 0.16,  // высота ламели, м
  face: 0.135,       // вылет наличника до лицевой плоскости стены, м
  windows: false,    // окно-вставка из прозрачных ламелей
  handle: true,      // ручка на нижней планке
  neon: false,       // неоновая полоса над воротами
};

/** Рольставни / секционные ворота (вставляются в проём стены как дверь). */
export function createShutterModule(options = {}, materials) {
  const o = { ...SHUTTER_MODULE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingShutter';

  const metal = materials.metal || materials.frame;
  const surf = materials.surface || materials.frame;
  const glass = materials.glass || surf;
  const W = Math.max(0.6, o.width);
  const H = Math.max(0.8, o.height);

  // направляющие-швеллеры по бокам
  for (const sx of [-1, 1]) {
    add(group, slab(0.09, H + 0.06, 0.2, metal, 1),
      `Guide_${sx > 0 ? 'R' : 'L'}`, sx * (W / 2 + 0.045), (H + 0.06) / 2, 0);
  }

  // короб с валом (только у рулонных)
  if (o.kind === 'roller') {
    add(group, slab(W + 0.24, 0.22, 0.24, metal, 1), 'RollBox', 0, H + 0.13, 0);
    add(group, slab(W + 0.12, 0.04, 0.04, metal, 1), 'RollBoxLip', 0, H + 0.02, 0.12);
  }

  // полотно из ламелей: чётные — металл, нечётные — панель (видно «волну»)
  const n = Math.max(3, Math.round(H / Math.max(0.08, o.slatHeight)));
  const sh = H / n;
  const winRow = o.windows ? Math.floor(n * 0.55) : -1;
  for (let i = 0; i < n; i++) {
    const isWin = i === winRow;
    const mat = isWin ? glass : (i % 2 ? surf : metal);
    const z = isWin ? 0.005 : (i % 2 ? 0.012 : -0.008);
    add(group, slab(W, sh - 0.004, isWin ? 0.04 : 0.07, mat, 1), `Slat_${i}`,
      0, sh * (i + 0.5), z);
  }

  // нижняя планка с ручкой
  add(group, slab(W + 0.04, 0.1, 0.12, metal, 1), 'BottomBar', 0, 0.05, 0);
  if (o.handle) {
    add(group, slab(0.28, 0.05, 0.06, metal, 1), 'Handle', 0, 0.1, 0.09);
  }

  // наличник по периметру с двух сторон (закрывает шов в проёме)
  if (o.face) {
    const cw = 0.07;
    for (const zs of [-1, 1]) {
      const z = zs * o.face;
      const tag = zs > 0 ? 'F' : 'B';
      add(group, slab(W + cw * 2, cw, 0.04, metal, 1), `Casing_Top_${tag}`, 0, H + cw / 2, z);
      for (const sx of [-1, 1]) {
        add(group, slab(cw, H, 0.04, metal, 1), `Casing_${sx > 0 ? 'Right' : 'Left'}_${tag}`,
          sx * (W / 2 + cw / 2), H / 2, z);
      }
    }
  }

  // неоновая полоса
  if (o.neon && materials.neon) {
    add(group, slab(W * 0.9, 0.035, 0.035, materials.neon, 1), 'NeonStrip', 0, 0.14, 0.1);
  }

  group.userData = { part: 'bld-shutter', options: o, stats: partStats(group) };
  return group;
}

/* ------------------------------------------------ угол стены и нащельник -- */

export const CORNER_DEFAULTS = {
  height: 3.0,        // высота, м
  thickness: 0.25,    // толщина стены, м
  legX: 2.9,          // крыло по X, м (длина без углового квадрата)
  legZ: 2.9,          // крыло по Z, м (длина без углового квадрата)
  window: true,       // окно в крыле по X
  neon: true,         // вертикальный неон на внешнем ребре
};

/**
 * Угловой блок стены: два крыла под прямым углом без нахлёста и щелей.
 * Внешний угол закрыт металлической накладкой с неоном.
 * Origin — внешний угол на земле: крыло A идёт в +X, крыло B в +Z.
 */
export function createCornerModule(options = {}, materials) {
  const o = { ...CORNER_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingCorner';

  const metal = materials.metal || materials.frame;
  const neon = materials.neon;
  const H = Math.max(2, o.height);
  const T = Math.max(0.1, o.thickness);
  const rand = rng(o.seed ?? 7);
  const litWindows = () => rand() < 0.45;

  // крыло A: x 0..LX+T, z 0..T (стена XY, толщина по Z → центр на T/2)
  const a = wallSurface({
    width: o.legX + T, height: H, thickness: T, cols: o.window ? 2 : 0, rows: 1,
    sill: 0.9, topMargin: 0.5, marginX: 0.35, gapX: 0.45, gapY: 0.5,
  }, materials, { litWindows, tile: 2 });
  a.group.position.set(0, 0, T / 2);
  group.add(a.group);

  // крыло B: x 0..T, z T..LZ+T — после поворота −90° локальный X → мировой Z
  const b = wallSurface({
    width: o.legZ, height: H, thickness: T, cols: 0, rows: 0,
  }, materials, { tile: 2 });
  b.group.rotation.y = -Math.PI / 2;
  b.group.position.set(T / 2, 0, T);
  group.add(b.group);

  // накладка на внешнее ребро угла + неон
  add(group, slab(T + 0.06, H, T + 0.06, metal, 1), 'CornerPost', (T + 0.06) / 2 - 0.03, H / 2, (T + 0.06) / 2 - 0.03);
  if (neon) {
    const n1 = slab(0.05, H * 0.86, 0.05, neon, 1);
    n1.castShadow = false;
    add(group, n1, 'CornerNeon', -0.02, H / 2, -0.02);
  }

  group.userData = { part: 'bld-corner', options: o, stats: partStats(group) };
  return group;
}

export const TRIM_DEFAULTS = {
  length: 3.0,        // длина планки, м
  height: 2.6,        // высота нащельника, м
  size: 0.08,         // ширина планки, м
  kind: 'seam',       // seam (нащельник) | skirting (плинтус) | cornice (отлив)
  rivets: true,       // заклёпки
};

/**
 * Нащельник: планка, закрывающая шов между соседними панелями.
 * Origin — левый конец планки в средней линии стены (центр по Y для нащельника),
 * длина в +X, толщина в Z. Ставится на стык двух стен.
 */
export function createTrimModule(options = {}, materials) {
  const o = { ...TRIM_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BuildingTrim';

  const metal = materials.metal || materials.frame;
  const L = Math.max(0.3, o.length);
  const s = Math.max(0.03, o.size);

  if (o.kind === 'skirting') {
    // плинтус: рейка у пола с капельницей
    add(group, slab(L, s * 1.6, s * 0.6, metal, 1.5), 'Skirting', L / 2, (s * 1.6) / 2 + 0.01, 0);
    add(group, slab(L, 0.03, s * 0.9, metal, 1.5), 'Skirting_Lip', L / 2, s * 1.6 + 0.02, 0);
  } else if (o.kind === 'cornice') {
    // отлив/карниз: капельник с выносом наружу (+Z)
    add(group, slab(L, s, 0.5, metal, 1.5), 'Cornice', L / 2, s / 2, 0.12);
    add(group, slab(L, s * 0.8, s * 0.6, metal, 1.5), 'Cornice_Band', L / 2, s + s * 0.4, 0.02);
  } else {
    // вертикальный нащельник по высоте стены
    add(group, slab(s, Math.max(0.4, o.height), Math.max(0.04, s * 0.6), metal, 1.5),
      'SeamBand', s / 2, Math.max(0.4, o.height) / 2, 0);
    // каннелюра-тень
    add(group, slab(s * 0.4, Math.max(0.4, o.height) - s * 1.4, 0.02, metal, 1.5),
      'SeamGroove', s / 2, Math.max(0.4, o.height) / 2, Math.max(0.04, s * 0.6) / 2 + 0.011);
  }

  if (o.rivets) {
    const n = Math.max(2, Math.round(L / 0.6));
    for (let i = 0; i < n; i++) {
      const x = i === 0 ? 0.12 : ((L - 0.12) * i) / (n - 1);
      add(group, new THREE.Mesh(chamferGeometry(0.05, 0.02, 0.05, 0.008), metal),
        `Rivet_${i}`, x, o.kind === 'skirting' ? s * 0.8 : (o.kind === 'cornice' ? s * 0.9 : 0.35), 0.06);
    }
  }

  group.userData = { part: 'bld-trim', options: o, stats: partStats(group) };
  return group;
}
