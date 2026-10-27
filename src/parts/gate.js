// ПАРТИЯ «КАЛИТКА И ВОРОТА» — распашные створки на петлях.
//
// Ключевая особенность для Unity: каждая створка — отдельная подгруппа Leaf_N,
// чей origin лежит на оси петель (вертикальная ось у столба). В Unity достаточно
// повернуть transform створки вокруг Y — и она откроется правильно.
// Параметр openAngle открывает створки прямо в демо (визуализация).

import * as THREE from 'three';

import { boxUV, partStats, frameRect, add, chamferGeometry } from './shared.js';

export const GATE_DEFAULTS = {
  leaves: 1,          // 1 = калитка, 2 = ворота
  leafWidth: 1.0,     // ширина одной створки, м
  height: 2.0,        // высота, м
  postSize: 0.09,
  frameSize: 0.045,   // сечение рамки створки, м
  hingeClear: 0.035,  // зазор створки до столба, м
  hingeCount: 3,      // петель на створку
  hingeY: 0.35,       // высота средней петли = ось pivot створки, м
  bottomClear: 0.05,  // просвет под створкой, м
  topGap: 0.05,       // просвет над створкой, до верха столба
  panelMode: 'alpha', // alpha | geo
  grateCell: 0.1,
  grateThickness: 0.014,
  brace: true,        // диагональное усиление створки
  handle: true,       // ручка и защёлка на свободном крае
  gussets: true,      // уголки-косынки в углах рамки
  openAngle: 0,       // угол открытия створок, deg (для превью)
  base: true,
  baseSize: 0.34,
  baseHeight: 0.14,
};

/**
 * @param {{frame, panel, panelSolid?, base?}} materials
 * @returns {THREE.Group}
 */
