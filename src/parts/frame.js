// ПАРТИЯ «КАРКАС (ПРОФТРУБА)» — силовая конструкция из квадратной профтрубы.
//
// Умеет: ряд поперечных рам (bays), пояса по высоте, диагональные раскосы в
// вертикальных и горизонтальных плоскостях, фланцевые башмаки с анкерами,
// уголки- косынки в узлах. При bays=1 получается портал-рама.

import * as THREE from 'three';

import { boxUV, partStats, add, anchorOffsets, chamferGeometry } from './shared.js';

export const FRAME_DEFAULTS = {
  width: 3.0,       // пролёт вдоль X, м
  height: 2.2,      // высота вдоль Y, м
  depth: 1.0,       // глубина вдоль Z, м
  bays: 2,          // число поперечных рам вдоль X (1 = одна рама)
  levels: 2,        // горизонтальных поясов по высоте (2 = низ + верх)
  tubeSize: 0.06,   // сторона профтрубы, м
  braces: true,     // раскосы в вертикальных плоскостях (вразбежку)
  crossBraces: true,// раскосы в плоскости кровли (топорные связи)
  basePlates: true, // фланцевые башмаки с анкерами под стойками
  gussets: true,    // уголки-косынки в верхних узлах
  legEmbed: 0.1,    // заглубление стоек, м
};

/**
 * @param {{frame}} materials
 * @returns {THREE.Group}
 */
export function createFrame(options = {}, materials) {
  const o = { ...FRAME_DEFAULTS, ...options };
  const s = o.tubeSize;
  const scale = 1 / (o.frameTile || 0.5);
  const group = new THREE.Group();
  group.name = 'PipeFrame';

  const H = o.height;
  const hw = o.width / 2, hd = o.depth / 2;
  const bays = Math.max(1, Math.round(o.bays));
  const levels = Math.max(2, Math.round(o.levels));

  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, scale);
    return g;
  };
  const steel = (g) => new THREE.Mesh(g, materials.frame);

  /* ------------------------------------------------------- стойки (рамы) -- */
  const frameX = [];                       // X-координаты поперечных рам
  for (let b = 0; b < bays; b++) {
    frameX.push(bays === 1 ? 0 : -hw + (o.width * b) / (bays - 1));
  }

  frameX.forEach((x, b) => {
    // две стойки рамы (перед и зад)
    for (const z of [-hd, hd]) {
      const h = H + o.legEmbed;
      const leg = steel(box(s, h, s));
      add(group, leg, `Leg_${b}_${z < 0 ? 'F' : 'B'}`, x, h / 2 - o.legEmbed, z);

      // фланец + анкеры
      if (o.basePlates) {
        const p = Math.max(0.16, s * 2.6);
        const plate = steel(box(p, 0.014, p));
        add(group, plate, `BasePlate_${b}_${z < 0 ? 'F' : 'B'}`, x, 0.007, z);
        for (const [ax, az] of anchorOffsets(p)) {
          const bolt = steel(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 8));
          add(group, bolt, `Anchor_${b}_${z < 0 ? 'F' : 'B'}_${ax > 0 ? 'R' : 'L'}${az > 0 ? 'B' : 'F'}`,
            x + ax, 0.035, z + az);
        }
      }
    }
  });

  /* --------------------------------------------------------------- пояса -- */
  const beltY = (l) => (levels === 2 ? (l === 0 ? s : H - s / 2)
    : s / 2 + l * (H - s) / (levels - 1));

  for (let l = 0; l < levels; l++) {
    const y = beltY(l);
    // продольные балки вдоль X (по передней и задней стороне)
    for (const z of [-hd, hd]) {
      const beam = steel(box(o.width, s, s));
      add(group, beam, `BeamX_${l}_${z < 0 ? 'F' : 'B'}`, 0, y, z);
    }
    // поперечные балки вдоль Z в каждой раме
    frameX.forEach((x, b) => {
      const beam = steel(box(s, s, o.depth));
      add(group, beam, `BeamZ_${l}_${b}`, x, y, 0);
    });
  }

  /* -------------------------------------------------------------- раскосы -- */
  if (o.braces) {
    for (let l = 0; l < levels - 1; l++) {
      const y = beltY(l);
      const yTop = beltY(l + 1);
      const dy = yTop - y;
      const dir = l % 2 ? -1 : 1;
      const len = Math.hypot(o.width, dy) - s;
      const g = box(Math.max(len, s), s, s);
      for (const z of [-hd, hd]) {
        const brace = steel(g.clone());
        add(group, brace, `Brace_${l}_${z < 0 ? 'F' : 'B'}`, 0, (y + yTop) / 2, z, [0, 0, dir * Math.atan2(dy, o.width)]);
      }
    }
  }

  if (o.crossBraces && bays > 1) {
    // диагонали в плоскости кровли (между соседними рамами)
    const y = beltY(levels - 1) - s / 2;
    for (let b = 0; b < bays - 1; b++) {
      const x0 = frameX[b], x1 = frameX[b + 1];
      const dx = x1 - x0;
      const len = Math.hypot(dx, o.depth) - s;
      const g = box(Math.max(len, s), s, s);
      for (const dir of [1, -1]) {
        const brace = steel(g.clone());
        add(group, brace, `RoofBrace_${b}_${dir > 0 ? 'A' : 'B'}`,
          (x0 + x1) / 2, y, 0, [0, Math.atan2(dir * o.depth, dx), 0]);
      }
    }
  }

  /* --------------------------------------------------------- уголки узлов -- */
  if (o.gussets) {
    frameX.forEach((x, b) => {
      for (const z of [-hd, hd]) {
        const g = box(0.22, 0.012, 0.16);
        const gus = steel(g);
        add(group, gus, `Gusset_${b}_${z < 0 ? 'F' : 'B'}`, x, H - s - 0.01, z + (z < 0 ? 0.06 : -0.06), [0, 0, Math.PI / 4]);
      }
    });
  }

  group.userData = { part: 'frame', options: o, stats: partStats(group) };
  return group;
}
