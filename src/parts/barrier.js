// ПАРТИЯ «БАРЬЕР» — парковочный отбойник/ограждение на трубе с ножками.

import * as THREE from 'three';

import { boxUV, partStats, add, tubeGeometry, chamferGeometry } from './shared.js';

export const BARRIER_DEFAULTS = {
  length: 2.0,      // длина барьера, м
  height: 0.6,      // высота поручня над землёй, м
  tube: 0.06,       // диаметр трубы, м
  legs: 2,          // число ножек
  legTube: 0.05,
  basePlate: true,  // опорные пластины
  bar: false,       // нижний горизонтальный брусок
};

/**
 * @param {{frame}} materials
 * @returns {THREE.Group}
 */
export function createBarrier(options = {}, materials) {
  const o = { ...BARRIER_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Barrier';

  const scale = 1 / (o.frameTile || 0.5);
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, scale);
    return g;
  };

  /* ------------------------------------------------------------ поручень -- */
  const rail = new THREE.Mesh(tubeGeometry(o.length, o.tube / 2, 'x', 14), materials.frame);
  add(group, rail, 'TopRail', 0, o.height, 0);

  /* --------------------------------------------------------------- ноги -- */
  const legs = Math.max(2, Math.round(o.legs));
  for (let i = 0; i < legs; i++) {
    const x = legs === 1 ? 0 : -o.length / 2 + 0.12 + (o.length - 0.24) * (i / (legs - 1));
    const leg = new THREE.Mesh(tubeGeometry(o.height, o.legTube / 2, 'y', 10), materials.frame);
    add(group, leg, `Leg_${i}`, x, o.height / 2, 0);
    if (o.basePlate) {
      const plate = new THREE.Mesh(box(0.16, 0.012, 0.16), materials.frame);
      add(group, plate, `BasePlate_${i}`, x, 0.006, 0);
    }
  }

  /* --------------------------------------------------- нижний брусок -- */
  if (o.bar) {
    const bar = new THREE.Mesh(box(o.length - 0.1, 0.06, 0.04), materials.frame);
    add(group, bar, 'BottomBar', 0, 0.25, 0);
  }

  group.userData = { part: 'barrier', options: o, stats: partStats(group) };
  return group;
}
