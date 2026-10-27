// ПАРТИЯ «НАВЕС / МУСОРНАЯ ПЛОЩАДКА» — готовые городские конструкции.
//
// Навес на стойках с решётчатой (или сплошной) крышей, задней стенкой и
// ограждением по периметру. Часто ставят у жилых домов — отсеки под урны.

import * as THREE from 'three';

import { boxUV, partStats, add, gratePanel, chamferGeometry } from './shared.js';

export const SHELTER_DEFAULTS = {
  bays: 2,          // число отсеков
  bayWidth: 0.9,    // ширина отсека, м
  depth: 1.3,       // глубина навеса, м
  height: 2.0,      // высота до низа крыши, м
  postSize: 0.07,
  roof: 'grate',    // grate | panel
  backWall: true,   // задняя стенка
  frontRail: true,  // переднее ограждение
  sideWalls: false, // боковые стенки
  base: true,       // бетонная плита
  baseThickness: 0.08,
  panelMode: 'alpha',
  grateCell: 0.1,
  grateThickness: 0.016,
};

/**
 * @param {{frame, panel, panelSolid?, base?}} materials
 * @returns {THREE.Group}
 */
export function createShelter(options = {}, materials) {
  const o = { ...SHELTER_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Shelter';

  const scale = 1 / (o.frameTile || 0.5);
  const panelMat = o.panelMode === 'geo' && materials.panelSolid ? materials.panelSolid : materials.panel;
  const box = (w, h, d) => {
    const g = chamferGeometry(w, h, d, 0.004);
    boxUV(g, scale);
    return g;
  };

  const bays = Math.max(1, Math.round(o.bays));
  const width = bays * o.bayWidth;
  const hw = width / 2, hd = o.depth / 2;
  const postX = [];
  for (let i = 0; i <= bays; i++) postX.push(-hw + (width * i) / bays);

  /* ------------------------------------------------------------- плита -- */
  if (o.base) {
    const g = chamferGeometry(width + 0.2, o.baseThickness, o.depth + 0.2);
    boxUV(g, 0.5);
    add(group, new THREE.Mesh(g, materials.base || materials.frame), 'Base', 0, o.baseThickness / 2, 0);
  }
  const y0 = o.base ? o.baseThickness : 0;

  /* ------------------------------------------------------------ стойки -- */
  postX.forEach((x, i) => {
    for (const z of [-hd, hd]) {
      const post = new THREE.Mesh(box(o.postSize, o.height, o.postSize), materials.frame);
      add(group, post, `Post_${i}_${z < 0 ? 'B' : 'F'}`, x, y0 + o.height / 2, z);
    }
  });

  /* ------------------------------------------------------------- крыша -- */
  const roofY = y0 + o.height;
  // обвязка
  for (const z of [-hd, hd]) {
    const beam = new THREE.Mesh(box(width + o.postSize, 0.06, 0.06), materials.frame);
    add(group, beam, `Beam_${z < 0 ? 'B' : 'F'}`, 0, roofY + 0.03, z);
  }
  if (o.roof === 'grate') {
    const roof = gratePanel(width + 0.1, o.depth + 0.1, {
      mode: o.panelMode, tile: o.grateTile || 0.8,
      cell: o.grateCell, thickness: o.grateThickness,
    }, panelMat);
    roof.name = 'RoofGrate';
    roof.rotation.x = -Math.PI / 2;
    add(group, roof, 'RoofGrate', 0, roofY + 0.07, 0);
  } else {
    const sheet = new THREE.Mesh(box(width + 0.1, 0.02, o.depth + 0.1), materials.frame);
    add(group, sheet, 'RoofSheet', 0, roofY + 0.07, 0);
  }

  /* ------------------------------------------------------------ стены -- */
  const wallH = o.height - 0.1;
  if (o.backWall) {
    const wall = gratePanel(width, wallH, {
      mode: o.panelMode, tile: o.grateTile || 0.8,
      cell: o.grateCell, thickness: o.grateThickness,
    }, panelMat);
    wall.name = 'BackWall';
    add(group, wall, 'BackWall', 0, y0 + wallH / 2, -hd);
  }
  if (o.frontRail) {
    const wall = gratePanel(width, wallH, {
      mode: o.panelMode, tile: o.grateTile || 0.8,
      cell: o.grateCell, thickness: o.grateThickness,
    }, panelMat);
    wall.name = 'FrontRail';
    add(group, wall, 'FrontRail', 0, y0 + wallH / 2, hd);
  }
  if (o.sideWalls) {
    for (const x of [-hw, hw]) {
      const wall = gratePanel(o.depth, wallH, {
        mode: o.panelMode, tile: o.grateTile || 0.8,
        cell: o.grateCell, thickness: o.grateThickness,
      }, panelMat);
      wall.name = `SideWall_${x < 0 ? 'L' : 'R'}`;
      wall.rotation.y = Math.PI / 2;
      add(group, wall, `SideWall_${x < 0 ? 'L' : 'R'}`, x, y0 + wallH / 2, 0);
    }
  }

  group.userData = { part: 'shelter', options: o, stats: partStats(group) };
  return group;
}
