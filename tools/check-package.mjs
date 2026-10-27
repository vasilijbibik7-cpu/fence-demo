// Проверка ZIP-пакета: список файлов + валидность PNG внутри.
import fs from 'node:fs';
import zlib from 'node:zlib';

const file = process.argv[2] || 'export/metal-parts-unity-package.zip';
const buf = fs.readFileSync(file);

const names = [];
const pngCheck = [];

for (let i = 0; i < buf.length - 4; i++) {
  if (!(buf[i] === 0x50 && buf[i + 1] === 0x4b && buf[i + 2] === 0x03 && buf[i + 3] === 0x04)) continue;
  const n = buf.readUInt16LE(i + 26);
  const extra = buf.readUInt16LE(i + 28);
  const size = buf.readUInt32LE(i + 18);
  const method = buf.readUInt16LE(i + 8);
  const name = buf.slice(i + 30, i + 30 + n).toString();
  const data = buf.slice(i + 30 + n + extra, i + 30 + n + extra + size);
  names.push(`${name}  (${(size / 1024).toFixed(0)} КБ)`);
  if (name.endsWith('.png')) {
    try {
      const w = data.readUInt32BE(16);
      const h = data.readUInt32BE(20);
      pngCheck.push(`${name}: PNG ${w}×${h}, ${(size / 1024).toFixed(0)} КБ`);
    } catch (e) {
      pngCheck.push(`${name}: ОШИБКА ${e.message}`);
    }
  }
  i = i + 30 + n + extra + size - 1;
}

console.log(names.join('\n'));
console.log('\n--- PNG ---');
console.log(pngCheck.join('\n'));
console.log(`\nВсего файлов: ${names.length}`);
