// ПАРТИЯ «ПОЖАРНАЯ ЛЕСТНИЦА» — вертикальная стремянка с дугами ограждения.
//
// Стойки уходят в стену (партия ставится вплотную к стене здания), перекладины —
// ступени, сверху дуги-полукольца для залезания.

import * as THREE from 'three';

import { boxUV, partStats, add, tubeGeometry, chamferGeometry } from './shared.js';

export const FIRE_LADDER_DEFAULTS = {
  height: 6.0,       // высота стремянки, м
  width: 0.5,        // ширина между стойками, м
  rungStep: 0.3,     // шаг перекладин, м
  rungRadius: 0.014,
  hoop: true,        // дуги ограждения
  hoopRadius: 0.35,  // радиус дуги, м
  hoopStep: 1.2,     // шаг дуг, м
  hoopStart: 2.2,    // высота первой дуги, м
  brackets: true,    // кронштейны к стене
  bracketStep: 1.5,
  wallOffset: 0.12,  // отступ от стены, м
};

/**
 * @param {{frame}} materials
 * @returns {THREE.Group}
 */
export function createFireLadder(options = {}, materials) {
  const o = { ...FIRE_LADDER_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'FireLadder';

  const scale = 1 / (o.frameTile || 0.5);
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, scale);
    return g;
  };

  const hw = o.width / 2;

  /* ------------------------------------------------------------ стойки -- */
  for (const s of [-1, 1]) {
    const g = box(0.05, o.height, 0.05);
    const post = new THREE.Mesh(g, materials.frame);
    add(group, post, `Rail_${s < 0 ? 'L' : 'R'}`, s * hw, o.height / 2, 0);
  }

  /* ------------------------------------------------------- перекладины -- */
  const rungs = Math.max(1, Math.floor(o.height / o.rungStep));
  for (let i = 1; i <= rungs; i++) {
    const y = i * o.rungStep;
    const g = tubeGeometry(o.width, o.rungRadius, 'x', 8);
    const rung = new THREE.Mesh(g, materials.frame);
    add(group, rung, `Rung_${i}`, 0, y, 0);
  }

  /* --------------------------------------------------------------- дуги -- */
  if (o.hoop) {
    for (let y = o.hoopStart; y <= o.height - 0.4; y += o.hoopStep) {
      const g = new THREE.TorusGeometry(o.hoopRadius, 0.016, 6, 16, Math.PI);
      boxUV(g, scale);
      const hoop = new THREE.Mesh(g, materials.frame);
      // дуга в вертикальной плоскости YZ: раскрыта в сторону стены (-Z)
      hoop.rotation.y = Math.PI / 2;
      hoop.position.set(0, y, -o.wallOffset);
      hoop.castShadow = true;
      hoop.name = `Hoop_${Math.round(y * 100)}`;
      group.add(hoop);
    }
  }

  /* --------------------------------------------------------- кронштейны -- */
  if (o.brackets) {
    for (let y = o.bracketStep; y <= o.height - 0.3; y += o.bracketStep) {
      for (const s of [-1, 1]) {
        const g = box(0.05, 0.05, o.wallOffset + 0.08);
        const br = new THREE.Mesh(g, materials.frame);
        add(group, br, `Bracket_${s < 0 ? 'L' : 'R'}_${Math.round(y * 100)}`,
          s * hw, y, -(o.wallOffset + 0.08) / 2 + 0.02);
      }
    }
  }

  group.userData = { part: 'fire-ladder', options: o, stats: partStats(group) };
  return group;
}
