// ПАРТИЯ «ОГРАЖДЕНИЕ ТЕРРАСЫ» — стойки + панель-решётка + поручень.
//
// Origin на уровне пола (y = 0) — префаб ставится на пол/плиту террасы.

import * as THREE from 'three';

import { boxUV, partStats, add, tubeGeometry, gratePanel, chamferGeometry } from './shared.js';

export const RAILING_DEFAULTS = {
  width: 2.0,        // длина ограждения, м
  height: 1.1,       // высота поручня над полом, м
  balusters: 9,      // число вертикальных стоек (включая крайние)
  infill: 'grate',   // grate | bars — заполнение между стойками
  topRail: 'round',  // round | box — поручень
  topRadius: 0.025,  // радиус круглого поручня, м
  railSize: 0.04,    // сечение квадратного поручня / нижней перекладины
  panelMode: 'alpha',
  grateCell: 0.1,
  grateThickness: 0.012,
  postSize: 0.05,
  base: false,
};

/**
 * @param {{frame, panel, panelSolid?}} materials
 * @returns {THREE.Group}
 */
export function createRailing(options = {}, materials) {
  const o = { ...RAILING_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Railing';

  const scale = 1 / (o.frameTile || 0.5);
  const grateScale = 1 / (o.grateTile || 0.8);
  const panelMat = o.panelMode === 'geo' && materials.panelSolid ? materials.panelSolid : materials.panel;
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, scale);
    return g;
  };

  const hw = o.width / 2;
  const n = Math.max(2, Math.round(o.balusters));
  const step = o.width / (n - 1);
  const postH = o.height - (o.topRail === 'round' ? o.topRadius * 2 : o.railSize);

  /* --------------------------------------------------------- стойки -- */
  for (let i = 0; i < n; i++) {
    const x = -hw + i * step;
    const post = new THREE.Mesh(box(o.postSize, postH, o.postSize), materials.frame);
    add(group, post, `Baluster_${i}`, x, postH / 2, 0);
    // опорная пластина — стойка не «втыкается» в пол
    const plate = new THREE.Mesh(box(o.postSize * 2.2, 0.012, o.postSize * 2.2), materials.frame);
    add(group, plate, `BalusterPlate_${i}`, x, 0.006, 0);
  }

  /* ------------------------------------------------ нижняя перекладина -- */
  const bottom = new THREE.Mesh(box(o.width, o.railSize, o.railSize), materials.frame);
  add(group, bottom, 'BottomRail', 0, o.railSize / 2, 0);

  /* --------------------------------------------------------- поручень -- */
  if (o.topRail === 'round') {
    const rail = new THREE.Mesh(tubeGeometry(o.width + o.postSize, o.topRadius, 'x', 14), materials.frame);
    add(group, rail, 'TopRail', 0, o.height - o.topRadius, 0);
  } else {
    const rail = new THREE.Mesh(box(o.width + o.postSize, o.railSize, o.railSize), materials.frame);
    add(group, rail, 'TopRail', 0, o.height - o.railSize / 2, 0);
  }

  /* ------------------------------------------------------ заполнение -- */
  const fillW = o.width - o.postSize;
  const fillH = o.height - o.railSize - (o.topRail === 'round' ? o.topRadius * 2 : o.railSize) - o.railSize;
  const fillY = o.railSize + fillH / 2;

  if (o.infill === 'bars') {
    const count = Math.max(2, Math.round(fillW / 0.12));
    const bw = fillW / count;
    for (let i = 0; i <= count; i++) {
      const bar = new THREE.Mesh(box(0.014, fillH, 0.014), materials.frame);
      add(group, bar, `InfillBar_${i}`, -fillW / 2 + i * bw, fillY, 0);
    }
  } else {
    const panel = gratePanel(fillW, fillH, {
      mode: o.panelMode, tile: o.grateTile || 0.8,
      cell: o.grateCell, thickness: o.grateThickness,
    }, panelMat);
    panel.name = 'InfillGrate';
    add(group, panel, 'InfillGrate', 0, fillY, 0);
  }

  group.userData = { part: 'railing', options: o, stats: partStats(group) };
  return group;
}
