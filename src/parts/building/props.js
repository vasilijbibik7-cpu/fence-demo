// МОДУЛИ ИЗ ПОЛИМЕРОВ + УЛИЧНЫЕ ПРОПСЫ (киберпанк).
//
//   • панель из тёмного поликарбоната (перегородка, козырёк, крыша);
//   • навес из поликарбоната на металлическом каркасе;
//   • торговый автомат (пластик + стеклянная витрина + неон);
//   • мусорный бак из пластика;
//   • висящие кабели;
//   • фонарь;
//   • участок улицы (асфальт, тротуар, бордюр, люк, разметка, лужи).

import * as THREE from 'three';

import { partStats, add, place } from '../shared.js';
import { slab, pipe, rng } from './common.js';

/* ------------------------------------------------ поликарбонатные панели -- */

export const POLY_PANEL_DEFAULTS = {
  width: 2.0,        // ширина, м
  height: 2.4,       // высота, м
  thickness: 0.012,  // толщина листа, м
  ribs: true,        // синусоидальные рёбра жёсткости
  frame: true,       // алюминиевая рамка по периметру
  frameSize: 0.035,
  ribStep: 0.18,     // шаг рёбер, м
};

/** Панель из тёмного поликарбоната (для перегородок, ограждений, крыш). */
export function createPolyPanel(options = {}, materials) {
  const o = { ...POLY_PANEL_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'PolyPanel';

  const poly = materials.poly;
  const metal = materials.metal || materials.frame;

  // лист
  const sheet = slab(o.width, o.height, o.thickness, poly, 1.5);
  add(group, sheet, 'Sheet', o.width / 2, o.height / 2, 0);

  // рёбра жёсткости
  if (o.ribs) {
    const n = Math.max(1, Math.round(o.width / o.ribStep));
    for (let i = 0; i <= n; i++) {
      const x = (o.width * i) / n;
      const rib = slab(0.03, o.height, o.thickness * 2.2, poly, 1.5);
      add(group, rib, `Rib_${i}`, x, o.height / 2, 0);
    }
  }

  // рамка
  if (o.frame) {
    const s = o.frameSize;
    add(group, slab(o.width + s, s, s, metal, 1), 'Frame_Top', o.width / 2, o.height + s / 2, 0);
    add(group, slab(o.width + s, s, s, metal, 1), 'Frame_Bottom', o.width / 2, -s / 2, 0);
    add(group, slab(s, o.height, s, metal, 1), 'Frame_Left', -s / 2, o.height / 2, 0);
    add(group, slab(s, o.height, s, metal, 1), 'Frame_Right', o.width + s / 2, o.height / 2, 0);
  }

  group.userData = { part: 'bld-poly-panel', options: o, stats: partStats(group) };
  return group;
}

export const POLY_SHELTER_DEFAULTS = {
  width: 2.6,        // ширина навеса, м
  depth: 1.4,        // вылет, м
  height: 2.4,       // высота стенки, м
  posts: 2,          // число стоек (2 или 4)
  polyThickness: 0.01,
  ribs: true,
  gutter: true,      // водосток
  brackets: true,    // кронштейны к стене
};

/** Навес/козырёк из поликарбоната на стальном каркасе. */
export function createPolyShelter(options = {}, materials) {
  const o = { ...POLY_SHELTER_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'PolyShelter';

  const poly = materials.poly;
  const metal = materials.metal || materials.frame;

  const posts = Math.max(2, Math.round(o.posts));
  for (let i = 0; i < posts; i++) {
    const x = (o.width * (i + 0.5)) / posts;
    const post = pipe(o.height, 0.035, 'y', metal, 1);
    add(group, post, `Post_${i}`, x, o.height / 2, o.depth - 0.08);
    if (o.brackets) {
      const br = slab(0.05, 0.05, o.depth, metal, 1);
      add(group, br, `Bracket_${i}`, x, o.height - 0.12, o.depth / 2, [0.12, 0, 0]);
    }
  }

  // обвязка
  add(group, slab(o.width, 0.06, 0.06, metal, 1), 'Beam_Front', o.width / 2, o.height, o.depth - 0.08);
  add(group, slab(o.width, 0.06, 0.06, metal, 1), 'Beam_Back', o.width / 2, o.height, 0.05);

  // поликарбонат
  const sheet = slab(o.width, o.polyThickness, o.depth, poly, 1.5);
  add(group, sheet, 'PolySheet', o.width / 2, o.height + 0.05, o.depth / 2);
  if (o.ribs) {
    const n = Math.max(2, Math.round(o.depth / 0.22));
    for (let i = 0; i <= n; i++) {
      const z = (o.depth * i) / n;
      const rib = slab(o.width, 0.03, 0.03, poly, 1.5);
      add(group, rib, `Rib_${i}`, o.width / 2, o.height + 0.07, z);
    }
  }

  // водосток
  if (o.gutter) {
    const g = pipe(o.width, 0.05, 'x', metal, 1);
    add(group, g, 'Gutter', o.width / 2, o.height - 0.02, o.depth + 0.03);
    const down = pipe(o.height, 0.04, 'y', metal, 1);
    add(group, down, 'Downpipe', o.width - 0.05, o.height / 2, o.depth + 0.03);
  }

  group.userData = { part: 'bld-poly-shelter', options: o, stats: partStats(group) };
  return group;
}

/* ------------------------------------------------------- торговый автомат -- */

export const VENDING_DEFAULTS = {
  width: 0.95,       // ширина, м
  height: 1.9,       // высота, м
  depth: 0.72,       // глубина, м
  shelves: 4,        // полок с товаром
  neon: true,        // неоновая витрина
  screen: true,      // экран с кнопками
  products: true,    // товар на полках
  body: 'plastic',   // plastic | metal
  seed: 5,
};

/** Торговый автомат: витрина с товаром, панель управления, лоток, неон. */
export function createVending(options = {}, materials) {
  const o = { ...VENDING_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'VendingMachine';

  const metal = materials.metal || materials.frame;
  const plastic = o.body === 'metal' ? metal : (materials.plastic || metal);
  const inner = materials.poly || plastic;
  const glow = materials.neon;
  const glass = materials.glass;
  const rand = rng(o.seed);
  const w = o.width, h = o.height, d = o.depth;
  const cx = w / 2;          // центр по X
  const zF = 0;              // фасад (origin — левый задний нижний угол)

  /* ---- корпус, цоколь с подсветкой ---- */
  add(group, slab(w, h - 0.12, d, plastic, 1.5), 'Body', cx, 0.12 + (h - 0.12) / 2, -d / 2);
  add(group, slab(w + 0.03, 0.12, d + 0.03, metal, 1), 'Plinth', cx, 0.06, -d / 2);
  if (o.neon) add(group, slab(w * 0.94, 0.025, 0.02, glow, 1), 'PlinthGlow', cx, 0.13, zF + 0.015);

  /* ---- верхний лайтбокс ---- */
  add(group, slab(w, 0.3, 0.16, metal, 1), 'SignBox', cx, h - 0.16, -0.06);
  if (o.neon) {
    add(group, slab(w * 0.9, 0.2, 0.02, glow, 1), 'SignGlow', cx, h - 0.16, 0.018);
    add(group, slab(w * 0.9, 0.025, 0.025, glow, 1), 'SignEdge', cx, h - 0.33, 0.02);
  }

  /* ---- витрина: тёмная задняя панель, полки, ценники, товар ---- */
  const dw = w * 0.62, dh = h * 0.62;
  const dx = w * 0.36, dy = h * 0.56;
  add(group, slab(dw, dh, 0.02, inner, 1), 'InnerBack', dx, dy, -0.055);
  const shelves = Math.max(1, Math.round(o.shelves));
  const shelfY0 = dy - dh / 2 + 0.07;
  const shelfStep = (dh - 0.14) / shelves;
  for (let i = 0; i < shelves; i++) {
    const sy = shelfY0 + i * shelfStep;
    add(group, slab(dw * 0.96, 0.018, 0.3, metal, 1), `Shelf_${i}`, dx, sy, -0.09);
    add(group, slab(dw * 0.9, 0.018, 0.018, glow, 1), `PriceRail_${i}`, dx, sy + 0.014, -0.05);
    if (o.products) {
      const n = 4 + Math.floor(rand() * 2);
      for (let k = 0; k < n; k++) {
        const pw = 0.05 + rand() * 0.045;
        const ph = 0.09 + rand() * 0.09;
        const px = dx - dw * 0.42 + ((k + 0.5) * dw * 0.84) / n;
        const isGlow = rand() < 0.22;
        add(group, slab(pw, ph, 0.07, isGlow ? glow : plastic, 1),
          `Product_${i}_${k}`, px, sy + ph / 2 + 0.012, -0.1);
      }
    }
  }

  /* ---- стекло двери и рама ---- */
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh), glass);
  pane.name = 'Glass';
  pane.position.set(dx, dy, zF + 0.002);
  group.add(pane);
  const fr = 0.035;
  add(group, slab(dw + fr * 2, fr, 0.06, metal, 1), 'DoorFrameTop', dx, dy + dh / 2 + fr / 2, zF - 0.01);
  add(group, slab(dw + fr * 2, fr, 0.06, metal, 1), 'DoorFrameBottom', dx, dy - dh / 2 - fr / 2, zF - 0.01);
  add(group, slab(fr, dh, 0.06, metal, 1), 'DoorFrameLeft', dx - dw / 2 - fr / 2, dy, zF - 0.01);
  add(group, slab(fr, dh, 0.06, metal, 1), 'DoorFrameRight', dx + dw / 2 + fr / 2, dy, zF - 0.01);
  add(group, slab(0.02, 0.22, 0.035, metal, 1), 'DoorHandle', dx + dw / 2 + 0.012, dy - 0.06, zF + 0.02);
  if (o.neon) {
    add(group, slab(dw + fr * 2, 0.018, 0.018, glow, 1), 'NeonTop', dx, dy + dh / 2 + fr + 0.02, zF + 0.03);
    add(group, slab(0.018, dh + fr * 2, 0.018, glow, 1), 'NeonL', dx - dw / 2 - fr - 0.02, dy, zF + 0.03);
    add(group, slab(0.018, dh + fr * 2, 0.018, glow, 1), 'NeonR', dx + dw / 2 + fr + 0.02, dy, zF + 0.03);
  }

  /* ---- панель управления справа ---- */
  const pw0 = w * 0.27;
  const px0 = w * 0.7;
  add(group, slab(pw0, h * 0.52, 0.03, metal, 1), 'Panel', px0 + pw0 / 2, h * 0.58, zF - 0.006);
  if (o.screen) {
    add(group, slab(pw0 * 0.84, 0.16, 0.02, glow, 1), 'Screen', px0 + pw0 / 2, h * 0.77, zF + 0.012);
    for (let r0 = 0; r0 < 4; r0++) {
      for (let c0 = 0; c0 < 3; c0++) {
        add(group, slab(pw0 * 0.18, 0.032, 0.018, metal, 1), `Key_${r0}_${c0}`,
          px0 + pw0 * (0.3 + c0 * 0.2), h * 0.63 - r0 * 0.052, zF + 0.012);
      }
    }
    add(group, slab(pw0 * 0.56, 0.05, 0.03, inner, 1), 'CardReader', px0 + pw0 / 2, h * 0.44, zF + 0.01);
    add(group, slab(0.03, 0.018, 0.018, glow, 1), 'CardLed', px0 + pw0 * 0.78, h * 0.44, zF + 0.022);
  }

  /* ---- лоток выдачи ---- */
  add(group, slab(w * 0.3, 0.16, 0.05, metal, 1), 'Tray', w * 0.42, h * 0.16, zF - 0.02);
  add(group, slab(w * 0.26, 0.1, 0.02, inner, 1), 'TrayFlap', w * 0.42, h * 0.17, zF + 0.008);

  /* ---- боковина: вентиляция и неон ---- */
  for (let i = 0; i < 4; i++) {
    add(group, slab(0.02, 0.03, d * 0.46, inner, 1), `Vent_${i}`, -0.008, h * (0.56 + i * 0.05), -d / 2);
  }
  if (o.neon) {
    add(group, slab(0.018, h * 0.78, 0.018, glow, 1), 'SideNeon', w + 0.008, h * 0.44, zF - 0.02);
  }

  group.userData = { part: 'bld-vending', options: o, stats: partStats(group) };
  return group;
}

/* -------------------------------------------------------------- мусорный бак -- */

export const BIN_DEFAULTS = {
  shape: 'square',   // square | round
  size: 0.55,        // сторона / диаметр, м
  height: 0.95,
  lid: true,
  wheels: true,
  label: true,       // светящаяся наклейка
  bags: true,        // торчащий пакет
};

/** Мусорный бак из пластика. */
export function createBin(options = {}, materials) {
  const o = { ...BIN_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Bin';

  const plastic = materials.plastic || materials.metal || materials.frame;
  const metal = materials.metal || materials.frame;
  const s = o.size;

  if (o.shape === 'round') {
    add(group, pipe(o.height, s / 2, 'y', plastic, 1.5), 'Body', 0, o.height / 2, 0);
  } else {
    add(group, slab(s, o.height, s, plastic, 1.5), 'Body', 0, o.height / 2, 0);
  }

  if (o.lid) {
    const lid = o.shape === 'round'
      ? pipe(0.06, s / 2 * 1.04, 'y', plastic, 1.5)
      : slab(s * 1.06, 0.06, s * 1.06, plastic, 1.5);
    add(group, lid, 'Lid', 0, o.height + 0.03, 0);
    add(group, slab(0.18, 0.05, 0.05, metal, 1), 'Handle', 0, o.height + 0.08, s * 0.4);
  }

  if (o.wheels) {
    for (const sx of [-1, 1]) {
      const wheel = pipe(0.1, 0.05, 'x', metal, 1);
      add(group, wheel, `Wheel_${sx > 0 ? 'R' : 'L'}`, sx * s * 0.36, 0.05, 0);
    }
  }

  if (o.label) {
    add(group, slab(s * 0.6, 0.12, 0.01, materials.neon, 1), 'Label', 0, o.height * 0.65, s / 2 + 0.005);
  }

  if (o.bags) {
    const bag = slab(0.25, 0.3, 0.2, plastic, 1);
    add(group, bag, 'Bag', 0.05, o.height + 0.2, 0.02, [0.3, 0.4, 0.2]);
  }

  group.userData = { part: 'bld-bin', options: o, stats: partStats(group) };
  return group;
}

/* ------------------------------------------------------------------ кабели -- */

export const CABLE_DEFAULTS = {
  count: 3,          // число кабелей
  span: 6.0,         // пролёт между опорами, м
  sag: 0.6,          // провисание, м
  radius: 0.018,
  drop: 3.0,         // высота подвеса, м
  brackets: true,
  seed: 9,
};

/** Висящие кабели/провода (CatmullRom-кривая + TubeGeometry). */
export function createCable(options = {}, materials) {
  const o = { ...CABLE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Cables';

  const metal = materials.metal || materials.frame;
  const rand = rng(o.seed);
  const count = Math.max(1, Math.round(o.count));

  for (let i = 0; i < count; i++) {
    const y = o.drop + (i % 2) * 0.12;
    const sag = o.sag * (0.7 + rand() * 0.6);
    const off = (i - (count - 1) / 2) * 0.09;
    const pts = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const x = t * o.span;
      const yy = y - Math.sin(t * Math.PI) * sag + off;
      pts.push(new THREE.Vector3(x, yy, off * 1.5));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, 24, o.radius, 6, false);
    const m = new THREE.Mesh(g, metal);
    m.name = `Cable_${i}`;
    m.castShadow = true;
    group.add(m);
  }

  if (o.brackets) {
    for (const x of [0.05, o.span - 0.05]) {
      add(group, slab(0.06, 0.18, 0.06, metal, 1), `Bracket_${x > 1 ? 'B' : 'A'}`, x, o.drop + 0.05, 0);
    }
  }

  group.userData = { part: 'bld-cable', options: o, stats: partStats(group) };
  return group;
}

/* ----------------------------------------------------------------- фонарь -- */

export const LAMP_DEFAULTS = {
  height: 4.2,        // высота стойки, м
  arm: 0.9,          // вынос кронштейна, м
  base: true,
  style: 'neon',     // neon | street | ring | flood | globe
  double: false,     // два плафона
};

/** Фонарь: стойка, кронштейн и плафон одного из пяти видов. */
export function createLamp(options = {}, materials) {
  const o = { ...LAMP_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Lamp';

  const metal = materials.metal || materials.frame;
  const glow = materials.neon || metal;
  const H = o.height;
  const arm = Math.max(o.double ? 0.35 : 0, o.arm);

  // труба-подкос/подвес: от точки к точке, без ручной тригонометрии
  const strut = (name, from, to, r = 0.022) => {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    if (len < 0.01) return;
    const m = pipe(len, r, 'z', metal, 1);
    add(group, m, name);
    place(m, from, to);
  };

  // стойка, опорная плита с анкерами и декоративный хомут
  add(group, pipe(H, 0.06, 'y', metal, 1), 'Pole', 0, H / 2, 0);
  if (o.base) {
    add(group, slab(0.34, 0.14, 0.34, metal, 1), 'Base', 0, 0.07, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        add(group, pipe(0.02, 0.012, 'y', metal, 1), `BaseBolt_${sx}_${sz}`, sx * 0.12, 0.15, sz * 0.12);
      }
    }
  }
  add(group, pipe(0.06, 0.075, 'y', metal, 1), 'Collar', 0, 1.15, 0);

  const sides = o.double ? [-1, 1] : [1];

  for (let i = 0; i < sides.length; i++) {
    const dir = sides[i];
    const z = arm * dir;

    if (arm > 0.12) {
      add(group, pipe(arm, 0.045, 'z', metal, 1), `Arm_${i}`, 0, H - 0.12, z / 2);
      strut(`Brace_${i}`, [0, H - 0.78, 0], [0, H - 0.12, z * 0.66], 0.02);
    }

    if (o.style === 'street') {
      // «кобра»: конус-козырёк, светящийся диск и обод
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.15, 0.2, 18, 1, true), metal);
      add(group, shade, `Shade_${i}`, 0, H - 0.24, z);
      add(group, pipe(0.025, 0.32, 'y', metal, 1), `ShadeCap_${i}`, 0, H - 0.15, z);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.014, 6, 24), metal);
      rim.rotation.x = -Math.PI / 2;
      add(group, rim, `ShadeRim_${i}`, 0, H - 0.335, z);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20), glow);
      lens.rotation.x = -Math.PI / 2;
      add(group, lens, `Lens_${i}`, 0, H - 0.342, z);
    } else if (o.style === 'ring') {
      // кольцевая люстра на трёх подвесах
      const ringY = H - 0.62;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 8, 26), glow);
      ring.rotation.x = -Math.PI / 2;
      add(group, ring, `Ring_${i}`, 0, ringY, z);
      for (let k = 0; k < 3; k++) {
        const a = Math.PI / 2 + (k * Math.PI * 2) / 3;
        strut(`Hanger_${i}_${k}`,
          [0, H - 0.12, z],
          [Math.cos(a) * 0.32, ringY, z + Math.sin(a) * 0.32], 0.006);
      }
      add(group, slab(0.16, 0.1, 0.12, metal, 1), `Driver_${i}`, 0, H - 0.17, z * 0.45);
    } else if (o.style === 'flood') {
      // прожектор: корпус с козырьком, наклонён вниз
      const head = new THREE.Group();
      head.name = `Flood_${i}`;
      head.position.set(0, H - 0.34, z);
      head.rotation.x = 0.32;
      add(head, slab(0.36, 0.26, 0.44, metal, 1), 'Housing', 0, 0, 0);
      add(head, new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), glow), 'Lens', 0, 0, 0.223);
      add(head, slab(0.4, 0.02, 0.14, metal, 1), 'Visor', 0, 0.15, 0.16);
      for (const sx of [-1, 1]) {
        add(head, slab(0.03, 0.16, 0.1, metal, 1), `Yoke_${sx}`, sx * 0.21, -0.02, -0.1);
      }
      group.add(head);
    } else if (o.style === 'globe') {
      // парковый шар в металлическом обруче
      const gy = H - 0.34;
      add(group, new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), glow), `Globe_${i}`, 0, gy, z);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.173, 0.012, 6, 22), metal);
      band.rotation.x = Math.PI / 2;
      add(group, band, `GlobeBand_${i}`, 0, gy, z);
      add(group, pipe(0.09, 0.09, 'y', metal, 1), `GlobeCollar_${i}`, 0, gy + 0.2, z);
      add(group, pipe(0.06, 0.022, 'y', metal, 1), `Finial_${i}`, 0, gy + 0.27, z);
    } else {
      // неоновая колба (по умолчанию)
      add(group, pipe(0.26, 0.1, 'y', glow, 1), `Lamp_${i}`, 0, H - 0.34, z);
      add(group, pipe(0.03, 0.115, 'y', metal, 1), `LampCap_${i}`, 0, H - 0.19, z);
      add(group, pipe(0.03, 0.11, 'y', metal, 1), `LampRim_${i}`, 0, H - 0.48, z);
    }
  }

  group.userData = { part: 'bld-lamp', options: o, stats: partStats(group) };
  return group;
}

