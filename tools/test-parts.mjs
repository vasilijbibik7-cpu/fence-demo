// Smoke-тест библиотеки партий: собирает каждую партию с заглушками материалов.
//
//   node tools/test-parts.mjs
//
// Проверяет конвенции kit-of-parts:
//   • group.userData.part/stats заполнены;
//   • габарит по Y начинается с ~0 (origin на земле, допустимо заглубление);
//   • имена у мешей не пустые (важно для Unity);
//   • шейдеры не нужны — работает чисто в Node.

import * as THREE from 'three';

import { PARTS, buildPart } from '../src/parts/registry.js';

const matFrame = new THREE.MeshStandardMaterial({ name: 'Fence_Frame' });
const matPanel = new THREE.MeshStandardMaterial({ name: 'Fence_Grate' });
const matBase = new THREE.MeshStandardMaterial({ name: 'Fence_Base' });
const matWood = new THREE.MeshStandardMaterial({ name: 'Fence_Wood' });
const matSurface = new THREE.MeshStandardMaterial({ name: 'Bld_Surface' });
const matMetal = new THREE.MeshStandardMaterial({ name: 'Bld_Metal' });
const matGlass = new THREE.MeshStandardMaterial({ name: 'Bld_Glass' });
const matNeon = new THREE.MeshStandardMaterial({ name: 'Bld_Neon' });
const matPoly = new THREE.MeshStandardMaterial({ name: 'Bld_Poly' });
const matPlastic = new THREE.MeshStandardMaterial({ name: 'Bld_Plastic' });
const matAsphalt = new THREE.MeshStandardMaterial({ name: 'Bld_Asphalt' });
const matWall = new THREE.MeshStandardMaterial({ name: 'Bld_Wall' });
const matFloor = new THREE.MeshStandardMaterial({ name: 'Bld_Floor' });
const materials = {
  frame: matFrame, panel: matPanel, panelSolid: matPanel, base: matBase, wood: matWood,
  surface: matSurface, metal: matMetal, glass: matGlass, neon: matNeon,
  poly: matPoly, plastic: matPlastic, asphalt: matAsphalt,
  wall: matWall, floor: matFloor,
};

let failed = 0;

for (const part of PARTS) {
  // проверяем в обоих режимах панели: alpha (плоскость) и geo (прутки)
  for (const mode of ['alpha', 'geo']) {
    const g = buildPart(part.id, { panelMode: mode }, materials);
    g.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(g);
    const size = box.getSize(new THREE.Vector3());
    const minY = box.min.y;
    const unnamed = [];
    g.traverse((o) => { if (o.isMesh && !o.name) unnamed.push(o); });
    const ud = g.userData;
    const problems = [];

    if (ud.part !== part.id) problems.push(`userData.part=${ud.part}`);
    if (!ud.stats || ud.stats.tris <= 0) problems.push('stats пусты');
    if (unnamed.length) problems.push(`безымянных мешей: ${unnamed.length}`);

    // наземные модули стоят на y=0; строительные крепятся к стене (origin = точка крепления)
    if (part.building) {
      if (size.y <= 0.02) problems.push(`высота ${size.y.toFixed(3)} м — вырожденный модуль`);
      if (size.x <= 0.05) problems.push(`ширина ${size.x.toFixed(3)} м — вырожденный модуль`);
    } else {
      if (minY > 0.02 || minY < -0.2) problems.push(`min.y=${minY.toFixed(3)} (должно быть 0…−0.2)`);
      if (size.y <= 0.2) problems.push(`высота ${size.y.toFixed(2)} м — слишком низко`);
      if (size.x <= 0.1) problems.push(`ширина ${size.x.toFixed(2)} м — слишком узко`);
    }

    const label = `${part.id.padEnd(13)} ${mode.padEnd(5)} tris ${String(ud.stats.tris).padStart(6)}`
      + `  ${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)}`;
    if (problems.length) {
      failed++;
      console.log('FAIL', label, '→', problems.join('; '));
    } else {
      console.log('OK  ', label);
    }
  }
}

console.log(failed ? `\n${failed} проверок с ошибками` : `\nВсе партии (${PARTS.length}) в порядке`);
process.exitCode = failed ? 1 : 0;
