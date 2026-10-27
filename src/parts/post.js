// ПАРТИЯ «СТОЛБ / СТОЙКА» — одиночная опорная труба с фланцем и анкерами.
//
// Отдельная партия, чтобы столбы можно было ставить точечно: под навес,
// под ферму, как элемент ограждения. Форма: квадратная / круглая / прямоугольная труба.

import * as THREE from 'three';

import { boxUV, partStats, add, postGeometry, tubeGeometry, anchorOffsets, chamferGeometry } from './shared.js';

export const POST_DEFAULTS = {
  shape: 'square',    // square | round | rect
  size: 0.09,         // сторона (или диаметр) трубы, м
  height: 2.0,        // высота над землёй, м
  embed: 0.15,        // заглубление в грунт, м
  cap: 'plate',       // plate | cone | none — заглушка сверху
  basePlate: true,    // фланец с анкерами
  plateSize: 0.22,    // сторона фланца, м
  anchors: 4,         // число анкерных болтов (0 = без фланца)
  base: true,         // бетонный цоколь
  baseSize: 0.34,
  baseHeight: 0.14,
};

/**
 * @param {{frame, base?}} materials
 * @returns {THREE.Group}
 */
export function createPost(options = {}, materials) {
  const o = { ...POST_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Post';

  const scale = 1 / (o.frameTile || 0.5);
  const h = o.height + o.embed;

  const geo = postGeometry(o.shape, o.size, h, scale);
  const post = new THREE.Mesh(geo, materials.frame);
  add(group, post, 'Post_0', 0, h / 2 - o.embed, 0);

  // заглушка
  if (o.cap === 'plate') {
    const g = chamferGeometry(o.size * 1.08, 0.016, o.size * 1.08);
    boxUV(g, scale);
    add(group, new THREE.Mesh(g, materials.frame), 'PostCap', 0, o.height + 0.008, 0);
  } else if (o.cap === 'cone') {
    const g = new THREE.ConeGeometry(o.size * 0.72, o.size * 0.5, 12);
    boxUV(g, scale);
    add(group, new THREE.Mesh(g, materials.frame), 'PostCap', 0, o.height + o.size * 0.25, 0);
  }

  // фланец + анкеры
  if (o.basePlate && o.anchors > 0) {
    const p = o.plateSize;
    const g = chamferGeometry(p, 0.014, p);
    boxUV(g, scale);
    add(group, new THREE.Mesh(g, materials.frame), 'BasePlate', 0, 0.007, 0);
    const n = o.anchors;
    const offs = n === 2 ? [[-p / 3, 0], [p / 3, 0]]
      : n === 4 ? anchorOffsets(p, p * 0.16)
        : anchorOffsets(p, p * 0.16).slice(0, n);
    offs.forEach(([ax, az], i) => {
      const bolt = new THREE.CylinderGeometry(0.009, 0.009, 0.055, 8);
      boxUV(bolt, scale);
      add(group, new THREE.Mesh(bolt, materials.frame), `Anchor_${i}`, ax, 0.035, az);
      const nut = new THREE.CylinderGeometry(0.015, 0.015, 0.012, 6);
      boxUV(nut, scale);
      add(group, new THREE.Mesh(nut, materials.frame), `Nut_${i}`, ax, 0.034, az);
    });
  }

  // бетонный цоколь
  if (o.base && materials.base) {
    const bG = chamferGeometry(o.baseSize, o.baseHeight, o.baseSize);
    boxUV(bG, 0.5);
    add(group, new THREE.Mesh(bG, materials.base), 'Base', 0, o.baseHeight / 2 - 0.02, 0);
  }

  group.userData = { part: 'post', options: o, stats: partStats(group) };
  return group;
}
