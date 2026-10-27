// МЕБЕЛЬ И ОБОРУДОВАНИЕ для модулей квартир/интерьеров.
//
// Всё из простых примитивов: кровать, стол, стул, кухонный блок, диван,
// стеллаж с коробками, серверная стойка, сантехника, ящики и бочки.

import * as THREE from 'three';

import { boxUV, add, tubeGeometry, chamferGeometry } from '../shared.js';

/** Кровать-койка: каркас, матрас, подушка, светильник. */
export function bed(materials, { w = 0.9, l = 2.0 } = {}) {
  const g = new THREE.Group();
  g.name = 'Bed';
  const metal = materials.metal || materials.frame;
  const surf = materials.furniture || materials.wall || materials.surface || materials.frame;

  // ножки
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      add(g, new THREE.Mesh(chamferGeometry(0.06, 0.2, 0.06, 0.012), metal), `Leg_${sx}_${sz}`,
        sx * (w / 2 - 0.09), 0.1, sz * (l / 2 - 0.09));
    }
  }
  add(g, new THREE.Mesh(chamferGeometry(w, 0.14, l, 0.02), metal), 'Frame', 0, 0.32, 0);
  const mattress = new THREE.Mesh(chamferGeometry(w - 0.05, 0.2, l - 0.05, 0.05, 1), surf);
  add(g, mattress, 'Mattress', 0, 0.49, 0);
  const pillow = new THREE.Mesh(chamferGeometry(w * 0.62, 0.13, 0.36, 0.04, 1), surf);
  add(g, pillow, 'Pillow', 0, 0.64, -l / 2 + 0.32);
  // изголовье
  add(g, new THREE.Mesh(chamferGeometry(w + 0.04, 0.55, 0.06, 0.02), metal), 'Headboard', 0, 0.55, -l / 2 - 0.01);
  return g;
}

/** Стол + стул. */
export function desk(materials, { w = 1.2, d = 0.6, h = 0.75, chair = true } = {}) {
  const g = new THREE.Group();
  g.name = 'Desk';
  const metal = materials.metal || materials.frame;
  const surf = materials.furniture || materials.wall || materials.surface || materials.frame;

  const top = new THREE.Mesh(chamferGeometry(w, 0.05, d), surf);
  boxUV(top.geometry, 1);
  add(g, top, 'Top', 0, h, 0);
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(chamferGeometry(0.05, h, 0.05), metal);
    boxUV(leg.geometry, 1);
    add(g, leg, `Leg_${sx > 0 ? 'R' : 'L'}`, sx * (w / 2 - 0.08), h / 2, d / 2 - 0.08);
    const leg2 = new THREE.Mesh(chamferGeometry(0.05, h, 0.05), metal);
    boxUV(leg2.geometry, 1);
    add(g, leg2, `Leg2_${sx > 0 ? 'R' : 'L'}`, sx * (w / 2 - 0.08), h / 2, -d / 2 + 0.08);
  }
  if (chair) {
    const seat = new THREE.Mesh(chamferGeometry(0.44, 0.07, 0.44, 0.03, 1), surf);
    add(g, seat, 'Chair_Seat', 0, 0.45, d / 2 + 0.35);
    const post = new THREE.Mesh(tubeGeometry(0.42, 0.03, 'y', 10), metal);
    add(g, post, 'Chair_Post', 0, 0.22, d / 2 + 0.35);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 14), metal);
    boxUV(base.geometry, 1);
    add(g, base, 'Chair_Base', 0, 0.03, d / 2 + 0.35);
    // спинка кресла
    const back = new THREE.Mesh(chamferGeometry(0.42, 0.42, 0.05, 0.02, 1), surf);
    add(g, back, 'Chair_Back', 0, 0.72, d / 2 + 0.57, [-0.12, 0, 0]);
  }
  return g;
}

