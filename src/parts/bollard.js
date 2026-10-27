// ПАРТИЯ «БОЛЛАРД» — парковочный столбик с куполом и анкеровкой.

import * as THREE from 'three';

import { boxUV, partStats, add, tubeGeometry, anchorOffsets, chamferGeometry } from './shared.js';

export const BOLLARD_DEFAULTS = {
  height: 0.9,       // высота, м
  diameter: 0.12,    // диаметр трубы, м
  shape: 'round',    // round | square
  cap: 'dome',       // dome | flat
  basePlate: true,   // фланец
  plateSize: 0.2,
  anchors: 4,        // анкерные болты
  band: true,        // светоотражающая полоса
  bandHeight: 0.08,
};

/**
 * @param {{frame}} materials
 * @returns {THREE.Group}
 */
export function createBollard(options = {}, materials) {
  const o = { ...BOLLARD_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Bollard';

  const scale = 1 / (o.frameTile || 0.5);
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, scale);
    return g;
  };

  /* --------------------------------------------------------------- тело -- */
  let bodyGeo;
  if (o.shape === 'square') bodyGeo = box(o.diameter, o.height, o.diameter);
  else bodyGeo = tubeGeometry(o.height, o.diameter / 2, 'y', 16);
  const body = new THREE.Mesh(bodyGeo, materials.frame);
  add(group, body, 'Body', 0, o.height / 2, 0);

  /* --------------------------------------------------------------- купол -- */
  if (o.cap === 'dome') {
    const g = new THREE.SphereGeometry(o.diameter / 2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    boxUV(g, scale);
    add(group, new THREE.Mesh(g, materials.frame), 'Cap', 0, o.height, 0);
  } else {
    const g = new THREE.CylinderGeometry(o.diameter * 0.56, o.diameter * 0.56, 0.014, 16);
    boxUV(g, scale);
    add(group, new THREE.Mesh(g, materials.frame), 'Cap', 0, o.height + 0.007, 0);
  }

  /* ------------------------------------------------------ световая полоса -- */
  if (o.band) {
    const g = o.shape === 'square'
      ? box(o.diameter * 1.04, o.bandHeight, o.diameter * 1.04)
      : tubeGeometry(o.bandHeight, o.diameter / 2 * 1.03, 'y', 16);
    const band = new THREE.Mesh(g, materials.base || materials.frame);
    add(group, band, 'ReflectiveBand', 0, o.height - 0.16, 0);
  }

  /* ------------------------------------------------------- фланец + анкеры -- */
  if (o.basePlate) {
    const p = o.plateSize;
    const g = chamferGeometry(p, 0.012, p);
    boxUV(g, scale);
    add(group, new THREE.Mesh(g, materials.frame), 'BasePlate', 0, 0.006, 0);
    const offs = o.anchors >= 4 ? anchorOffsets(p, p * 0.18) : anchorOffsets(p, p * 0.18).slice(0, o.anchors);
    offs.forEach(([ax, az], i) => {
      const bolt = new THREE.CylinderGeometry(0.008, 0.008, 0.05, 8);
      boxUV(bolt, scale);
      add(group, new THREE.Mesh(bolt, materials.frame), `Anchor_${i}`, ax, 0.03, az);
    });
  }

  group.userData = { part: 'bollard', options: o, stats: partStats(group) };
  return group;
}
