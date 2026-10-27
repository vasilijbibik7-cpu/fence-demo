// Собирает Unity-пакет без браузера: OBJ каждой партии + MTL + PBR-текстуры
// + catalog.json + C#-скрипты -> ZIP.
//
// Запуск:
//   node tools/setup-node-links.mjs             (один раз: node_modules/three -> vendor)
//   node tools/test-parts.mjs                   (смоук-тест партий)
//   node tools/build-unity-package.mjs
//   node tools/build-unity-package.mjs --parts fence,gate
//   node tools/build-unity-package.mjs --overrides overrides.json
//
// overrides.json — per-модульный выбор текстур:
//   { "bld-wall": { "surface": "bld-corrugated-blue" },
//     "apt-loft":  { "wall": "bld-concrete-dark", "floor": "bld-metal-blue" } }
//
// Если модуль использует нестандартный набор, для него создаётся отдельный
// материал (Bld_Surface_2, Bld_Metal_3 ...) и отдельные карты с тем же префиксом.
//
// Результат: export/metal-parts-unity-package.zip — распаковать в корень проекта Unity.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

import { PARTS, buildPart, catalogJSON, SLOTS } from '../src/parts/registry.js';
import { makeWoodPixels } from '../src/materials.js';
import { exportOBJ } from '../src/obj-exporter.js';
import { makeZip } from '../src/zip.js';
import { encodePNG } from './png.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'export');
const TEX = path.join(ROOT, 'assets', 'textures');

/* ----------------------------------------------------------- параметры -- */

const argv = process.argv.slice(2);
const arg = (name, def) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : def;
};

const partsFilter = (arg('parts', '') || '').split(',').map((s) => s.trim()).filter(Boolean);

// per-модульные переопределения текстур
const overridesFile = arg('overrides', '');
let overrides = {};
if (overridesFile && fs.existsSync(overridesFile)) {
  overrides = JSON.parse(fs.readFileSync(overridesFile, 'utf8'));
  console.log(`Переопределения текстур: ${overridesFile}`);
}

const GLOBALS = {
  grateSet: arg('grate', 'grate-welded'),
  frameSet: arg('frame', 'steel-scratched'),
  surfaceSet: arg('surface', 'bld-concrete-mesh'),
  metalSet: arg('metal', 'bld-iron-rust'),
  polySet: arg('poly', 'bld-poly-dark'),
  plasticSet: arg('plastic', 'bld-plastic-blue'),
  asphaltSet: arg('asphalt', 'bld-asphalt'),
  wallSet: arg('wall', 'int-plaster-warm'),
  floorSet: arg('floor', 'int-wood-floor'),
};

