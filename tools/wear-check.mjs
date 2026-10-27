// Быстрая проверка изношенности: сравнение партий с wear 0 / 60 / 100.
import * as THREE from 'three';
import { buildPart } from '../src/parts/registry.js';

const m = (n) => new THREE.MeshStandardMaterial({ name: n });
const mats = {
  frame: m('Fence_Frame'), panel: m('Fence_Grate'), surface: m('Bld_Surface'),
  metal: m('Bld_Metal'), glass: m('Bld_Glass'), neon: m('Bld_Neon'),
  wall: m('Bld_Wall'), floor: m('Bld_Floor'), plastic: m('Bld_Plastic'),
};

for (const [id, opts] of [
  ['fence', {}],
  ['bld-scifi-tower', { floors: 4, cutaway: true, merge: false }],
  ['furn-bed', {}],
  ['lamp', {}],
]) {
  for (const wear of [0, 60, 100]) {
    const g = buildPart(id, { ...opts, wear }, mats);
    let usedNeon = 0, usedOff = 0;
    g.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      const n = (o.material && o.material.name) || '';
      if (/^Bld_Neon$/.test(n)) usedNeon++;
      if (n === 'Bld_Neon_Off') usedOff++;
    });
    console.log(
      `${id.padEnd(18)} wear ${String(wear).padStart(3)}%:`
      + ` мешей ${String(g.userData.stats.meshes).padStart(4)}`
      + ` · тр ${String(g.userData.stats.tris).padStart(6)}`
      + ` · неон вкл ${usedNeon} / погас ${usedOff}`,
    );
  }
}
