// Сканер текстурных паков: собирает assets/texture-manifest.json из папок
// в assets/textures/, чтобы демо подхватывало новые наборы без правки кода.
//
//   node tools/scan-textures.mjs        (или: npm run textures:scan)
//
// Папка набора: assets/textures/<имя>/<Prefix>_Color.jpg (+ _NormalGL, _Roughness,
// _Metalness, _AmbientOcclusion, _Displacement, _Opacity) — та же конвенция, что
// у встроенных наборов (обрабатываются tools/import-textures.ps1).
//
// Рядом с картами можно положить kind.json с переопределением:
//   { "label": "Мой бетон", "kind": "surface", "tile": 2.5 }
// kind — какой слот панели использует набор: grate | frame | surface | metal |
// poly | plastic | asphalt (wall/floor выводятся через surface). Без kind.json
// категория угадывается по имени папки и наличию Opacity.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEX = path.join(ROOT, 'assets', 'textures');
const OUT = path.join(TEX, 'texture-manifest.json');

const MAPS = ['Color', 'NormalGL', 'NormalDX', 'Roughness', 'Metalness', 'AmbientOcclusion', 'Displacement', 'Opacity'];

const KIND_HINTS = [
  [/(asphalt|road)/i, 'asphalt'],
  [/(metal|rusted|iron|steel|walkway)/i, 'metal'],
  [/(plastic)/i, 'plastic'],
  [/(fabric|carbon)/i, 'poly'],
  [/(wood|floor)/i, 'floor'],
  [/(plaster|wall|bricks|brick)/i, 'wall'],
];

const DEFAULT_TILE = { grate: 0.8, frame: 0.5, asphalt: 4.0, metal: 2.0, plastic: 1.5, poly: 2.0, wall: 2.0, floor: 2.0, surface: 2.0 };

const humanize = (s) => s
  .replace(/^(bld|fence|int|metal|ground)-/, '')
  .split(/[-_ ]+/)
  .filter(Boolean)
  .map((w) => w[0].toUpperCase() + w.slice(1))
  .join(' ');

const sets = [];
let skipped = 0;

for (const entry of fs.readdirSync(TEX, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const dirName = entry.name;
  const dir = path.join(TEX, dirName);
  const files = fs.readdirSync(dir);
  const color = files.find((f) => /_Color\.jpe?g$/i.test(f));
  if (!color) { skipped++; continue; }

  const file = color.replace(/_Color\.jpe?g$/i, '');
  const maps = MAPS.filter((m) => files.some((f) => new RegExp(`_${m}\\.jpe?g$`, 'i').test(f)));

  let meta = {};
  const metaPath = path.join(dir, 'kind.json');
  if (fs.existsSync(metaPath)) {
    try {
      meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } catch (e) {
      console.error(`! ${dirName}/kind.json не читается: ${e.message}`);
    }
  }

  let kind = meta.kind;
  if (!kind) {
    kind = maps.includes('Opacity') ? 'grate' : 'surface';
    for (const [re, k] of KIND_HINTS) {
      if (re.test(dirName)) { kind = k; break; }
    }
  }

  sets.push({
    key: meta.key || dirName,
    dir: dirName,
    file,
    label: meta.label || humanize(dirName),
    kind,
    tile: meta.tile ?? DEFAULT_TILE[kind] ?? 2,
    alpha: meta.alpha ?? maps.includes('Opacity'),
    maps,
  });
}

sets.sort((a, b) => (a.kind === b.kind ? a.key.localeCompare(b.key) : a.kind.localeCompare(b.kind)));

fs.writeFileSync(OUT, JSON.stringify({ generated: new Date().toISOString(), count: sets.length, sets }, null, 2) + '\n');
console.log(`манифест: ${sets.length} наборов -> ${path.relative(ROOT, OUT)} (папок без _Color пропущено: ${skipped})`);