const SETS = {
  'grate-welded': { dir: 'fence-grate-welded', file: 'Fence007B_2K-JPG' },
  'grid-square': { dir: 'fence-grid-square', file: 'Fence008C_1K-JPG' },
  'wire-mesh': { dir: 'fence-wire-mesh', file: 'Fence001_1K-JPG' },
  'steel-scratched': { dir: 'metal-steel-scratched', file: 'Metal003_2K-JPG' },
  'steel-brushed': { dir: 'metal-steel-brushed', file: 'Metal009_1K-JPG' },
  'bld-concrete-mesh': { dir: 'bld-concrete-mesh', file: 'Concrete042C_2K-JPG' },
  'bld-concrete-dark': { dir: 'bld-concrete-dark', file: 'Concrete036_1K-JPG' },
  'bld-concrete-bunker': { dir: 'bld-concrete-bunker', file: 'Concrete033_1K-JPG' },
  'bld-floor-tiles': { dir: 'bld-floor-tiles', file: 'Concrete008_1K-JPG' },
  'bld-metal-painted': { dir: 'bld-metal-painted', file: 'PaintedMetal014_1K-JPG' },
  'bld-metal-blue': { dir: 'bld-metal-blue', file: 'PaintedMetal003_1K-JPG' },
  'bld-danger-sign': { dir: 'bld-danger-sign', file: 'PaintedMetal017_1K-JPG' },
  'bld-plates-rust': { dir: 'bld-plates-rust', file: 'MetalPlates013_1K-JPG' },
  'bld-iron-rust': { dir: 'bld-iron-rust', file: 'Metal053C_1K-JPG' },
  'bld-corrugated-blue': { dir: 'bld-corrugated-blue', file: 'CorrugatedSteel007A_1K-JPG' },
  'bld-corrugated-green': { dir: 'bld-corrugated-green', file: 'CorrugatedSteel006A_1K-JPG' },
  'bld-walkway': { dir: 'bld-walkway', file: 'MetalWalkway014_1K-JPG' },
  'bld-poly-dark': { dir: 'bld-poly-dark', file: 'Plastic006_1K-JPG' },
  'bld-poly-scratched': { dir: 'bld-poly-scratched', file: 'Plastic012B_1K-JPG' },
  'bld-carbon': { dir: 'bld-carbon', file: 'Fabric004_1K-JPG' },
  'bld-plastic-blue': { dir: 'bld-plastic-blue', file: 'Plastic015A_1K-JPG' },
  'bld-plastic-green': { dir: 'bld-plastic-green', file: 'Plastic009_1K-JPG' },
  'bld-plastic-grey': { dir: 'bld-plastic-grey', file: 'Plastic018A_1K-JPG' },
  'bld-asphalt-line': { dir: 'bld-asphalt-line', file: 'Road007_1K-JPG' },
  'bld-asphalt': { dir: 'bld-asphalt', file: 'Asphalt033_1K-JPG' },
  'bld-asphalt-wet': { dir: 'bld-asphalt-wet', file: 'Asphalt025C_1K-JPG' },
  'bld-wall-painted': { dir: 'bld-wall-painted', file: 'PaintedPlaster006_1K-JPG' },
  'bld-bricks-red': { dir: 'bld-bricks-red', file: 'BldBricksRed_1K-JPG' },
  'bld-corrugated-steel': { dir: 'bld-corrugated-steel', file: 'BldCorrugatedSteel_1K-JPG' },
  'bld-facade-grid': { dir: 'bld-facade-grid', file: 'BldFacadeGrid_2K-JPG' },
  'bld-gravel': { dir: 'bld-gravel', file: 'BldGravel_1K-JPG' },
  'int-plaster-warm': { dir: 'int-plaster-warm', file: 'IntPlasterWarm_1K-JPG' },
  'int-marble': { dir: 'int-marble', file: 'IntMarble_1K-JPG' },
  'int-wood-floor': { dir: 'int-wood-floor', file: 'IntWoodFloor_1K-JPG' },
  'int-wood-wall': { dir: 'int-wood-wall', file: 'IntWoodWall_1K-JPG' },
};

// базовое имя материала для слота
const SLOT_MAT = {
  grate: 'Fence_Grate',
  frame: 'Fence_Frame',
  surface: 'Bld_Surface',
  metal: 'Bld_Metal',
  poly: 'Bld_Poly',
  plastic: 'Bld_Plastic',
  asphalt: 'Bld_Asphalt',
  wall: 'Bld_Wall',
  floor: 'Bld_Floor',
};

/** Набор текстуры для слота с учётом переопределения модуля. */
function setFor(partId, slot) {
  const ov = overrides[partId] || {};
  if (ov[slot]) return ov[slot];
  return GLOBALS[SLOTS[slot].global];
}

/* ------------------------------------------------------------- материалы -- */

// уникальный материал на (слот, набор): Bld_Surface, Bld_Surface_2, ...
const matNames = new Map();          // `${slot}:${set}` -> имя материала
const usedSets = new Map();          // имя материала -> { slot, set }

function materialName(slot, setKey) {
  const k = `${slot}:${setKey}`;
  if (matNames.has(k)) return matNames.get(k);
  const base = SLOT_MAT[slot];
  let name = base;
  let i = 2;
  while (usedSets.has(name)) { name = `${base}_${i++}`; }
  matNames.set(k, name);
  usedSets.set(name, { slot, set: setKey });
  return name;
}

