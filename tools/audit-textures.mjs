// Аудит наборов: чего не хватает на диске (AO / Metalness), чтобы не ловить 404.
import fs from 'node:fs';
import { TEXTURE_SETS } from '../src/materials.js';

for (const [key, s] of Object.entries(TEXTURE_SETS)) {
  const base = `assets/textures/${s.dir}/${s.file}`;
  const ao = fs.existsSync(`${base}_AmbientOcclusion.jpg`);
  const metal = fs.existsSync(`${base}_Metalness.jpg`);
  const wantMetal = s.metal !== false;
  const flags = [];
  if (!ao) flags.push('NO_AO');
  if (wantMetal && !metal) flags.push('NO_METAL(file)');
  if (!wantMetal && metal) flags.push('METAL_UNUSED');
  if (flags.length) console.log(key.padEnd(24), flags.join(' '));
}
