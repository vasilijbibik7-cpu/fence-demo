// Докачивает недостающие аддоны three.js в vendor/jsm (post-processing для bloom).
// Версия берётся из vendor/three.core.js, чтобы аддоны совпали с ядром.
//
//   node tools/fetch-addons.mjs
//
// Скачивает с unpkg (jsDelivr) файлы из examples/jsm/ нужной версии.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSM = path.join(ROOT, 'vendor', 'jsm');

// версия из ядра
const core = fs.readFileSync(path.join(ROOT, 'vendor', 'three.core.js'), 'utf8');
const rev = (core.match(/REVISION\s*=\s*'([^']+)'/) || [])[1] || '180';
const tag = 'r' + rev.replace('dev', '');       // 187dev -> r187
console.log(`Ядро three r${rev} -> тянем аддоны ${tag}`);

const SOURCES = [
  (remote) => `https://cdn.jsdelivr.net/gh/mrdoob/three.js@${tag}/examples/jsm/${remote}`,
  (remote) => `https://unpkg.com/three@0.186.0/examples/jsm/${remote}`,
];

const FILES = [
  ['postprocessing/EffectComposer.js', 'postprocessing/EffectComposer.js'],
  ['postprocessing/Pass.js', 'postprocessing/Pass.js'],
  ['postprocessing/RenderPass.js', 'postprocessing/RenderPass.js'],
  ['postprocessing/ShaderPass.js', 'postprocessing/ShaderPass.js'],
  ['postprocessing/MaskPass.js', 'postprocessing/MaskPass.js'],
  ['postprocessing/UnrealBloomPass.js', 'postprocessing/UnrealBloomPass.js'],
  ['postprocessing/OutputPass.js', 'postprocessing/OutputPass.js'],
  ['shaders/CopyShader.js', 'shaders/CopyShader.js'],
  ['shaders/LuminosityHighPassShader.js', 'shaders/LuminosityHighPassShader.js'],
  ['shaders/OutputShader.js', 'shaders/OutputShader.js'],
];

for (const [remote, local] of FILES) {
  const dest = path.join(JSM, local);
  if (fs.existsSync(dest)) { console.log(`SKIP ${local}`); continue; }
  let text = null;
  for (const makeUrl of SOURCES) {
    for (let attempt = 0; attempt < 3 && !text; attempt++) {
      try {
        const res = await fetch(makeUrl(remote));
        if (res.ok) { text = await res.text(); break; }
      } catch (e) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
    if (text) break;
  }
  if (!text) { console.log(`!! не найден ${remote}`); continue; }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, text);
  console.log(`GET  ${local}  (${(text.length / 1024).toFixed(1)} КБ)`);
}

console.log('\nГотово. Аддоны в ' + JSM);
