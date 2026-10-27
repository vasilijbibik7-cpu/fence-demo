// ПАРТИЯ «ОТКАТНЫЕ ВОРОТА» — полотно на роликах по направляющей.
//
// Устройство: неподвижная стойка проёма, направляющая (рельс) на земле, тележки
// с роликами на полотне, консоль вылета за проём (противовес).
// Полотно — подгруппа Leaf_1 с origin в точке тележек: сдвиг вдоль X открывает ворота.

import * as THREE from 'three';

import { boxUV, partStats, add, frameRect, chamferGeometry } from './shared.js';

export const SLIDING_GATE_DEFAULTS = {
  width: 3.0,        // ширина проёма (перекрывается полотном), м
  height: 2.0,       // высота полотна, м
  overhang: 0.6,     // вылет полотна за проём (противовес), м
  openOffset: 0,     // сдвиг полотна вдоль X, м (0 = закрыто)
  wheelRadius: 0.05, // радиус ролика, м
  carts: 2,          // число тележек (2 = одна на краю, 4 = две)
  railSize: 0.07,    // сечение направляющей, м
  railHeight: 0.05,  // высота направляющей над землёй, м
  postSize: 0.09,
  frameSize: 0.05,
  panelMode: 'alpha',
  grateCell: 0.1,
  grateThickness: 0.014,
  guideRail: true,
  stops: true,
  base: true,
  baseSize: 0.34,
  baseHeight: 0.14,
};

/**
 * @param {{frame, panel, panelSolid?, base?}} materials
 * @returns {THREE.Group}
 */
