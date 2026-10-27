// ПАРТИЯ «ЛЕСТНИЦА С ПЛОЩАДКОЙ» — маршевая лестница на металле с перилами.
//
// Лестница идёт вверх по +X, первая ступень на земле. Опционально сверху —
// площадка с ограждением (как на пожарной/технической лестнице).

import * as THREE from 'three';

import { boxUV, partStats, add, tubeGeometry, chamferGeometry } from './shared.js';

export const STAIR_DEFAULTS = {
  steps: 8,          // число ступеней
  stepHeight: 0.17,  // высота ступени, м
  stepWidth: 0.9,    // ширина марша, м
  treadDepth: 0.28,  // глубина ступени (проступь), м
  treadThickness: 0.04,
  stringer: 0.05,    // толщина тетивы, м
  railings: true,    // перила
  railHeight: 0.95,  // высота поручня над ступенью, м
  platform: false,   // площадка наверху
  platformWidth: 1.0,
  platformDepth: 1.0,
  platformRail: true,
  base: false,
};

/**
 * @param {{frame, base?}} materials
 * @returns {THREE.Group}
 */
export function createStair(options = {}, materials) {
  const o = { ...STAIR_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Stair';

  const scale = 1 / (o.frameTile || 0.5);
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, scale);
    return g;
  };

  const steps = Math.max(1, Math.round(o.steps));
  const run = steps * o.treadDepth;
  const H = steps * o.stepHeight;
  const angle = Math.atan2(H, run);
  const stringerLen = Math.hypot(run, H);

  /* ------------------------------------------------------------ тетивы -- */
  for (const s of [-1, 1]) {
    const g = box(stringerLen, o.stringer, 0.04);
    const str = new THREE.Mesh(g, materials.frame);
    add(group, str, `Stringer_${s < 0 ? 'L' : 'R'}`,
      run / 2, H / 2, s * (o.stepWidth / 2 - 0.02), [0, 0, angle]);
  }

  /* ------------------------------------------------------------ ступени -- */
  for (let i = 0; i < steps; i++) {
    const x = (i + 0.5) * o.treadDepth;
    const y = (i + 1) * o.stepHeight - o.treadThickness / 2;
    const tread = new THREE.Mesh(box(o.treadDepth, o.treadThickness, o.stepWidth), materials.frame);
    add(group, tread, `Tread_${i}`, x, y, 0);
    // рифлёный кант (проступь-скосок)
    const nose = new THREE.Mesh(box(0.03, o.treadThickness * 0.7, o.stepWidth), materials.frame);
    add(group, nose, `Nose_${i}`, x - o.treadDepth / 2 + 0.015, y - 0.01, 0);
  }

  /* ------------------------------------------------------------ перила -- */
  if (o.railings) {
    for (const s of [-1, 1]) {
      const z = s * (o.stepWidth / 2 - 0.04);
      // стойки перил
      for (let i = 0; i < steps; i += 2) {
        const x = (i + 0.5) * o.treadDepth;
        const yBase = (i + 1) * o.stepHeight;
        const post = new THREE.Mesh(box(0.04, o.railHeight, 0.04), materials.frame);
        add(group, post, `RailPost_${s < 0 ? 'L' : 'R'}_${i}`, x, yBase + o.railHeight / 2, z);
      }
      // наклонный поручень
      const rail = new THREE.Mesh(tubeGeometry(stringerLen, 0.022, 'x', 12), materials.frame);
      add(group, rail, `Handrail_${s < 0 ? 'L' : 'R'}`,
        run / 2, H / 2 + o.railHeight, z, [0, 0, angle]);
    }
  }

  /* ---------------------------------------------------------- площадка -- */
  if (o.platform) {
    const px = run + o.platformWidth / 2;
    const deck = new THREE.Mesh(box(o.platformWidth, 0.05, o.platformDepth), materials.frame);
    add(group, deck, 'PlatformDeck', px, H + 0.025, 0);

    // ограждение площадки: три стороны
    if (o.platformRail) {
      const corners = [
        { x: run, z: -o.platformDepth / 2, w: o.platformWidth, dir: 'x' },
        { x: run + o.platformWidth, z: 0, w: o.platformDepth, dir: 'z' },
      ];
      for (const c of corners) {
        const posts = 3;
        for (let i = 0; i < posts; i++) {
          const t = posts === 1 ? 0.5 : i / (posts - 1);
          const px2 = c.dir === 'x' ? c.x + t * c.w : c.x;
          const pz2 = c.dir === 'x' ? c.z : c.z - c.w / 2 + t * c.w;
          const post = new THREE.Mesh(box(0.04, o.railHeight, 0.04), materials.frame);
          add(group, post, `PlatformPost_${c.dir}_${i}`, px2, H + 0.05 + o.railHeight / 2, pz2);
        }
        const railLen = c.w;
        const rail = c.dir === 'x'
          ? new THREE.Mesh(tubeGeometry(railLen, 0.022, 'x', 12), materials.frame)
          : new THREE.Mesh(tubeGeometry(railLen, 0.022, 'z', 12), materials.frame);
        add(group, rail, `PlatformRail_${c.dir}`,
          c.dir === 'x' ? c.x + railLen / 2 : c.x,
          H + 0.05 + o.railHeight,
          c.dir === 'x' ? c.z : c.z, c.dir === 'x' ? null : [0, Math.PI / 2, 0]);
      }
    }
  }

  group.userData = { part: 'stair', options: o, stats: partStats(group) };
  return group;
}