const woodPixels = makeWoodPixels();
const woodMap = new THREE.DataTexture(woodPixels.data, woodPixels.size, woodPixels.size, THREE.RGBAFormat);
woodMap.colorSpace = THREE.SRGBColorSpace;
woodMap.needsUpdate = true;

const NEON = new THREE.MeshStandardMaterial({
  name: 'Bld_Neon', emissive: new THREE.Color(0x35e0ff), emissiveIntensity: 1.25,
});
const GLASS = new THREE.MeshStandardMaterial({
  name: 'Bld_Glass', color: 0x0a1418, roughness: 0.08, metalness: 0.2,
  transparent: true, opacity: 0.72,
});
const BASE = new THREE.MeshStandardMaterial({ name: 'Fence_Base' });
const WOOD = new THREE.MeshStandardMaterial({ name: 'Fence_Wood', map: woodMap });
const FURNITURE = new THREE.MeshStandardMaterial({ name: 'Bld_Furniture', color: 0xcfc8bd, roughness: 0.68 });
const STEEL = new THREE.MeshStandardMaterial({ name: 'Bld_Steel', color: 0x49525a, roughness: 0.42, metalness: 0.75 });

/** Материалы для конкретной партии (с учётом её переопределений). */
function materialsFor(part) {
  // пакет всегда собирается в geo-режиме: прутки решётки — это сталь каркаса,
  // альфа-панель (фотография сетки) в Unity не нужна
  const slots = new Set([...part.slots, 'frame']);
  const mats = { base: BASE, wood: WOOD, glass: GLASS, neon: NEON };
  const map = {};   // slot -> { set, material }

  for (const slot of slots) {
    if (slot === 'grate') continue;
    if (part.interior && slot === 'metal') continue;   // в интерьерах — чистая сталь, без текстур
    const setKey = setFor(part.id, slot);
    const name = materialName(slot, setKey);
    map[slot] = { set: setKey, material: name };
    mats[slot] = new THREE.MeshStandardMaterial({ name });
  }
  mats.panel = mats.panelSolid = mats.frame;
  if (!mats.surface) mats.surface = mats.frame;
  if (!mats.metal) mats.metal = mats.frame;
  if (!mats.poly) mats.poly = mats.frame;
  if (!mats.plastic) mats.plastic = mats.frame;
  if (!mats.asphalt) mats.asphalt = mats.surface;
  if (!mats.wall) mats.wall = mats.surface;
  if (!mats.floor) mats.floor = mats.surface;

  // интерьеры: мебель и каркасы — чистые материалы, а не ржавый металл
  if (part.interior) {
    mats.furniture = FURNITURE;
    mats.metal = STEEL;
  }
  mats.map = map;
  return mats;
}

/* ------------------------------------------------------------- геометрия -- */

const wanted = partsFilter.length ? PARTS.filter((p) => partsFilter.includes(p.id)) : PARTS;
if (!wanted.length) throw new Error('--parts: не найдено ни одной партии с такими id');

const models = [];
const partMaterials = {};

for (const part of wanted) {
  const mats = materialsFor(part);
  const g = buildPart(part.id, { ...(part.defaults), panelMode: 'geo' }, mats);
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3());
  console.log(`${part.id.padEnd(13)} tris ${String(g.userData.stats.tris).padStart(6)}  ` +
    `${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)} м  ` +
    Object.entries(mats.map).map(([s, v]) => `${s}=${v.set}`).join(' '));
  models.push({ name: part.id, group: g, stats: g.userData.stats });
  partMaterials[part.id] = mats.map;
}

/* --------------------------------------------------------------- OBJ/MTL -- */

const exports = models.map((m) => exportOBJ(m.group, {
  name: m.name,
  texturePaths: {
    Fence_Grate: { albedo: '../Textures/Fence_Grate_Albedo.jpg', normal: '../Textures/Fence_Grate_Normal.jpg' },
    Fence_Frame: { albedo: '../Textures/Fence_Frame_Albedo.jpg', normal: '../Textures/Fence_Frame_Normal.jpg' },
  },
  materialKd: {
    Fence_Base: '0.52 0.53 0.51',
    Bld_Furniture: '0.82 0.79 0.74',
    Bld_Steel: '0.24 0.27 0.30',
  },
}));

