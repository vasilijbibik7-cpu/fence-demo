// Проверка catalog.json внутри Unity-пакета.
import fs from 'node:fs';
import { inflateRawSync } from 'node:zlib';

const buf = fs.readFileSync('export/metal-parts-unity-package.zip');
for (let i = 0; i < buf.length - 4; i++) {
  if (!(buf[i] === 0x50 && buf[i + 1] === 0x4b && buf[i + 2] === 0x03 && buf[i + 3] === 0x04)) continue;
  const n = buf.readUInt16LE(i + 26);
  const name = buf.slice(i + 30, i + 30 + n).toString();
  if (!name.endsWith('catalog.json')) {
    const extra = buf.readUInt16LE(i + 28);
    i = i + 30 + n + extra + buf.readUInt32LE(i + 18) - 1;
    continue;
  }
  const size = buf.readUInt32LE(i + 18);
  const extra = buf.readUInt16LE(i + 28);
  const data = buf.slice(i + 30 + n + extra, i + 30 + n + extra + size);
  const json = JSON.parse(data.toString());   // zip.js пишет STORE — без сжатия
  console.log(JSON.stringify(json, null, 2).slice(0, 1400));
  break;
}
