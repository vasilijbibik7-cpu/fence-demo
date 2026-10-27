// ПАРТИЯ «СТЕЛЛАЖ» — складской gondol: стойки в два ряда + полки-балки.

import * as THREE from 'three';

import { boxUV, partStats, add, chamferGeometry } from './shared.js';

export const RACK_DEFAULTS = {
  bays: 3,          // число пролётов по длине
  bayWidth: 1.1,    // ширина пролёта, м
  depth: 0.6,       // глубина (в два ряда), м
  height: 2.0,      // высота стеллажа, м
  levels: 4,        // число ярусов
  uprightSize: 0.05,
  beamSize: 0.05,
  braces: true,     // связи жёсткости
  base: false,
};

/**
 * @param {{frame, base?}} materials
 * @returns {THREE.Group}
 */
export function createRack(options = {}, materials) {
  const o = { ...RACK_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Rack';

  const scale = 1 / (o.frameTile || 0.5);
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, scale);
    return g;
  };
  const steel = (g) => new THREE.Mesh(g, materials.frame);

  const bays = Math.max(1, Math.round(o.bays));
  const levels = Math.max(1, Math.round(o.levels));
  const length = bays * o.bayWidth;
  const hw = length / 2, hd = o.depth / 2;

  /* ------------------------------------------------------------ стойки -- */
  const postX = [];
  for (let i = 0; i <= bays; i++) postX.push(-hw + i * o.bayWidth);
  postX.forEach((x, i) => {
    for (const z of [-hd, hd]) {
      const post = steel(box(o.uprightSize, o.height, o.uprightSize));
      add(group, post, `Upright_${i}_${z < 0 ? 'B' : 'F'}`, x, o.height / 2, z);
      if (o.base && materials.base) {
        const bG = chamferGeometry(0.2, 0.06, 0.2);
        boxUV(bG, 0.5);
        add(group, new THREE.Mesh(bG, materials.base), `Base_${i}_${z < 0 ? 'B' : 'F'}`, x, 0.03, z);
      }
    }
  });

  /* -------------------------------------------------------------- полки -- */
  for (let l = 1; l <= levels; l++) {
    const y = (o.height / (levels + 0.4)) * l;
    for (const z of [-hd, hd]) {
      const beam = steel(box(length, o.beamSize, o.beamSize));
      add(group, beam, `Beam_${l}_${z < 0 ? 'B' : 'F'}`, 0, y, z);
    }
    // настил (доски-вставки между балками)
    const deck = steel(box(length, 0.015, o.depth - 0.08));
    add(group, deck, `Deck_${l}`, 0, y + o.beamSize / 2 + 0.008, 0);
  }

  /* ------------------------------------------------------------ связи -- */
  if (o.braces) {
    for (let i = 0; i < bays; i++) {
      const x0 = postX[i], x1 = postX[i + 1];
      const len = Math.hypot(o.bayWidth, o.height * 0.9);
      const g = box(len, o.beamSize * 0.7, o.beamSize * 0.7);
      for (const z of [-hd, hd]) {
        const br = steel(g.clone());
        add(group, br, `Brace_${i}_${z < 0 ? 'B' : 'F'}`,
          (x0 + x1) / 2, o.height * 0.45, z,
          [0, 0, (i % 2 ? 1 : -1) * Math.atan2(o.height * 0.9, o.bayWidth)]);
      }
    }
  }

  group.userData = { part: 'rack', options: o, stats: partStats(group) };
  return group;
}