/** Кухонный блок: тумбы, мойка, плита, холодильник. */
export function kitchen(materials, { len = 2.0, sink = true, hob = true, fridge = true } = {}) {
  const g = new THREE.Group();
  g.name = 'Kitchen';
  const metal = materials.metal || materials.frame;
  const surf = materials.furniture || materials.wall || materials.surface || materials.frame;

  const base = new THREE.Mesh(chamferGeometry(len, 0.85, 0.6), surf);
  boxUV(base.geometry, 1);
  add(g, base, 'Base', len / 2, 0.425, 0.3);

  const top = new THREE.Mesh(chamferGeometry(len, 0.06, 0.62, 0.015), metal);
  boxUV(top.geometry, 1);
  add(g, top, 'Counter', len / 2, 0.875, 0.3);

  // фасады тумб: двери с зазорами, ручками и цоколем
  const doors = Math.max(2, Math.round(len / 0.6));
  const dw = (len - 0.03 * (doors + 1)) / doors;
  for (let i = 0; i < doors; i++) {
    const x = 0.015 + dw / 2 + i * (dw + 0.03);
    const door = new THREE.Mesh(chamferGeometry(dw, 0.68, 0.022, 0.01), surf);
    boxUV(door.geometry, 1);
    add(g, door, `Door_${i}`, x, 0.48, 0.605);
    const handle = new THREE.Mesh(chamferGeometry(0.02, 0.14, 0.02, 0.006), metal);
    add(g, handle, `Handle_${i}`, x + dw / 2 - 0.045, 0.66, 0.625);
  }
  const plinth = new THREE.Mesh(chamferGeometry(len, 0.1, 0.04, 0.008), metal);
  add(g, plinth, 'Plinth', len / 2, 0.05, 0.57);

  if (sink) {
    const bowl = new THREE.Mesh(chamferGeometry(0.5, 0.05, 0.4), metal);
    boxUV(bowl.geometry, 1);
    add(g, bowl, 'Sink', 0.35, 0.87, 0.3);
    const tap = new THREE.Mesh(tubeGeometry(0.28, 0.015, 'y', 6), metal);
    boxUV(tap.geometry, 1);
    add(g, tap, 'Tap', 0.35, 1.0, 0.52);
  }
  if (hob) {
    const plate = new THREE.Mesh(chamferGeometry(0.55, 0.02, 0.45), metal);
    boxUV(plate.geometry, 1);
    add(g, plate, 'Hob', len - 0.5, 0.91, 0.3);
    for (let i = 0; i < 4; i++) {
      const burner = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 5, 10), metal);
      add(g, burner, `Burner_${i}`, len - 0.62 + (i % 2) * 0.24, 0.93, 0.18 + Math.floor(i / 2) * 0.22,
        [Math.PI / 2, 0, 0]);
    }
    // вытяжка
    const hood = new THREE.Mesh(chamferGeometry(0.7, 0.12, 0.5), metal);
    boxUV(hood.geometry, 1);
    add(g, hood, 'Hood', len - 0.5, 1.65, 0.3);
  }
  if (fridge) {
    const f = new THREE.Mesh(chamferGeometry(0.7, 1.8, 0.65), surf);
    boxUV(f.geometry, 1);
    add(g, f, 'Fridge', len + 0.35, 0.9, 0.32);
    const handle = new THREE.Mesh(chamferGeometry(0.04, 0.5, 0.04), metal);
    boxUV(handle.geometry, 1);
    add(g, handle, 'FridgeHandle', len + 0.05, 1.1, 0.02);
  }
  return g;
}

