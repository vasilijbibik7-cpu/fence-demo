// ПАРТИЯ «СКАМЕЙКА / ЛАВКА» — стальной каркас + ламели (металл или дерево).

import * as THREE from 'three';

import { boxUV, partStats, add, tubeGeometry, chamferGeometry } from './shared.js';

export const BENCH_DEFAULTS = {
  length: 1.8,       // длина скамьи, м
  seatHeight: 0.45,  // высота сиденья, м
  seatDepth: 0.45,   // глубина сиденья, м
  backrest: true,    // спинка
  backHeight: 0.30,  // высота спинки над сиденьем, м
  slats: 5,          // число ламелей сиденья
  slatMaterial: 'wood', // wood | metal
  tube: 0.04,        // сечение каркаса
  legInset: 0.18,    // отступ ножек от краёв
  base: false,
};

/**
 * @param {{frame, wood?}} materials
 * @returns {THREE.Group}
 */
export function createBench(options = {}, materials) {
  const o = { ...BENCH_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Bench';

  const scale = 1 / (o.frameTile || 0.5);
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, scale);
    return g;
  };
  const slatMat = o.slatMaterial === 'wood' && materials.wood ? materials.wood : materials.frame;

  const hw = o.length / 2;
  const legX = [-(hw - o.legInset), hw - o.legInset];
  const legZ = o.seatDepth / 2 - 0.06;

  /* ------------------------------------------------------------- ножки -- */
  legX.forEach((x, i) => {
    for (const z of [-legZ, legZ]) {
      const leg = new THREE.Mesh(box(o.tube, o.seatHeight, o.tube), materials.frame);
      add(group, leg, `Leg_${i}_${z < 0 ? 'B' : 'F'}`, x, o.seatHeight / 2, z);
    }
    // царга (поперечина под сиденьем)
    const rail = new THREE.Mesh(box(o.tube, o.tube, legZ * 2), materials.frame);
    add(group, rail, `Stretcher_${i}`, x, o.seatHeight - 0.08, 0);
  });

  /* ------------------------------------------------------- ламели сиденья -- */
  const slats = Math.max(1, Math.round(o.slats));
  const slatW = (o.seatDepth - 0.02 * (slats - 1)) / slats;
  for (let i = 0; i < slats; i++) {
    const z = -o.seatDepth / 2 + slatW / 2 + i * (slatW + 0.02);
    const slat = new THREE.Mesh(box(o.length, 0.035, slatW), slatMat);
    add(group, slat, `SeatSlat_${i}`, 0, o.seatHeight, z);
  }

  /* ----------------------------------------------------------- спинка -- */
  if (o.backrest) {
    // стойки спинки — по краям и в середине, иначе ламели «висят»
    [legX[0], 0, legX[1]].forEach((x, i) => {
      const backPost = new THREE.Mesh(box(o.tube, o.backHeight + 0.12, o.tube), materials.frame);
      add(group, backPost, `BackPost_${i}`, x, o.seatHeight + (o.backHeight + 0.12) / 2 - 0.05, -legZ);
    });
    const backSlats = Math.max(1, Math.round(o.backHeight / 0.12));
    for (let i = 0; i < backSlats; i++) {
      const y = o.seatHeight + 0.12 + (i + 0.5) * (o.backHeight / backSlats);
      const slat = new THREE.Mesh(box(o.length, 0.03, o.backHeight / backSlats - 0.02), slatMat);
      add(group, slat, `BackSlat_${i}`, 0, y, -legZ);
    }
  }

  group.userData = { part: 'bench', options: o, stats: partStats(group) };
  return group;
}
