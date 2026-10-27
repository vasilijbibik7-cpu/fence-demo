// ПАРТИЯ «ФЕРМА / БАЛКА» — треугольные и П-образные фермы из трубы.
//
// Ферма лежит в плоскости XY, нижний пояс на y = 0, длина вдоль X.

import * as THREE from 'three';

import { boxUV, partStats, add, chamferGeometry } from './shared.js';

export const TRUSS_DEFAULTS = {
  span: 4.0,       // пролёт, м
  depth: 0.5,      // высота фермы (глубина), м
  type: 'tri',     // tri (треугольная) | portal (П-образная)
  bays: 4,         // число панелей пояса
  chordSize: 0.07, // сечение поясов
  webSize: 0.045,  // сечение стержней решётки
  spacing: 0.0,    // шаг ферм в плане (0 = одна ферма)
  webBraces: true, // раскосы внутри (кроме треугольника)
};

/**
 * @param {{frame}} materials
 * @returns {THREE.Group}
 */
export function createTruss(options = {}, materials) {
  const o = { ...TRUSS_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Truss';

  const scale = 1 / (o.frameTile || 0.5);
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, scale);
    return g;
  };
  const steel = (g) => new THREE.Mesh(g, materials.frame);

  const bays = Math.max(1, Math.round(o.bays));
  const step = o.span / bays;

  /* ------------------------------------------------------------- пояса -- */
  const bottom = steel(box(o.span, o.chordSize, o.chordSize));
  add(group, bottom, 'Chord_Bottom', o.span / 2, o.chordSize / 2, 0);

  if (o.type === 'portal') {
    // П-образная: верхний пояс + два наклонных
    const top = steel(box(o.span, o.chordSize, o.chordSize));
    add(group, top, 'Chord_Top', o.span / 2, o.depth - o.chordSize / 2, 0);
    const slopeLen = Math.hypot(o.span / 2, o.depth - o.chordSize);
    for (const s of [-1, 1]) {
      const g = box(slopeLen, o.chordSize, o.chordSize);
      const chord = steel(g);
      add(group, chord, `Chord_Slope_${s < 0 ? 'L' : 'R'}`,
        o.span / 4, (o.depth - o.chordSize) / 2 + o.chordSize / 2, 0,
        [0, 0, s * Math.atan2(o.depth - o.chordSize, o.span / 2)]);
    }
  } else {
    const top = steel(box(o.span, o.chordSize, o.chordSize));
    add(group, top, 'Chord_Top', o.span / 2, o.depth - o.chordSize / 2, 0);
  }

  /* ------------------------------------------- стойки и раскосы решётки -- */
  for (let i = 0; i <= bays; i++) {
    const x = i * step;
    const h = o.depth - o.chordSize;
    const web = steel(box(o.webSize, h, o.webSize));
    add(group, web, `Web_${i}`, x, h / 2 + o.chordSize / 2, 0);

    if (i < bays && o.webBraces) {
      const len = Math.hypot(step, h);
      const g = box(len, o.webSize * 0.85, o.webSize * 0.85);
      const br = steel(g);
      add(group, br, `Brace_${i}`, x + step / 2, h / 2 + o.chordSize / 2, 0,
        [0, 0, (i % 2 ? 1 : -1) * Math.atan2(h, step)]);
    }
  }

  /* ------------------------------------------- прогоны между фермами -- */
  if (o.spacing > 0) {
    for (let i = 0; i <= bays; i += 2) {
      const x = i * step;
      const tie = steel(box(0.05, 0.05, o.spacing), materials.frame);
      add(group, tie, `Tie_${i}`, x, o.depth - o.chordSize, 0);
    }
  }

  group.userData = { part: 'truss', options: o, stats: partStats(group) };
  return group;
}