/** Диван. */
export function sofa(materials, { w = 1.8 } = {}) {
  const g = new THREE.Group();
  g.name = 'Sofa';
  const surf = materials.furniture || materials.wall || materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;

  const seat = new THREE.Mesh(chamferGeometry(w, 0.32, 0.8, 0.06, 1), surf);
  boxUV(seat.geometry, 1);
  add(g, seat, 'Seat', w / 2, 0.36, 0.4);
  const back = new THREE.Mesh(chamferGeometry(w, 0.52, 0.18, 0.07, 1), surf);
  boxUV(back.geometry, 1);
  add(g, back, 'Back', w / 2, 0.62, 0.05);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(chamferGeometry(0.14, 0.46, 0.78, 0.06, 1), surf);
    boxUV(arm.geometry, 1);
    add(g, arm, `Arm_${sx > 0 ? 'R' : 'L'}`, sx > 0 ? w - 0.07 : 0.07, 0.44, 0.4);
  }
  // подушки
  for (const sx of [-1, 1]) {
    const cushion = new THREE.Mesh(chamferGeometry(w * 0.4, 0.1, 0.62, 0.045, 1), surf);
    boxUV(cushion.geometry, 1);
    add(g, cushion, `Cushion_${sx > 0 ? 'R' : 'L'}`, w / 2 + sx * w * 0.22, 0.56, 0.42, [0.06, 0, 0]);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(chamferGeometry(0.05, 0.2, 0.05), metal);
      boxUV(leg.geometry, 1);
      add(g, leg, `Leg_${sx > 0 ? 'R' : 'L'}${sz > 0 ? 'B' : 'F'}`,
        sx > 0 ? w - 0.1 : 0.1, 0.1, 0.4 + sz * 0.3);
    }
  }
  return g;
}

/** Стеллаж с коробками/техникой. */
export function shelving(materials, { w = 1.2, h = 1.8, d = 0.4, levels = 3, boxes = true, seed = 1 } = {}) {
  const g = new THREE.Group();
  g.name = 'Shelving';
  const metal = materials.metal || materials.frame;
  const surf = materials.furniture || materials.wall || materials.surface || materials.frame;

  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(chamferGeometry(0.05, h, 0.05), metal);
    boxUV(post.geometry, 1);
    add(g, post, `Post_${sx > 0 ? 'R' : 'L'}`, sx > 0 ? w - 0.03 : 0.03, h / 2, d / 2 - 0.03);
  }
  for (let l = 1; l <= levels; l++) {
    const y = (h * l) / (levels + 1);
    const shelf = new THREE.Mesh(chamferGeometry(w, 0.04, d), metal);
    boxUV(shelf.geometry, 1);
    add(g, shelf, `Shelf_${l}`, w / 2, y, d / 2);
    if (boxes) {
      const n = 2 + (l % 2);
      for (let i = 0; i < n; i++) {
        const b = new THREE.Mesh(chamferGeometry(0.25, 0.2, 0.3), surf);
        boxUV(b.geometry, 1);
        add(g, b, `Box_${l}_${i}`, 0.2 + i * (w - 0.5) / n, y + 0.12, d / 2);
      }
    }
  }
  return g;
}

/** Серверная стойка с неоновыми индикаторами. */
export function serverRack(materials, { h = 2.0, w = 0.6, d = 0.9 } = {}) {
  const g = new THREE.Group();
  g.name = 'ServerRack';
  const metal = materials.metal || materials.frame;

  const body = new THREE.Mesh(chamferGeometry(w, h, d), metal);
  boxUV(body.geometry, 1);
  add(g, body, 'Body', w / 2, h / 2, d / 2);

  // юниты с лампами
  const units = Math.floor(h / 0.18);
  for (let i = 0; i < units; i++) {
    const y = 0.12 + i * 0.18;
    const unit = new THREE.Mesh(chamferGeometry(w * 0.9, 0.14, 0.04), metal);
    boxUV(unit.geometry, 1);
    add(g, unit, `Unit_${i}`, w / 2, y, 0.02);
    const led = new THREE.Mesh(chamferGeometry(w * 0.55, 0.02, 0.01), materials.neon);
    add(g, led, `LED_${i}`, w / 2, y + 0.04, 0.0);
  }
  return g;
}

