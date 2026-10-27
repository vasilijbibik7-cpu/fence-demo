// ПАРТИЯ «СТЕНА-РЕШЁТКА» — решётка без оправы: только полотно, ни столбов, ни рамы.
//
// Полотно стоит на земле, origin в центре нижней кромки. Подходит для заполнения
// между существующими колоннами или как стена/ограждение сама по себе.

import * as THREE from 'three';

import { boxUV, partStats } from './shared.js';
import { buildGrateGeometry } from './fence.js';

export const WALL_DEFAULTS = {
  width: 2.0,          // ширина полотна, м
  height: 2.0,         // высота полотна над землёй, м
  panelMode: 'alpha',  // alpha | geo
  grateCell: 0.1,
  grateThickness: 0.016,
};

/**
 * @param {{panel, panelSolid?}} materials
 * @returns {THREE.Group}
 */
export function createWall(options = {}, materials) {
  const o = { ...WALL_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'WallGrate';
  const grateScale = 1 / (o.grateTile || 0.8);
  const panelMat = o.panelMode === 'geo' && materials.panelSolid ? materials.panelSolid : materials.panel;

  let geo;
  if (o.panelMode === 'geo') {
    geo = buildGrateGeometry(o.width, o.height, o.grateCell, o.grateThickness);
    boxUV(geo, grateScale);
  } else {
    geo = new THREE.PlaneGeometry(o.width, o.height, 1, 1);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let k = 0; k < pos.count; k++) {
      uv.setXY(k, (pos.getX(k) + o.width / 2) * grateScale, (pos.getY(k) + o.height / 2) * grateScale);
    }
    uv.needsUpdate = true;
  }

  const panel = new THREE.Mesh(geo, panelMat);
  panel.name = 'GrateSheet';
  panel.position.y = o.height / 2;
  panel.castShadow = true;
  panel.receiveShadow = true;
  group.add(panel);

  group.userData = { part: 'wall', options: o, stats: partStats(group) };
  return group;
}
