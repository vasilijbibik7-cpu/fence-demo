// Создаёт node_modules/three -> ../vendor (junction), чтобы Node-скрипты могли
// импортировать 'three' и 'three/addons/...' без npm install.
// Запуск: node tools/setup-node-links.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NM = path.join(ROOT, 'node_modules');
const TARGET = path.join(ROOT, 'vendor');
const LINK = path.join(NM, 'three');

fs.mkdirSync(NM, { recursive: true });
if (fs.existsSync(LINK)) {
  console.log('node_modules/three уже есть');
} else {
  fs.symlinkSync(path.relative(NM, TARGET), LINK, 'junction');
  console.log('создан node_modules/three -> vendor');
}
