// Счётчик мешей по партиям: сколько объектов (и draw call в Unity) у каждого модуля.
//
//   node tools/mesh-count.mjs
//
// Показывает, где слияние мешей по материалу даёт наибольший выигрыш.

import * as THREE from 'three';

import { PARTS, buildPart, partById } from '../src/parts/registry.js';

const m = (name) => new THREE.MeshStandardMaterial({ name });
const materials = {
  frame: m('Fence_Frame'), panel: m('Fence_Grate'), panelSolid: m('Fence_Grate'), base: m('Fence_Base'),
  wood: m('Fence_Wood'), surface: m('Bld_Surface'), metal: m('Bld_Metal'), glass: m('Bld_Glass'),
  neon: m('Bld_Neon'), poly: m('Bld_Poly'), plastic: m('Bld_Plastic'), asphalt: m('Bld_Asphalt'),
  wall: m('Bld_Wall'), floor: m('Bld_Floor'),
};

const rows = [];
for (const part of PARTS) {
  const g = buildPart(part.id, {}, materials);
  g.updateMatrixWorld(true);
  let meshes = 0;
  g.traverse((o) => { if (o.isMesh) meshes++; });
  const hasMerge = 'merge' in (part.defaults || {});
  // сколько было бы без слияния
  let raw = 0;
  if (hasMerge) {
    const g2 = buildPart(part.id, { merge: false }, materials);
    g2.updateMatrixWorld(true);
    g2.traverse((o) => { if (o.isMesh) raw++; });
  } else {
    raw = meshes;
  }
  rows.push({ id: part.id, meshes, raw, tris: g.userData.stats.tris, hasMerge });
}

rows.sort((a, b) => b.raw - a.raw);
console.log('партия             мешей   без слияния   треугольников');
for (const r of rows) {
  if (r.raw < 40) continue;
  console.log(
    r.id.padEnd(18) + String(r.meshes).padStart(5) + String(r.raw).padStart(12)
    + String(r.tris).padStart(9) + (r.hasMerge ? '  (слито)' : ''),
  );
}
const total = rows.reduce((s, r) => s + r.meshes, 0);
const totalRaw = rows.reduce((s, r) => s + r.raw, 0);
console.log(`\nвсего мешей по библиотеке: ${total} (без слияния ${totalRaw})`);
