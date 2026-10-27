// Проверка модульных элементов стен: варианты проёмов, угловой блок, нащельник.
import * as THREE from 'three';
import { buildPart, hooksFor } from '../src/parts/registry.js';

const m = (n) => new THREE.MeshStandardMaterial({ name: n });
const mats = {
  frame: m('Fence_Frame'), surface: m('Bld_Surface'), metal: m('Bld_Metal'),
  glass: m('Bld_Glass'), neon: m('Bld_Neon'), plastic: m('Bld_Plastic'),
};

const box = (g) => {
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g);
  const s = b.getSize(new THREE.Vector3());
  return `${s.x.toFixed(2)}×${s.y.toFixed(2)}×${s.z.toFixed(2)} @(${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)}, ${b.min.y.toFixed(2)}..${b.max.y.toFixed(2)}, ${b.min.z.toFixed(2)}..${b.max.z.toFixed(2)})`;
};

for (const variant of ['grid', 'window', 'door', 'solid']) {
  const g = buildPart('bld-wall', { variant }, mats);
  const h = hooksFor('bld-wall', { variant });
  console.log(
    `стена ${variant.padEnd(7)}: мешей ${String(g.userData.stats.meshes).padStart(3)} · тр ${String(g.userData.stats.tris).padStart(5)} · ${box(g)}`
    + (h ? ` · розетка {x ${h.sockets[0].x}, y ${h.sockets[0].y}, ${h.sockets[0].w}×${h.sockets[0].h}}` : ''),
  );
}

const corner = buildPart('bld-corner', {}, mats);
console.log(`угол: мешей ${corner.userData.stats.meshes} · тр ${corner.userData.stats.tris} · ${box(corner)}`);
// ожидаемое: x 0..3.15, z 0..3.15

for (const kind of ['seam', 'skirting', 'cornice']) {
  const t = buildPart('bld-trim', { kind }, mats);
  console.log(`нащельник ${kind.padEnd(9)}: тр ${String(t.userData.stats.tris).padStart(4)} · ${box(t)}`);
}

const win = buildPart('bld-window', {}, mats);
const door = buildPart('bld-door', {}, mats);
console.log(`окно: ${box(win)} · штекер ${JSON.stringify(hooksFor('bld-window'))}`);
console.log(`дверь: ${box(door)} · штекер ${JSON.stringify(hooksFor('bld-door'))}`);
