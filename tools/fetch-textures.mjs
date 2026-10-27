// Скачивает PBR-текстуры забора с ambientCG (CC0) и распаковывает в assets/textures/<id>/
// Запуск: node tools/fetch-textures.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.cache');
const DEST = path.join(ROOT, 'assets', 'textures');
fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(DEST, { recursive: true });

// id ассета -> [разрешение, человекочитаемое имя]
const ASSETS = [
  ['Fence007B', '2K-JPG', 'fence-grate-welded'],   // сварная сетка-решётка (основная)
  ['Fence008C', '1K-JPG', 'fence-grid-square'],    // квадратная сетка
  ['Fence001', '1K-JPG', 'fence-wire-mesh'],       // сетка-рабица
  ['Metal003', '2K-JPG', 'metal-steel-scratched'], // сталь для каркаса (основная)
  ['Metal009', '1K-JPG', 'metal-steel-brushed'],   // сталь, шлифованная (альтернатива)

  // --- киберпанк-наборы для модулей зданий ---
  ['Concrete042C', '2K-JPG', 'bld-concrete-mesh'],    // бетон + металлическая сетка + ржавчина (герой-фасад)
  ['Concrete036', '1K-JPG', 'bld-concrete-dark'],     // тёмная старая штукатурка
  ['Concrete033', '1K-JPG', 'bld-concrete-bunker'],   // бетон, зелень, плесень (подвал/внутри)
  ['Concrete008', '1K-JPG', 'bld-floor-tiles'],       // плитка/пол
  ['PaintedMetal014', '1K-JPG', 'bld-metal-painted'],  // окрашенный металл с ржавчиной (серый)
  ['PaintedMetal003', '1K-JPG', 'bld-metal-blue'],     // синий окрашенный металл (акцент)
  ['PaintedMetal017', '1K-JPG', 'bld-danger-sign'],    // панель с предупреждением
  ['MetalPlates013', '1K-JPG', 'bld-plates-rust'],     // металлические плиты с ржавчиной
  ['Metal053C', '1K-JPG', 'bld-iron-rust'],           // старое ржавое железо (трубы, лестницы)
  ['CorrugatedSteel007A', '1K-JPG', 'bld-corrugated-blue'],  // гофрированный лист, синий
  ['CorrugatedSteel006A', '1K-JPG', 'bld-corrugated-green'], // гофра, зелень + ржавчина
  ['MetalWalkway014', '1K-JPG', 'bld-walkway'],        // решётчатый настил с ржавчиной (мостки)

  // --- полимеры и пластик ---
  ['Plastic006', '1K-JPG', 'bld-poly-dark'],           // чёрный гладкий пластик (поликарбонат)
  ['Plastic012B', '1K-JPG', 'bld-poly-scratched'],     // чёрный пластик, потёртый
  ['Plastic015A', '1K-JPG', 'bld-plastic-blue'],       // синий пластик
  ['Plastic009', '1K-JPG', 'bld-plastic-green'],       // тёмно-зелёный пластик
  ['Plastic018A', '1K-JPG', 'bld-plastic-grey'],       // серый пластик
  ['Fabric004', '1K-JPG', 'bld-carbon'],               // карбон (ткань)

  // --- улица ---
  ['Road007', '1K-JPG', 'bld-asphalt-line'],           // асфальт с разметкой
  ['Asphalt033', '1K-JPG', 'bld-asphalt'],              // тёмный асфальт
  ['Asphalt025C', '1K-JPG', 'bld-asphalt-wet'],         // мокрый асфальт (лужи)

  // --- интерьеры ---
  ['PaintedPlaster006', '1K-JPG', 'bld-wall-painted'],  // окрашенная штукатурка (стены комнат)
];

const sleep = ms => new Promise(r => setTimeout(r, ms));

for (const [id, attr, name] of ASSETS) {
  const dir = path.join(DEST, name);
  if (fs.existsSync(dir) && fs.readdirSync(dir).some(f => /Color\.(jpg|png)$/i.test(f))) {
    console.log(`SKIP ${id} -> ${name} (уже есть)`);
    continue;
  }
  const url = `https://ambientcg.com/get?file=${id}_${attr}.zip`;
  const zip = path.join(CACHE, `${id}_${attr}.zip`);
  console.log(`GET  ${id} ${attr} ...`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) { console.log(`  !! HTTP ${res.status} для ${id}`); continue; }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(zip, buf);
  console.log(`  скачано ${(buf.length / 1048576).toFixed(1)} МБ`);

  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('powershell', ['-NoProfile', '-Command',
    `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${dir}' -Force`]);

  // ambientCG кладёт карты в подпапку с id ассета — разворачиваем в корень
  const inner = path.join(dir, id);
  if (fs.existsSync(inner)) {
    for (const f of fs.readdirSync(inner)) {
      fs.renameSync(path.join(inner, f), path.join(dir, f));
    }
    fs.rmSync(inner, { recursive: true, force: true });
  }
  const files = fs.readdirSync(dir).sort();
  console.log(`  -> ${name}: ${files.filter(f => !/preview/i.test(f)).join(', ')}`);

  // оставляем только карты (jpg) + превью, служебные форматы (usdc/blend/tres) не нужны
  for (const f of fs.readdirSync(dir)) {
    if (!/\.jpe?g$/i.test(f)) fs.rmSync(path.join(dir, f), { force: true });
  }
  // архив больше не нужен
  fs.rmSync(zip, { force: true });
  await sleep(700);
}
console.log('\nГотово. Текстуры в ' + DEST);
