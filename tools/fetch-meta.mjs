// Скачивает метаданные ambientCG (текстуры забора) + превью 512px для выбора.
// Запуск: node tools/fetch-meta.mjs
import fs from 'node:fs';
import path from 'node:path';

const PREV_DIR = 'C:/Users/vasil/AppData/Local/Temp/opencode/fence-prev';
fs.mkdirSync(PREV_DIR, { recursive: true });

const IDS = ['Fence001', 'Fence003', 'Fence006', 'Fence007A', 'Fence007B', 'Fence007C',
  'Fence008A', 'Fence008B', 'Fence008C', 'Grate001', 'Grate002', 'Net004A'];

for (const id of IDS) {
  const res = await fetch(`https://ambientcg.com/api/v2/full_json?id=${id}&include=downloadData`);
  const j = await res.json();
  const a = j.foundAssets?.[0];
  if (!a) { console.log(`!! ${id}: не найден`); continue; }

  const folder = a.downloadFolders.default;
  const zip = folder.downloadFiletypeCategories.zip.downloads.find(d => d.attribute === '2K-JPG');
  const maps = (a.maps || []).map(m => m.category + (m.group ? '/gltf' : '')).join(', ');

  const prev = a.previewImage?.['512-JPG-FFFFFF'] || a.previewImage?.['512-JPG-242424'];
  if (prev) {
    const r = await fetch(prev);
    fs.writeFileSync(path.join(PREV_DIR, `${id}.jpg`), Buffer.from(await r.arrayBuffer()));
  }
  console.log(`=== ${id} (${a.displayName})`);
  console.log(`    tags: ${(a.tags || []).join(', ')}`);
  console.log(`    maps: ${maps}`);
  console.log(`    zip2k: ${zip ? zip.downloadLink + '  (' + (zip.size / 1048576).toFixed(1) + ' MB)' : 'нет'}`);
}
console.log('\nПревью в ' + PREV_DIR);
