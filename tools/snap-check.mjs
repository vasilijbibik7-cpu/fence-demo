// Угловая стыковка в конструкторе: две стены под 90° сходятся «в торец» + «в грани».
import * as THREE from 'three';
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
import { Constructor } from '../src/constructor.js';
import { buildPart, hooksFor } from '../src/parts/registry.js';

const mats = {
  frame: new THREE.MeshStandardMaterial({ name: 'Fence_Frame' }),
  surface: new THREE.MeshStandardMaterial({ name: 'Bld_Surface' }),
  metal: new THREE.MeshStandardMaterial({ name: 'Bld_Metal' }),
  glass: new THREE.MeshStandardMaterial({ name: 'Bld_Glass' }),
  neon: new THREE.MeshStandardMaterial({ name: 'Bld_Neon' }),
  plastic: new THREE.MeshStandardMaterial({ name: 'Bld_Plastic' }),
};

const ctor = new Constructor({
  scene: new THREE.Scene(),
  camera: new THREE.PerspectiveCamera(),
  controls: { target: new THREE.Vector3(), update() {}, enabled: true },
  canvas: { addEventListener() {}, removeEventListener() {} },
  build: async (id, opts) => buildPart(id, opts, mats),
  hooks: (id, opts) => hooksFor(id, opts),
});
const probe = () => {
  const p = { pos: null, position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; p.pos = [x, y, z]; } } };
  return p;
};

// сосед: стена A вдоль X на (0,0,0)
const gA = buildPart('bld-wall', {}, mats);
const boxA = new THREE.Box3().setFromObject(gA);
boxA.translate(new THREE.Vector3(0, 0, 0));
ctor.entries.push({ part: 'bld-wall', opts: null, x: 0, y: 0, z: 0, ry: 0, box: boxA });

// двигаем: стена B повёрнута на 90°, близко к углу (торцом к лицевой грани A)
const gB = buildPart('bld-wall', {}, mats);
const lb = ctor.localBoxOf(gB);
const p = probe();
const s = ctor.snap(p, lb, 0.1, 0.35, 0, Math.PI / 2, { partId: 'bld-wall', partOpts: null });
console.log('угол: позиция', p.pos.map((v) => +v.toFixed(3)),
  '| boxB.x', boxA.min.x.toFixed(3), 'ждали грань гранью');
const b2 = ctor.boxAt(lb, s.x, s.y, s.z, Math.PI / 2);
console.log('  B: x', b2.min.x.toFixed(3) + '..' + b2.max.x.toFixed(3),
  'z', b2.min.z.toFixed(3) + '..' + b2.max.z.toFixed(3));
console.log('  щель по X от 0:', Math.abs(b2.min.x - boxA.min.x).toFixed(4),
  '| стык по Z к грани A (0.125):', Math.abs(b2.max.z - boxA.max.z).toFixed(4));

// коллинеарный стык не должен ломаться: B вдоль X рядом с A
const p2 = probe();
const s2 = ctor.snap(p2, lb, 3.1, 0.0, 0, 0, { partId: 'bld-wall', partOpts: null });
const b3 = ctor.boxAt(lb, s2.x, s2.y, s2.z, 0);
console.log('встык: B.x', b3.min.x.toFixed(3) + '..' + b3.max.x.toFixed(3),
  '(жили 3.0 = max A:', boxA.max.x.toFixed(3) + ')');
