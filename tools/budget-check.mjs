// Golden-тест бюджетов: треугольники и меши каждой партии в дефолтной конфигурации.
//
//   node tools/budget-check.mjs            // сверить со снапшотом tools/budgets.json
//   node tools/budget-check.mjs --update   // пересоздать снапшот (после намеренного изменения)
//
// Ловит случайное раздувание геометрии: любое изменение бюджета падает тестом,
// пока снапшот не пересоздан осознанно.

import * as THREE from 'three';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PARTS, buildPart } from '../src/parts/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SNAPSHOT = path.join(ROOT, 'tools', 'budgets.json');
const UPDATE = process.argv.includes('--update');

const m = (name) => new THREE.MeshStandardMaterial({ name });
const materials = {
  frame: m('Fence_Frame'), panel: m('Fence_Grate'), panelSolid: m('Fence_Grate'),
  base: m('Fence_Base'), wood: m('Fence_Wood'),
  surface: m('Bld_Surface'), metal: m('Bld_Metal'), glass: m('Bld_Glass'),
  neon: m('Bld_Neon'), poly: m('Bld_Poly'), plastic: m('Bld_Plastic'),
  asphalt: m('Bld_Asphalt'), wall: m('Bld_Wall'), floor: m('Bld_Floor'),
};

function measure(partId) {
  const g = buildPart(partId, { panelMode: 'geo' }, materials);
  let meshes = 0, tris = 0;
  g.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    const geo = o.geometry;
    tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  });
  return { tris: Math.round(tris), meshes };
}

const current = {};
for (const part of PARTS) current[part.id] = measure(part.id);

if (UPDATE) {
  fs.writeFileSync(SNAPSHOT, JSON.stringify(current, null, 2) + '\n');
  console.log(`снапшот обновлён: ${PARTS.length} партий -> ${path.relative(ROOT, SNAPSHOT)}`);
  process.exit(0);
}

if (!fs.existsSync(SNAPSHOT)) {
  console.error('снапшот не найден: запустите  node tools/budget-check.mjs --update');
  process.exit(1);
}

const saved = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'));
let failed = 0;

for (const part of PARTS) {
  const now = current[part.id];
  const was = saved[part.id];
  if (!was) {
    console.log(`НЕТ В СНАПШОТЕ  ${part.id.padEnd(22)} ${now.tris} тр / ${now.meshes} мешей`);
    failed++;
    continue;
  }
  if (was.tris !== now.tris || was.meshes !== now.meshes) {
    const dt = now.tris - was.tris;
    console.log(`ОТКЛОНЕНИЕ      ${part.id.padEnd(22)} тр ${was.tris} -> ${now.tris} (${dt >= 0 ? '+' : ''}${dt}), мешей ${was.meshes} -> ${now.meshes}`);
    failed++;
  }
}
for (const id of Object.keys(saved)) {
  if (!current[id]) { console.log(`ИЗ СНАПШОТА ИСЧЕЗ  ${id}`); failed++; }
}

if (failed) {
  console.error(`\n${failed} отклонений от снапшота. Если изменение намеренное: node tools/budget-check.mjs --update`);
  process.exit(1);
}
console.log(`Бюджеты ${PARTS.length} партий совпадают со снапшотом`);
