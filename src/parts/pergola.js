// ПАРТИЯ «ПЕРГОЛА / НАВЕС» — каркас из профильной трубы с решётчатой крышей.
//
// Крыша — та же панель-решётка, что и в заборе, но уложенная горизонтально.

import * as THREE from 'three';

import { boxUV, partStats, add, gratePanel, chamferGeometry } from './shared.js';

export const PERGOLA_DEFAULTS = {
  width: 3.0,       // пролёт вдоль X, м
  depth: 2.0,       // вылет вдоль Z, м
  height: 2.4,      // высота стенки (до низа балок), м
  bays: 2,          // число пролётов по ширине
  postSize: 0.09,   // стойка
  beamSize: 0.08,   // продольная балка
  rafterSize: 0.05, // стропило поперёк
  rafterStep: 0.5,  // шаг стропил, м
  roof: 'grate',    // grate | none
  slope: 0,         // наклон крыши, deg (0 = плоско)
  panelMode: 'alpha',
  grateCell: 0.1,
  grateThickness: 0.016,
  base: true,
  baseSize: 0.34,
  baseHeight: 0.14,
};

/**
 * @param {{frame, panel, panelSolid?, base?}} materials
 * @returns {THREE.Group}
 */
export function createPergola(options = {}, materials) {
  const o = { ...PERGOLA_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Pergola';

  const scale = 1 / (o.frameTile || 0.5);
  const panelMat = o.panelMode === 'geo' && materials.panelSolid ? materials.panelSolid : materials.panel;
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, scale);
    return g;
  };

  const hw = o.width / 2, hd = o.depth / 2;
  const bays = Math.max(1, Math.round(o.bays));
  const postX = [];
  for (let i = 0; i <= bays; i++) {
    postX.push(bays === 1 ? 0 : -hw + (o.width * i) / bays);
  }

  /* ------------------------------------------------------------- стойки -- */
  postX.forEach((x, i) => {
    for (const z of [-hd, hd]) {
      const post = new THREE.Mesh(box(o.postSize, o.height, o.postSize), materials.frame);
      add(group, post, `Post_${i}_${z < 0 ? 'F' : 'B'}`, x, o.height / 2, z);
      if (o.base && materials.base) {
        const bG = chamferGeometry(o.baseSize, o.baseHeight, o.baseSize);
        boxUV(bG, 0.5);
        add(group, new THREE.Mesh(bG, materials.base), `Base_${i}_${z < 0 ? 'F' : 'B'}`, x, o.baseHeight / 2 - 0.02, z);
      }
    }
  });

  /* ------------------------------------------------- продольные балки -- */
  const beamY = o.height + o.beamSize / 2;
  for (const z of [-hd, hd]) {
    const beam = new THREE.Mesh(box(o.width + o.postSize, o.beamSize, o.beamSize), materials.frame);
    add(group, beam, `Beam_${z < 0 ? 'F' : 'B'}`, 0, beamY, z);
  }

  /* ----------------------------------------------------------- стропило -- */
  const rafterCount = Math.max(2, Math.round(o.depth / o.rafterStep) + 1);
  for (let i = 0; i < rafterCount; i++) {
    const z = -hd + (o.depth * i) / (rafterCount - 1);
    const rafter = new THREE.Mesh(box(o.width + o.postSize, o.rafterSize, o.rafterSize), materials.frame);
    add(group, rafter, `Rafter_${i}`, 0, o.height + o.beamSize + o.rafterSize / 2, z);
  }

  /* --------------------------------------------------------------- крыша -- */
  if (o.roof === 'grate') {
    const roofY = o.height + o.beamSize + o.rafterSize;
    const panel = gratePanel(o.width + o.postSize, o.depth + o.postSize, {
      mode: o.panelMode || 'alpha',
      tile: o.grateTile || 0.8,
      cell: o.grateCell || 0.1,
      thickness: 0.016,
    }, panelMat);
    panel.name = 'RoofGrate';
    // панель лежит горизонтально: поворот на 90° вокруг X
    panel.rotation.x = -Math.PI / 2 + THREE.MathUtils.degToRad(o.slope);
    panel.position.set(0, roofY, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    group.add(panel);
  }

  group.userData = { part: 'pergola', options: o, stats: partStats(group) };
  return group;
}
