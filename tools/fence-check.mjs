// Угол забора: секция без начального столба садится точно в столб соседа.
import * as THREE from 'three';
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
import { Constructor } from '../src/constructor.js';
import { buildPart, hooksFor } from '../src/parts/registry.js';

const mats = {
  frame: new THREE.MeshStandardMaterial({ name: 'Fence_Frame' }),
  panel: new THREE.MeshStandardMaterial({ name: 'Fence_Grate' }),
  base: new THREE.MeshStandardMaterial({ name: 'Fence_Base' }),
  metal: new THREE.MeshStandardMaterial({ name: 'Bld_Metal' }),
};
const ctor = new Constructor({
  scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
  controls: { target: new THREE.Vector3(), update() {}, enabled: true },
  canvas: { addEventListener() {}, removeEventListener() {} },
  build: async (id, opts) => buildPart(id, opts, mats),
  hooks: (id, opts) => hooksFor(id, opts),
});
const probe = () => {
  const p = { pos: null, position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; p.pos = [x, y, z]; } } };
  return p;
};

// A: забор 2×2 м
const optsA = { sections: 2, sectionWidth: 2 };
const gA = buildPart('fence', optsA, mats);
const boxA = new THREE.Box3().setFromObject(gA);
ctor.entries.push({ part: 'fence', opts: optsA, x: 0, y: 0, z: 0, ry: 0, box: boxA });
console.log('A: box.x', boxA.min.x.toFixed(3) + '..' + boxA.max.x.toFixed(3));
console.log('   розетки A:', JSON.stringify(hooksFor('fence', optsA).sockets.map(s => s.x)));

// B: вторая секция без начального столба, ставим близко к торцу A под 90°
const optsB = { sections: 2, sectionWidth: 2, startPost: false };
const gB = buildPart('fence', optsB, mats);
const lb = ctor.localBoxOf(gB);
const p = probe();
const s = ctor.snap(p, lb, 4.35, 0.2, 0, Math.PI / 2, { partId: 'fence', partOpts: optsB });
console.log('B: позиция', p.pos.map(v => +v.toFixed(3)),
  '| штекер B(0) → столб A(4):', Math.abs(p.pos[0] - 4) < 0.01 && Math.abs(p.pos[2]) < 0.01 ? 'ТОЧНО' : 'мимо');
console.log('   snap keys', Object.keys(s), s.x, s.y, s.z);

// эстакада: торцевой узел
for (const endNode of ['none', 'flange', 'header']) {
  const g = buildPart('bld-pipe-rack', { length: 6, endNode }, mats);
  const b = new THREE.Box3().setFromObject(g);
  console.log(`эстакада ${endNode.padEnd(6)}: тр ${String(g.userData.stats.tris).padStart(5)} · x ${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)}`);
}