/* ------------------------------------------------------------------ улица -- */

export const STREET_DEFAULTS = {
  width: 8.0,        // ширина улицы (по X), м
  length: 12.0,      // длина (по Z), м
  sidewalk: true,    // тротуар
  curb: true,
  manhole: true,
  lines: true,       // разметка
  puddles: 3,        // число луж
  seed: 13,
};

/** Участок улицы: асфальт, тротуар, бордюр, люк, разметка, лужи. */
export function createStreet(options = {}, materials) {
  const o = { ...STREET_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Street';

  const metal = materials.metal || materials.frame;
  const rand = rng(o.seed);
  const sw = o.sidewalk ? 1.6 : 0;

  // асфальт
  const asphalt = materials.asphalt || materials.surface || materials.frame;
  const road = slab(o.width, 0.04, o.length, asphalt, 4);
  add(group, road, 'Road', o.width / 2, 0.02, o.length / 2);

  // разметка
  if (o.lines) {
    const n = Math.floor(o.length / 3);
    for (let i = 0; i < n; i++) {
      const stripe = slab(0.14, 0.01, 1.4, materials.base || materials.frame, 2);
      add(group, stripe, `Line_${i}`, o.width / 2, 0.045, 1.5 + i * 3);
    }
  }

  // тротуар и бордюр
  if (o.sidewalk) {
    for (const side of [0, 1]) {
      const z = side ? o.length - sw / 2 : sw / 2;
      const walk = slab(o.width, 0.16, sw, materials.surface || materials.frame, 2);
      add(group, walk, `Sidewalk_${side ? 'B' : 'F'}`, o.width / 2, 0.08, z);
      if (o.curb) {
        add(group, slab(o.width, 0.18, 0.12, materials.surface || materials.frame, 2),
          `Curb_${side ? 'B' : 'F'}`, o.width / 2, 0.09, side ? sw - 0.06 : sw);
      }
    }
  }

  // люк
  if (o.manhole) {
    const lid = pipe(0.04, 0.32, 'y', metal, 1);
    add(group, lid, 'Manhole', o.width * 0.35, 0.05, o.length * 0.3);
  }

  // лужи
  const puddles = Math.max(0, Math.round(o.puddles));
  for (let i = 0; i < puddles; i++) {
    const puddle = new THREE.Mesh(
      new THREE.CircleGeometry(0.5 + rand() * 0.9, 16),
      materials.glass);
    puddle.name = `Puddle_${i}`;
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(rand() * o.width, 0.048, rand() * o.length);
    group.add(puddle);
  }

  group.userData = { part: 'bld-street', options: o, stats: partStats(group) };
  return group;
}

/* --------------------------------------------------------- шлагбаум -- */

export const BOOM_BARRIER_DEFAULTS = {
  length: 3.2,       // длина стрелы, м
  height: 1.05,      // высота оси стрелы, м
  open: 0,           // угол подъёма стрелы, ° (0 — опущена)
  stand: true,       // опора-стойка на конце стрелы
  neon: true,        // неоновые полосы на стреле
  body: 'metal',     // metal | plastic
};

/** Шлагбаум: тумба с приводом, стрела с неоном, опора на конце. */
export function createBoomBarrier(options = {}, materials) {
  const o = { ...BOOM_BARRIER_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'BoomBarrier';

  const metal = materials.metal || materials.frame;
  const body = o.body === 'plastic' ? (materials.plastic || metal) : metal;
  const glow = materials.neon;
  const L = Math.max(1, o.length);
  const H = Math.max(0.6, o.height);

  // тумба: цоколь, корпус, привод, хомут
  add(group, slab(0.52, 0.08, 0.52, metal, 1), 'Base', 0.17, 0.04, 0);
  add(group, slab(0.34, 0.82, 0.34, body, 1), 'Post', 0.17, 0.49, 0);
  add(group, slab(0.38, 0.05, 0.38, metal, 1), 'PostBand', 0.17, 0.9, 0);
  add(group, slab(0.3, 0.3, 0.4, metal, 1), 'Drive', 0.17, H, 0.02);
  add(group, slab(0.34, 0.04, 0.44, metal, 1), 'DriveCap', 0.17, H + 0.17, 0.02);
  if (o.neon && glow) {
    add(group, slab(0.02, 0.5, 0.02, glow, 1), 'PostNeon', 0.345, 0.55, 0.16);
  }

  // стрела: подгруппа с шарниром у привода
  const arm = new THREE.Group();
  arm.name = 'Arm';
  arm.position.set(0.2, H, 0.02);
  arm.rotation.z = (o.open * Math.PI) / 180;

  add(arm, slab(L, 0.1, 0.08, body, 1), 'Beam', L / 2, 0, 0);
  add(arm, slab(0.16, 0.18, 0.14, metal, 1), 'Hinge', 0.02, 0, 0);
  // светоотражающие/неоновые полосы по обеим граням
  if (o.neon && glow) {
    add(arm, slab(L * 0.88, 0.022, 0.022, glow, 1), 'NeonFront', L / 2, 0.02, 0.042);
    add(arm, slab(L * 0.88, 0.022, 0.022, glow, 1), 'NeonBack', L / 2, 0.02, -0.042);
  }
  // тёмные сегменты-накладки
  const segs = Math.max(3, Math.round(L / 0.8));
  for (let i = 1; i < segs; i++) {
    add(arm, slab(0.06, 0.112, 0.092, metal, 1), `Seg_${i}`, (L * i) / segs, 0, 0);
  }
  group.add(arm);

  // опора на конце стрелы
  if (o.stand) {
    const sx = 0.2 + L + 0.06;
    add(group, slab(0.22, 0.05, 0.22, metal, 1), 'StandBase', sx, 0.025, 0.02);
    add(group, slab(0.08, H - 0.08, 0.08, metal, 1), 'StandPost', sx, (H - 0.08) / 2, 0.02);
    // U-образная подставка
    for (const sz of [-1, 1]) {
      add(group, slab(0.06, 0.14, 0.02, metal, 1), `StandClaw_${sz}`, sx, H - 0.02, 0.02 + sz * 0.05);
    }
  }

  group.userData = { part: 'bld-boom-barrier', options: o, stats: partStats(group) };
  return group;
}

/* ------------------------------------------------------------ киоск -- */

export const KIOSK_DEFAULTS = {
  width: 2.6,        // ширина, м
  depth: 1.9,        // глубина, м
  height: 2.3,       // высота, м
  counter: true,     // окно с прилавком
  awning: true,      // маркиза над окном
  neon: true,        // неоновая подсветка
  sign: true,        // вывеска над окном
  door: 'side',      // side — дверь сбоку | none
};

/** Ларёк/киоск: корпус, окно с прилавком, маркиза, вывеска, неон. */
export function createKiosk(options = {}, materials) {
  const o = { ...KIOSK_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Kiosk';

  const metal = materials.metal || materials.frame;
  const surf = materials.surface || metal;
  const glow = materials.neon;
  const plastic = materials.plastic || surf;
  const W = Math.max(1.2, o.width);
  const D = Math.max(1.0, o.depth);
  const H = Math.max(1.8, o.height);
  const t = 0.08;               // толщина стен

  // пол и цоколь
  add(group, slab(W, 0.14, D, metal, 1), 'Plinth', W / 2, 0.07, -D / 2);
  add(group, slab(W - 2 * t, 0.04, D - 2 * t, surf, 1), 'Floor', W / 2, 0.15, -D / 2);

  // задняя и боковые стены
  add(group, slab(W, H, t, plastic, 1), 'BackWall', W / 2, H / 2, -D + t / 2);
  add(group, slab(t, H, D, plastic, 1), 'WallLeft', t / 2, H / 2, -D / 2);
  add(group, slab(t, H, D, plastic, 1), 'WallRight', W - t / 2, H / 2, -D / 2);

  // фасад с окном: полосы вокруг проёма
  const wx0 = W * 0.14, wx1 = W * 0.86;
  const wy0 = 1.05, wy1 = 1.95;
  const band = (x, y, bw, bh) => {
    if (bw > 0.01 && bh > 0.01) add(group, slab(bw, bh, t, plastic, 1), `Front_${x.toFixed(2)}`, x + bw / 2, y + bh / 2, -t / 2);
  };
  band(0, 0, W, wy0);
  band(0, wy1, W, H - wy1);
  band(0, wy0, wx0, wy1 - wy0);
  band(wx1, wy0, W - wx1, wy1 - wy0);

  // стекло окна
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(wx1 - wx0, wy1 - wy0), materials.glass);
  pane.name = 'Window';
  pane.position.set((wx0 + wx1) / 2, (wy0 + wy1) / 2, -0.005);
  group.add(pane);

  // внутренняя подсветка витрины (неоновые ленты под потолком окна и над прилавком)
  if (o.neon && glow) {
    add(group, slab((wx1 - wx0) * 0.9, 0.03, 0.03, glow, 1), 'WindowLightTop',
      (wx0 + wx1) / 2, wy1 - 0.06, -0.07);
    add(group, slab((wx1 - wx0) * 0.86, 0.02, 0.02, glow, 1), 'WindowLightLow',
      (wx0 + wx1) / 2, wy0 + 0.05, -0.07);
  }

  // прилавок и внутренняя полка
  if (o.counter) {
    add(group, slab(wx1 - wx0 + 0.2, 0.06, 0.34, surf, 1), 'Counter',
      (wx0 + wx1) / 2, wy0 + 0.03, 0.12);
    add(group, slab(wx1 - wx0 - 0.1, 0.03, 0.42, metal, 1), 'InnerShelf',
      (wx0 + wx1) / 2, 1.42, -0.38);
    if (o.neon && glow) {
      add(group, slab(wx1 - wx0, 0.02, 0.02, glow, 1), 'CounterNeon',
        (wx0 + wx1) / 2, wy0 - 0.02, 0.29);
    }
  }

  // вывеска над окном
  if (o.sign) {
    add(group, slab(W * 0.82, 0.34, 0.12, metal, 1), 'SignBox', W / 2, wy1 + 0.24, 0.02);
    if (o.neon && glow) {
      add(group, slab(W * 0.74, 0.22, 0.02, glow, 1), 'SignGlow', W / 2, wy1 + 0.24, 0.09);
    }
  }

  // маркиза
  if (o.awning) {
    const aw = slab(W * 0.92, 0.05, 0.95, surf, 1);
    add(group, aw, 'Awning', W / 2, wy1 + 0.02, 0.42);
    aw.rotation.x = -0.16;
    for (const sx of [-1, 1]) {
      const strut = pipe(0.9, 0.025, 'z', metal, 1);
      add(group, strut, `AwningStrut_${sx}`);
      place(strut, [W / 2 + sx * W * 0.4, wy1 + 0.02, 0.03], [W / 2 + sx * W * 0.4, wy1 - 0.12, 0.8]);
    }
    if (o.neon && glow) {
      add(group, slab(W * 0.86, 0.025, 0.025, glow, 1), 'AwningNeon', W / 2, wy1 - 0.02, 0.86);
    }
  }

  // дверь сбоку
  if (o.door === 'side') {
    add(group, slab(0.05, 1.95, 0.72, metal, 1), 'Door', W + 0.002, 0.975, -D * 0.42);
    add(group, slab(0.05, 0.06, 0.06, metal, 1), 'DoorHandle', W + 0.04, 1.0, -D * 0.42 + 0.28);
  }

  // крыша с козырьком и неоном
  add(group, slab(W + 0.24, 0.09, D + 0.24, metal, 1), 'Roof', W / 2, H + 0.045, -D / 2);
  if (o.neon && glow) {
    add(group, slab(W + 0.2, 0.022, 0.022, glow, 1), 'RoofNeon', W / 2, H - 0.01, 0.13);
  }

  group.userData = { part: 'bld-kiosk', options: o, stats: partStats(group) };
  return group;
}