export function createSlidingGate(options = {}, materials) {
  const o = { ...SLIDING_GATE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'SlidingGate';

  const frameScale = 1 / (o.frameTile || 0.5);
  const grateScale = 1 / (o.grateTile || 0.8);
  const panelMat = o.panelMode === 'geo' && materials.panelSolid ? materials.panelSolid : materials.panel;
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, frameScale);
    return g;
  };

  const railLen = o.width + o.overhang + 0.9;
  const leafW = o.width + o.overhang;      // полотно длиннее проёма
  const leafH = o.height;

  /* ------------------------------------------- неподвижная стойка проёма -- */
  const postH = o.height + 0.1;
  const post = new THREE.Mesh(box(o.postSize, postH, o.postSize), materials.frame);
  add(group, post, 'Post_0', 0, postH / 2 - 0.05, 0);
  const cap = new THREE.Mesh(box(o.postSize * 1.06, 0.018, o.postSize * 1.06), materials.frame);
  add(group, cap, 'PostCap_0', 0, o.height + 0.009, 0);
  if (o.base && materials.base) {
    const bG = chamferGeometry(o.baseSize, o.baseHeight, o.baseSize);
    boxUV(bG, 0.5);
    add(group, new THREE.Mesh(bG, materials.base), 'Base_0', 0, o.baseHeight / 2 - 0.02, 0);
  }

  /* --------------------------------------------------------- направляющая -- */
  if (o.guideRail) {
    const rail = new THREE.Mesh(box(railLen, o.railSize, o.railSize), materials.frame);
    add(group, rail, 'GuideRail', railLen / 2 - 0.15, o.railHeight / 2, 0);
    // подкладки под рельс
    for (let i = 0; i <= 4; i++) {
      const pad = new THREE.Mesh(box(0.12, 0.02, o.railSize + 0.06), materials.frame);
      add(group, pad, `RailPad_${i}`, (railLen - 0.3) * (i / 4) + 0.15, 0.01, 0);
    }
    if (o.stops) {
      for (const [x, name] of [[0.02, 'Start'], [railLen - 0.2, 'End']]) {
        const stop = new THREE.Mesh(box(0.06, o.railSize + 0.06, o.railSize + 0.06), materials.frame);
        add(group, stop, `RailStop_${name}`, x, (o.railSize + 0.06) / 2, 0);
      }
    }
  }

  /* --------------------------------------------------------------- полотно -- */
  const leaf = new THREE.Group();
  leaf.name = 'Leaf_1';
  // origin полотна = тележки (край со стороны проёма)
  const cartX = o.width + o.openOffset;
  leaf.position.set(cartX, 0, 0);

  // рама полотна: стойки + верхняя/нижняя перекладины (в плоскости XZ, полотно стоит в YZ)
  const stileH = leafH;
  for (const [x, name] of [[0, 'Hinge'], [-leafW + 0.05, 'Free']]) {
    const stile = new THREE.Mesh(box(o.frameSize, stileH, o.frameSize), materials.frame);
    add(leaf, stile, `Leaf_1_Stile_${name}`, x, stileH / 2, 0);
  }
  for (const [y, name] of [[o.frameSize / 2, 'Bottom'], [leafH - o.frameSize / 2, 'Top']]) {
    const rail = new THREE.Mesh(box(leafW, o.frameSize, o.frameSize), materials.frame);
    add(leaf, rail, `Leaf_1_Rail_${name}`, -leafW / 2 + 0.025, y, 0);
  }

  // заполнение
  const fillW = leafW - o.frameSize * 2;
  const fillH = leafH - o.frameSize * 2;
  if (o.panelMode === 'geo') {
    const nx = Math.max(1, Math.round(fillW / o.grateCell));
    const ny = Math.max(1, Math.round(fillH / o.grateCell));
    const stepX = fillW / nx, stepY = fillH / ny;
    const parts = [];
    for (let i = 0; i <= nx; i++) {
      parts.push(chamferGeometry(o.grateThickness, fillH, o.grateThickness, 0.003)
        .translate(-leafW / 2 + 0.05 + i * stepX, leafH / 2, 0));
    }
    for (let j = 0; j <= ny; j++) {
      parts.push(chamferGeometry(fillW, o.grateThickness, o.grateThickness, 0.003)
        .translate(-leafW / 2 + 0.025, leafH / 2 - fillH / 2 + j * stepY, 0));
    }
    parts.forEach((g, i) => {
      boxUV(g, grateScale);
      add(leaf, new THREE.Mesh(g, panelMat), `Leaf_1_Bar_${i}`);
    });
  } else {
    const plane = new THREE.PlaneGeometry(fillW, fillH);
    const pos = plane.attributes.position;
    const uv = plane.attributes.uv;
    for (let k = 0; k < pos.count; k++) {
      uv.setXY(k, (pos.getX(k) + fillW / 2) * grateScale, (pos.getY(k) + fillH / 2) * grateScale);
    }
    uv.needsUpdate = true;
    const fill = new THREE.Mesh(plane, panelMat);
    add(leaf, fill, 'Leaf_1_Fill', -leafW / 2 + 0.025, leafH / 2, 0);
  }

  /* ------------------------------------------------- тележки с роликами -- */
  const cartXs = o.carts >= 4 ? [0, -leafW + 0.3] : [0];
  cartXs.forEach((cx, ci) => {
    // кронштейн от полотна вниз
    const leg = new THREE.Mesh(box(0.05, leafH * 0.32, 0.05), materials.frame);
    add(leaf, leg, `Cart_${ci}_Leg`, cx, leafH * 0.16 + o.wheelRadius * 2, 0);
    // корпус тележки
    const body = new THREE.Mesh(box(0.1, 0.06, 0.16), materials.frame);
    add(leaf, body, `Cart_${ci}_Body`, cx, o.wheelRadius * 2 + 0.03, 0);
    // ролики (ось Z)
    for (const wz of [-0.06, 0.06]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(o.wheelRadius, o.wheelRadius, 0.04, 14), materials.frame);
      add(leaf, wheel, `Cart_${ci}_Wheel_${wz > 0 ? 'B' : 'F'}`, cx, o.wheelRadius, wz,
        [Math.PI / 2, 0, 0]);
    }
  });

  group.add(leaf);

  group.userData = { part: 'sliding-gate', options: o, stats: partStats(group) };
  return group;
}