export function createGate(options = {}, materials) {
  const o = { ...GATE_DEFAULTS, ...options };
  const leaves = Math.max(1, Math.round(o.leaves));
  const group = new THREE.Group();
  group.name = leaves > 1 ? 'Gate' : 'Wicket';

  const frameScale = 1 / (o.frameTile || 0.5);
  const grateScale = 1 / (o.grateTile || 0.8);
  const panelMat = o.panelMode === 'geo' && materials.panelSolid ? materials.panelSolid : materials.panel;

  const postSpan = leaves * o.leafWidth + (leaves + 1) * o.postSize + (leaves + 1) * 2 * o.hingeClear;
  const leafH = o.height - o.topGap - o.bottomClear;
  const postH = o.height + 0.1;
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, frameScale);
    return g;
  };

  /* ----------------------------------------------------------- столбы -- */
  const postX = (i) => -postSpan / 2 + o.postSize / 2
    + i * (o.postSize + o.leafWidth + 2 * o.hingeClear);

  for (let i = 0; i <= leaves; i++) {
    const x = postX(i);
    const post = new THREE.Mesh(box(o.postSize, postH, o.postSize), materials.frame);
    add(group, post, `Post_${i}`, x, postH / 2 - 0.05, 0);

    const cap = new THREE.Mesh(box(o.postSize * 1.06, 0.018, o.postSize * 1.06), materials.frame);
    add(group, cap, `PostCap_${i}`, x, o.height + 0.009, 0);

    if (o.base && materials.base) {
      const bG = chamferGeometry(o.baseSize, o.baseHeight, o.baseSize);
      boxUV(bG, 0.5);
      const base = new THREE.Mesh(bG, materials.base);
      add(group, base, `Base_${i}`, x, o.baseHeight / 2 - 0.02, 0);
    }
  }

  /* ---------------------------------------------------------- створки -- */
  for (let n = 0; n < leaves; n++) {
    const hingeOnLeft = n % 2 === 0;
    const w = o.leafWidth;
    const leaf = new THREE.Group();
    leaf.name = `Leaf_${n + 1}`;
    // ось петель: центр столба, петля посередине
    leaf.position.set(hingeOnLeft ? postX(n) : postX(n + 1), o.hingeY, 0);

    const ex = (hingeOnLeft ? 1 : -1) * (o.postSize / 2 + o.hingeClear + w / 2);
    const y0 = o.bottomClear - o.hingeY;

    // рамка створки
    const frame = frameRect(w, leafH, o.frameSize, frameScale);
    frame.children.forEach((m, i) => {
      m.material = materials.frame;
      m.castShadow = true;
      m.receiveShadow = true;
      m.position.x += ex;
      m.position.y += y0 + leafH / 2;
      m.name = `Leaf_${n + 1}_FramePart_${i}`;
    });
    leaf.add(frame);

    // уголки-косынки в углах
    if (o.gussets) {
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const g = box(0.16, 0.01, 0.12);
        const gus = new THREE.Mesh(g, materials.frame);
        add(leaf, gus, `Leaf_${n + 1}_Gusset_${sx > 0 ? 'R' : 'L'}${sy > 0 ? 'T' : 'B'}`,
          ex + sx * (w / 2 - 0.08), y0 + leafH / 2 + sy * (leafH / 2 - 0.08), 0.03,
          [0, 0, Math.PI / 4]);
      }
    }

    // диагональное усиление
    if (o.brace) {
      const dy = leafH - o.frameSize * 2;
      const len = Math.hypot(w - o.frameSize * 2, dy);
      const g = box(len, o.frameSize * 0.8, o.frameSize * 0.8);
      const br = new THREE.Mesh(g, materials.frame);
      add(leaf, br, `Leaf_${n + 1}_Brace`, ex, y0 + leafH / 2, 0,
        [0, 0, (hingeOnLeft ? 1 : -1) * Math.atan2(dy, w - o.frameSize * 2)]);
    }

    // заполнение — та же решётка, что в заборе
    const fillW = w - o.frameSize * 2;
    const fillH = leafH - o.frameSize * 2;
    const fillY = y0 + leafH / 2;

    if (o.panelMode === 'geo') {
      const nx = Math.max(1, Math.round(fillW / o.grateCell));
      const ny = Math.max(1, Math.round(fillH / o.grateCell));
      const stepX = fillW / nx, stepY = fillH / ny;
      const parts = [];
      for (let i = 0; i <= nx; i++) {
        parts.push(chamferGeometry(o.grateThickness, fillH, o.grateThickness, 0.003)
          .translate(ex - fillW / 2 + i * stepX, fillY, 0));
      }
      for (let j = 0; j <= ny; j++) {
        parts.push(chamferGeometry(fillW, o.grateThickness, o.grateThickness, 0.003)
          .translate(ex, fillY - fillH / 2 + j * stepY, 0));
      }
      parts.forEach((g, i) => {
        boxUV(g, grateScale);
        const bar = new THREE.Mesh(g, panelMat);
        add(leaf, bar, `Leaf_${n + 1}_Bar_${i}`);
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
      add(leaf, fill, `Leaf_${n + 1}_Fill`, ex, y0 + leafH / 2, 0);
    }

    // ручка и защёлка на свободном крае
    if (o.handle) {
      const hx = ex + (hingeOnLeft ? 1 : -1) * (w / 2 - 0.07);
      const plate = new THREE.Mesh(box(0.03, 0.16, 0.01), materials.frame);
      add(leaf, plate, `Leaf_${n + 1}_HandlePlate`, hx, y0 + leafH * 0.5, 0.03);
      const bar = new THREE.Mesh(box(0.02, 0.02, 0.11), materials.frame);
      add(leaf, bar, `Leaf_${n + 1}_Handle`, hx, y0 + leafH * 0.5, 0.09);
      const latch = new THREE.Mesh(box(0.05, 0.05, 0.16), materials.frame);
      add(leaf, latch, `Leaf_${n + 1}_Latch`, hx, y0 + leafH - 0.12, 0.06);
    }

    // ---------- петли ----------
    const hingeBottom = o.bottomClear + 0.10;
    const hingeTop = o.height - o.topGap - 0.10;
    for (let m = 0; m < o.hingeCount; m++) {
      const frac = o.hingeCount > 1 ? m / (o.hingeCount - 1) : 0.5;
      const y = hingeBottom + (hingeTop - hingeBottom) * frac;
      const yStep = y - o.hingeY;

      // палец петли на столбе
      const pinG = new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8);
      boxUV(pinG, frameScale);
      const pin = new THREE.Mesh(pinG, materials.frame);
      add(group, pin, `HingePoster_${n + 1}_${m}`, hingeOnLeft ? postX(n) : postX(n + 1), y + 0.07, o.hingeClear);

      // планка петли на створке (двигается вместе со створкой)
      const strap = new THREE.Mesh(box(0.09, 0.026, 0.02), materials.frame);
      add(leaf, strap, `Leaf_${n + 1}_Hinge_${m}`,
        ex + (hingeOnLeft ? -1 : 1) * (w / 2 - 0.03), yStep, o.hingeClear - 0.01);
    }

    // угол открытия (превью)
    if (o.openAngle) {
      leaf.rotation.y = (hingeOnLeft ? 1 : -1) * THREE.MathUtils.degToRad(o.openAngle);
    }

    group.add(leaf);
  }

  group.userData = { part: 'gate', options: o, stats: partStats(group) };
  return group;
}