/** Сантехника: тумба с раковиной, унитаз, душ/ванна. */
export function bathroom(materials, { sink = true, toilet = true, shower = false } = {}) {
  const g = new THREE.Group();
  g.name = 'Bathroom';
  const metal = materials.metal || materials.frame;
  const surf = materials.furniture || materials.wall || materials.surface || materials.frame;

  if (sink) {
    const cab = new THREE.Mesh(chamferGeometry(0.6, 0.6, 0.45), surf);
    boxUV(cab.geometry, 1);
    add(g, cab, 'SinkCab', 0.3, 0.3, 0.22);
    const bowl = new THREE.Mesh(chamferGeometry(0.5, 0.12, 0.36), metal);
    boxUV(bowl.geometry, 1);
    add(g, bowl, 'SinkBowl', 0.3, 0.63, 0.22);
    const tap = new THREE.Mesh(tubeGeometry(0.22, 0.012, 'y', 6), metal);
    boxUV(tap.geometry, 1);
    add(g, tap, 'Tap', 0.3, 0.78, 0.4);
    // зеркало с неоновой подсветкой
    const mirror = new THREE.Mesh(chamferGeometry(0.5, 0.7, 0.03), materials.glass);
    add(g, mirror, 'Mirror', 0.3, 1.35, 0.44);
    const glow = new THREE.Mesh(chamferGeometry(0.55, 0.75, 0.01), materials.neon);
    add(g, glow, 'MirrorGlow', 0.3, 1.35, 0.46);
  }
  if (toilet) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.36, 12), surf);
    boxUV(bowl.geometry, 1);
    add(g, bowl, 'ToiletBowl', 0.95, 0.18, 0.2);
    const tank = new THREE.Mesh(chamferGeometry(0.36, 0.45, 0.16), surf);
    boxUV(tank.geometry, 1);
    add(g, tank, 'ToiletTank', 0.95, 0.5, 0.08);
  }
  if (shower) {
    const tray = new THREE.Mesh(chamferGeometry(0.9, 0.08, 0.9), metal);
    boxUV(tray.geometry, 1);
    add(g, tray, 'ShowerTray', 1.6, 0.04, 0.45);
    const glass = new THREE.Mesh(chamferGeometry(0.9, 1.9, 0.04), materials.glass);
    add(g, glass, 'ShowerGlass', 1.6, 0.95, 0.9);
    const head = new THREE.Mesh(tubeGeometry(0.2, 0.02, 'y', 6), metal);
    boxUV(head.geometry, 1);
    add(g, head, 'ShowerHead', 1.6, 1.85, 0.5);
  }
  return g;
}

/** Ящики и бочки (склад/техпомещение). */
export function crates(materials, { count = 3, seed = 1 } = {}) {
  const g = new THREE.Group();
  g.name = 'Crates';
  const metal = materials.metal || materials.frame;
  const surf = materials.furniture || materials.wall || materials.surface || materials.frame;
  let s = seed;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  for (let i = 0; i < count; i++) {
    if (rnd() < 0.35) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.86, 12), metal);
      boxUV(barrel.geometry, 1);
      add(g, barrel, `Barrel_${i}`, rnd() * 1.2, 0.43, rnd() * 0.8);
    } else {
      const box = new THREE.Mesh(chamferGeometry(0.55, 0.4, 0.45), surf);
      boxUV(box.geometry, 1);
      add(g, box, `Crate_${i}`, rnd() * 1.2, 0.2, rnd() * 0.8);
    }
  }
  return g;
}

/** Плазменная панель / монитор на стене. */
export function screen(materials, { w = 1.0, h = 0.6, glow = true } = {}) {
  const g = new THREE.Group();
  g.name = 'Screen';
  const metal = materials.metal || materials.frame;
  const frame = new THREE.Mesh(chamferGeometry(w, h, 0.05), metal);
  boxUV(frame.geometry, 1);
  add(g, frame, 'Frame', 0, 0, 0);
  if (glow) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06), materials.neon);
    add(g, panel, 'Panel', 0, 0, -0.03);
  }
  return g;
}
