// Быстрая проверка жилых этажей: сколько треугольников и мешей стоит этаж
// с квартирами и как выглядит раскладка.
//
//   node tools/apartment-check.mjs

import * as THREE from 'three';

import { buildPart } from '../src/parts/registry.js';
import { createResidentialFloor } from '../src/parts/building/apartments.js';

const m = (name) => new THREE.MeshStandardMaterial({ name });
const materials = {
  frame: m('Fence_Frame'), panel: m('Fence_Grate'), panelSolid: m('Fence_Grate'), base: m('Fence_Base'),
  wood: m('Fence_Wood'), surface: m('Bld_Surface'), metal: m('Bld_Metal'), glass: m('Bld_Glass'),
  neon: m('Bld_Neon'), poly: m('Bld_Poly'), plastic: m('Bld_Plastic'), asphalt: m('Bld_Asphalt'),
  wall: m('Bld_Wall'), floor: m('Bld_Floor'),
};

for (const [w, d, mix] of [[9.5, 3.2, 'living'], [9.5, 3.2, 'service'], [11.5, 3.2, 'mixed'], [5.4, 2.6, 'service']]) {
  const g = createResidentialFloor({ width: w, depth: d, height: 2.7, seed: 5, mix }, materials);
  g.updateMatrixWorld(true);
  const names = [];
  g.traverse((o) => { if (o.isMesh && o.parent.name.startsWith('Room_')) names.push(o.parent.name); });
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3());
  console.log(
    `полоса ${w}×${d} (${mix}): мешей ${String(g.userData.stats.meshes).padStart(4)}`
    + ` · тр ${String(g.userData.stats.tris).padStart(5)}`
    + ` · комнаты: ${[...new Set(names)].join(', ')}`
    + ` · габарит ${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)}`,
  );
}

// во сколько раз выросла высотка
const t = buildPart('bld-scifi-tower', { floors: 8, merge: false }, materials);
const t2 = buildPart('bld-scifi-tower', { floors: 8, merge: false, apartments: false }, materials);
console.log(`\nвысотка 8 этажей: с квартирами ${t.userData.stats.tris} тр / ${t.userData.stats.meshes} мешей`
  + `, без них ${t2.userData.stats.tris} тр / ${t2.userData.stats.meshes} мешей`);
