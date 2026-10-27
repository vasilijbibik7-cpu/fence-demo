// Поиск ассетов ambientCG по ключевым словам.
//   node tools/search-assets.mjs concrete panel
//   node tools/search-assets.mjs "painted metal" corrugated
//
// Печатает компактную таблицу: id | имя | теги | размер 2K-JPG.

const q = process.argv.slice(2).join(' ') || 'concrete';
const url = `https://ambientcg.com/api/v2/full_json?q=${encodeURIComponent(q)}&type=Material`
  + `&limit=60&include=downloadData&sort=popular`;

const res = await fetch(url);
if (!res.ok) { console.error('HTTP', res.status); process.exit(1); }
const j = await res.json();
const assets = j.foundAssets || [];

console.log(`Запрос: "${q}" — найдено ${assets.length}\n`);
for (const a of assets) {
  const folder = a.downloadFolders?.default;
  const zip = folder?.downloadFiletypeCategories?.zip?.downloads?.find(d => d.attribute === '2K-JPG')
    || folder?.downloadFiletypeCategories?.zip?.downloads?.find(d => d.attribute === '1K-JPG');
  const maps = (a.maps || []).map(m => m.category).join(',');
  console.log([
    (a.assetId || '').padEnd(14),
    (a.displayName || '').slice(0, 38).padEnd(38),
    zip ? `${zip.attribute} ${(zip.size / 1048576).toFixed(1)}MB` : '—'.padEnd(16),
    maps.includes('Opacity') ? 'ALPHA' : '    ',
    (a.tags || []).slice(0, 6).join(','),
  ].join(' | '));
}