/* -------------------------------------------------------------- текстуры -- */

function copyMap(setKey, kind, outName) {
  const set = SETS[setKey];
  if (!set) throw new Error('нет набора: ' + setKey);
  const src = path.join(TEX, set.dir, `${set.file}_${kind}.jpg`);
  if (!fs.existsSync(src)) return null;   // карты может не быть (например, Metalness)
  return { name: `Assets/MetalParts/Textures/${outName}`, data: fs.readFileSync(src) };
}

/** Набор карт ассета -> файлы пакета (то, что реально есть на диске). */
function copySet(setKey, prefix) {
  const out = [];
  const kinds = [
    ['Color', 'Albedo'], ['NormalGL', 'Normal'],
    ['Roughness', 'Roughness'], ['Metalness', 'Metallic'],
    ['AmbientOcclusion', 'AO'],
  ];
  for (const [kind, outKind] of kinds) {
    const f = copyMap(setKey, kind, `${prefix}_${outKind}.jpg`);
    if (f) out.push(f);
  }
  return out;
}

const files = [];

// текстуры для каждого уникального материала
for (const [matName, info] of usedSets) {
  for (const f of copySet(info.set, matName)) files.push(f);
}
files.push({
  name: 'Assets/MetalParts/Textures/Fence_Wood_Albedo.png',
  data: encodePNG(woodPixels.data, woodPixels.size, woodPixels.size),
});

// OBJ + MTL
for (let i = 0; i < models.length; i++) {
  const m = models[i];
  files.push({ name: `Assets/MetalParts/Models/${m.name}.obj`, data: exports[i].obj });
  files.push({ name: `Assets/MetalParts/Models/${m.name}.mtl`, data: exports[i].mtl });
}

// каталог с маппингом «партия → материалы»
const catalog = JSON.parse(catalogJSON(
  Object.fromEntries(models.map((m) => [m.name, { ...m.group.userData.options }]))));
catalog.materials = partMaterials;
files.push({ name: 'Assets/MetalParts/catalog.json', data: JSON.stringify(catalog, null, 2) });

files.push(
  {
    name: 'Assets/MetalParts/Editor/MetalPartsSetup.cs',
    data: fs.readFileSync(path.join(ROOT, 'unity', 'MetalPartsSetup.cs')),
  },
  {
    name: 'Assets/MetalParts/Editor/MetalPartsNavSetup.cs',
    data: fs.readFileSync(path.join(ROOT, 'unity', 'MetalPartsNavSetup.cs')),
  },
  {
    name: 'Assets/MetalParts/Editor/MetalPartsMaskPacker.cs',
    data: fs.readFileSync(path.join(ROOT, 'unity', 'MetalPartsMaskPacker.cs')),
  },
  {
    name: 'Assets/MetalParts/README.md',
    data: fs.readFileSync(path.join(ROOT, 'unity', 'README.md')),
  },
  {
    name: 'Assets/MetalParts/LICENSE-CC0.txt',
    data: fs.readFileSync(path.join(ROOT, 'unity', 'LICENSE-CC0.txt')),
  },
);

/* ------------------------------------------------------------------ ZIP -- */

fs.mkdirSync(OUT, { recursive: true });
const blob = await makeZip(files);
const zipPath = path.join(OUT, 'metal-parts-unity-package.zip');
const buf = Buffer.from(await blob.arrayBuffer());
fs.writeFileSync(zipPath, buf);

// отдельные OBJ/MTL — для быстрого просмотра и ручного импорта
for (let i = 0; i < models.length; i++) {
  fs.writeFileSync(path.join(OUT, `${models[i].name}.obj`), exports[i].obj);
  fs.writeFileSync(path.join(OUT, `${models[i].name}.mtl`), exports[i].mtl);
}

console.log(`\nГотово: ${zipPath}  (${(buf.length / 1048576).toFixed(1)} МБ)`);
console.log(`Партии (${models.length}): ${models.map((m) => m.name).join(', ')}`);
console.log(`Материалов (${usedSets.size}): ${[...usedSets.keys()].join(', ')}`);
