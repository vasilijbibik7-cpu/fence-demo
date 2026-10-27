// Общие утилиты библиотеки металлоконструкций (kit-of-parts).
//
// КОНВЕНЦИИ ЕДИНЫ ДЛЯ ВСЕХ ПАРТИЙ (важно для сборки в Unity):
//   • размеры в метрах, ось Y — вверх;
//   • origin объекта на уровне земли (y = 0) — prefab ставится на terrain как есть;
//   • +X — «вдоль» конструкции, Z — толщина/глубина;
//   • имена мешей детерминированные: Part_Type_N (используются в Unity);
//   • UV считаются в метрах, делённых на размер тайла текстуры,
//     поэтому repeat = 1 и картинка в three.js совпадает с Unity (Tiling 1,1);
//   • group.userData = { part, options, stats } — реестр кладёт сюда параметры.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { navRole } from './nav.js';

/** Пересчитывает UV по размерам грани (в метрах). scale = 1 / размер_тайла. */
export function boxUV(geometry, scale = 1) {
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    let u, v;
    if (nx >= ny && nx >= nz) { u = pos.getZ(i); v = pos.getY(i); }
    else if (ny >= nx && ny >= nz) { u = pos.getX(i); v = pos.getZ(i); }
    else { u = pos.getX(i); v = pos.getY(i); }
    uv[i * 2] = u * scale;
    uv[i * 2 + 1] = v * scale;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}

/* ------------------------------------------------ СКОШЕННЫЕ КОРОБКИ -- */

/**
 * Параллелепипед со снятой фаской по всем 12 рёбрам.
 * 6 граней + 12 фасок + 8 углов = 44 треугольника (против 12 у BoxGeometry),
 * зато на рёбрах появляется блик — деталь перестаёт выглядеть «пластиковой».
 * UV считаются в метрах/тайл, как у boxUV.
 *
 * @param {number} w,h,d размеры
 * @param {number} c  ширина фаски, м (0.003–0.02 в зависимости от детали)
 * @param {number} scale 1/размер_тайла
 * @returns {THREE.BufferGeometry}
 */
export function chamferGeometry(w, h, d, c = 0.01, scale = 1) {
  const H = [w / 2, h / 2, d / 2];
  c = Math.max(0.0005, Math.min(c, Math.min(H[0], H[1], H[2]) * 0.45));

  const pos = [];
  const uv = [];
  const idx = [];

  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const addv = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };

  const pushVert = (p, n) => {
    pos.push(p[0], p[1], p[2]);
    // UV по доминирующей оси нормали — та же логика, что в boxUV
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    let u, v;
    if (ax >= ay && ax >= az) { u = p[2]; v = p[1]; }
    else if (ay >= ax && ay >= az) { u = p[0]; v = p[2]; }
    else { u = p[0]; v = p[1]; }
    uv.push(u * scale, v * scale);
  };

  const face = (pts) => {
    let p = pts;
    const e1 = sub(p[1], p[0]);
    const e2 = sub(p[2], p[0]);
    let n = cross(e1, e2);
    const center = p.reduce((acc, q) => addv(acc, q), [0, 0, 0]);
    if (dot(n, center) < 0) { p = p.slice().reverse(); n = cross(sub(p[1], p[0]), sub(p[2], p[0])); }
    n = norm(n);
    const base = pos.length / 3;
    for (const q of p) pushVert(q, n);
    if (p.length === 4) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else idx.push(base, base + 1, base + 2);
  };

  // 6 основных граней (каждая вжата на c по двум осям)
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3;
    const e = (a + 2) % 3;
    for (const s of [-1, 1]) {
      const p = [0, 0, 0];
      p[a] = s * H[a];
      const q = (sb, se) => {
        const r = p.slice();
        r[b] = sb * (H[b] - c);
        r[e] = se * (H[e] - c);
        return r;
      };
      face([q(-1, -1), q(-1, 1), q(1, 1), q(1, -1)]);
    }
  }

  // 12 фасок вдоль рёбер
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3;
    const e = (a + 2) % 3;
    for (const sa of [-1, 1]) {
      for (const sb of [-1, 1]) {
        const q = (onA, se) => {
          const r = [0, 0, 0];
          r[a] = onA ? sa * H[a] : sa * (H[a] - c);
          r[b] = onA ? sb * (H[b] - c) : sb * H[b];
          r[e] = se * (H[e] - c);
          return r;
        };
        face([q(true, -1), q(true, 1), q(false, 1), q(false, -1)]);
      }
    }
  }

  // 8 угловых треугольников
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        face([
          [sx * H[0], sy * (H[1] - c), sz * (H[2] - c)],
          [sx * (H[0] - c), sy * H[1], sz * (H[2] - c)],
          [sx * (H[0] - c), sy * (H[1] - c), sz * H[2]],
        ]);
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Готовая скошенная коробка-меш (фаска по умолчанию 1 см). */
export function chamferBox(w, h, d, mat, { c = 0.01, scale = 1 } = {}) {
  const m = new THREE.Mesh(chamferGeometry(w, h, d, c, scale), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Счётчик полигонов для HUD. */export function partStats(group) {
  let tris = 0, meshes = 0;
  group.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    const g = o.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return { meshes, tris: Math.round(tris) };
}

/* ------------------------------------------ СЛИЯНИЕ МЕШЕЙ ПО МАТЕРИАЛУ -- */

/** Приводит геометрию к общему набору атрибутов (position/normal/uv) и индексу. */
function normalizeGeometry(g) {
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  const count = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (!g.index) {
    const arr = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    for (let i = 0; i < count; i++) arr[i] = i;
    g.setIndex(new THREE.BufferAttribute(arr, 1));
  }
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}

/** Убирает пустые группы после слияния. */
function pruneEmpty(node, root) {
  let n = node;
  while (n && n !== root) {
    if (n.children.length === 0) {
      const p = n.parent;
      p.remove(n);
      n = p;
    } else break;
  }
}

/**
 * Сливает меши по материалу и по роли (проходимая поверхность / укрытие / деталь).
 *
 * Зачем: высотка — это 1000+ мешей, а в Unity каждый меш = объект и draw call.
 * После слияния остаётся handful мешей на материал, а роль сохраняется в имени
 * (`Walkable_Bld_Surface`, `Cover_Bld_Metal`, `Detail_Bld_Glass`) — навмеш и
 * каталог продолжают работать.
 *
 * @param {THREE.Group} group
 * @param {{walkable?:string[], cover?:string[]}} nav
 * @returns {{before:number, after:number}} было/стало мешей
 */
export function mergeByMaterial(group, nav = {}) {
  const keep = nav.keep || [];
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const originals = [];

  group.traverse((o) => {
    if (!o.isMesh || !o.geometry || Array.isArray(o.material)) return;
    // эти меши не сливаем: их имена важны (стены квартир → препятствия для NPC)
    for (const p of keep) if (o.name.startsWith(p)) return;
    const role = navRole(o.name, nav);
    const key = `${role}|${o.material.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = {
        role,
        material: o.material,
        castShadow: o.castShadow,
        receiveShadow: o.receiveShadow,
        geos: [],
      };
      buckets.set(key, b);
    }
    const g = normalizeGeometry(o.geometry.clone());
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    b.geos.push(g);
    originals.push(o);
  });

  if (!originals.length) return { before: 0, after: 0 };

  // сначала сливаем — если что-то не сошлось, оставляем как есть
  const ready = [];
  for (const b of buckets.values()) {
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (!merged) {
      for (const g of b.geos) g.dispose();
      return { before: originals.length, after: originals.length };
    }
    ready.push({ b, merged });
  }

  const used = new Set();
  for (const { b, merged } of ready) {
    for (const g of b.geos) if (g !== merged) g.dispose();
    const mesh = new THREE.Mesh(merged, b.material);
    const base = `${b.role}_${b.material.name || 'Mesh'}`;
    let name = base;
    let i = 2;
    while (used.has(name)) name = `${base}_${i++}`;
    used.add(name);
    mesh.name = name;
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    group.add(mesh);
  }

  for (const o of originals) {
    const parent = o.parent;
    parent.remove(o);
    o.geometry.dispose();
    if (parent && parent !== group) pruneEmpty(parent, group);
  }

  return { before: originals.length, after: group.children.length };
}


/* ------------------------------------------------------------- изношенность -- */

/** Тёмный «погасший» неон — один материал на всю библиотеку. */
let offNeonMat = null;
function offNeonMaterial() {
  if (!offNeonMat) {
    offNeonMat = new THREE.MeshStandardMaterial({
      name: 'Bld_Neon_Off', color: 0x14171a, roughness: 0.85, metalness: 0.25,
    });
  }
  return offNeonMat;
}

/** Имена, которые изношенность не трогает: несущие элементы и навигация. */
const WEAR_SAFE = [
  'Walkable', 'Cover', 'Step', 'Landing', 'Deck', 'Floor', 'Stair', 'Plate',
  'Rail', 'Handrail', 'Parapet', 'Balcony', 'Pad', 'Roof', 'Column', 'Post',
  'Leg', 'Base', 'Foot', 'Support', 'Frame',
];

/** Детерминированный ГПСЧ (LCG, как в мебели). */
function lcg(seed) {
  let s = (Math.floor(seed) || 1) & 0x7fffffff;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/**
 * Повреждённость/изношенность: перекошенные панели, выпавшие мелкие детали
 * и погасший неон. Работает после сборки и до слияния мешей (детерминированно
 * по seed). Несущие и навигационные меши не трогает (WEAR_SAFE).
 *
 * @param {THREE.Group} group собранная партия
 * @param {number} level 0..1 (0 — без изменений)
 * @param {number} seed базовое зерно партии
 */
export function applyWear(group, level = 0, seed = 11) {
  if (level <= 0) return group;
  const rand = lcg(seed * 13 + 7);
  const items = [];
  group.traverse((o) => { if (o.isMesh) items.push(o); });

  const size = new THREE.Vector3();
  for (const mesh of items) {
    const n = mesh.name || '';
    if (WEAR_SAFE.some((p) => n.startsWith(p))) continue;
    if (!mesh.geometry) continue;
    mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox;
    if (!bb) continue;
    bb.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z);

    // перекос панели: небольшой наклон и сдвиг
    if (maxDim > 0.35 && rand() < level * 0.3) {
      mesh.rotation.x += (rand() - 0.5) * level * 0.09;
      mesh.rotation.y += (rand() - 0.5) * level * 0.09;
      mesh.rotation.z += (rand() - 0.5) * level * 0.05;
      mesh.position.y += (rand() - 0.5) * level * 0.05;
    }
    // выпавшая мелкая деталь
    if (maxDim < 0.55 && rand() < level * 0.28) {
      mesh.parent.remove(mesh);
      continue;
    }
    // погасший неон
    const matName = (mesh.material && mesh.material.name) || '';
    if (/Neon/i.test(matName) && rand() < level * 0.5) {
      mesh.material = offNeonMaterial();
    }
  }
  return group;
}


/** Координатная рамка меша: локально расходится вдоль произвольного направления. */
export function place(mesh, from, to) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  mesh.position.copy(mid);
  mesh.lookAt(b);
  return mesh;
}

/** Прямоугольная рамка из стержней сечением s (в плоскости XY, центр в origin). */
export function frameRect(w, h, s, scale) {
  const legG = new THREE.BoxGeometry(s, h - s, s);
  boxUV(legG, scale);
  const barG = new THREE.BoxGeometry(w, s, s);
  boxUV(barG, scale);
  const left = new THREE.Mesh(legG.clone());
  left.position.x = -(w - s) / 2;
  const right = new THREE.Mesh(legG.clone());
  right.position.x = (w - s) / 2;
  const bottom = new THREE.Mesh(barG.clone());
  bottom.position.y = -(h - s) / 2;
  const top = new THREE.Mesh(barG.clone());
  top.position.y = (h - s) / 2;
  return new THREE.Group().add(left, right, bottom, top);
}

/* ------------------------------------------------------------- детали -- */

/**
 * Круглая труба длиной len вдоль оси axis ('x' | 'y' | 'z').
 * Цилиндр three.js по умолчанию вдоль Y — поворачиваем.
 */
export function tubeGeometry(len, radius, axis = 'x', segments = 12) {
  const g = new THREE.CylinderGeometry(radius, radius, len, segments);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  else if (axis === 'z') g.rotateX(Math.PI / 2);
  return g;
}

/** Болт/шпилька: цилиндр + шайба. */
export function boltGeometry(r = 0.008, len = 0.05, axis = 'y') {
  const shaft = tubeGeometry(len, r, axis, 8);
  return shaft;
}

/** Квадратная фланцевая пластина под стойку (основание). */
export function basePlateGeometry(tubeSize, plateSize = null, thick = 0.014) {
  const p = plateSize || Math.max(0.16, tubeSize * 2.6);
  return new THREE.BoxGeometry(p, thick, p);
}

/** Анкерные болты по углам фланца (4 шт.), смещения по X/Z. */
export function anchorOffsets(plateSize, inset = 0.035) {
  const d = plateSize / 2 - inset;
  return [[-d, -d], [d, -d], [-d, d], [d, d]];
}

/**
 * Панель-решётка в плоскости XY (alpha — плоскость, geo — прутки).
 * Возвращает меш с origin в центре панели.
 */
export function gratePanel(width, height, { mode = 'alpha', tile = 0.8, cell = 0.1, thickness = 0.016 }, material) {
  let geo;
  if (mode === 'geo') {
    const parts = [];
    const nx = Math.max(1, Math.round(width / cell));
    const ny = Math.max(1, Math.round(height / cell));
    const stepX = width / nx, stepY = height / ny;
    for (let i = 0; i <= nx; i++) {
      parts.push(chamferGeometry(thickness, height, thickness, 0.003)
        .translate(-width / 2 + i * stepX, 0, 0));
    }
    for (let j = 0; j <= ny; j++) {
      parts.push(chamferGeometry(width, thickness, thickness, 0.003)
        .translate(0, -height / 2 + j * stepY, 0));
    }
    geo = mergeGeometries(parts, false);
    boxUV(geo, 1 / tile);
  } else {
    geo = new THREE.PlaneGeometry(width, height);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let k = 0; k < pos.count; k++) {
      uv.setXY(k, (pos.getX(k) + width / 2) / tile, (pos.getY(k) + height / 2) / tile);
    }
    uv.needsUpdate = true;
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Добавляет меш в группу с позицией/именем — короткий синтаксис для партий. */
export function add(group, mesh, name, x = 0, y = 0, z = 0, rot = null) {
  mesh.name = name;
  mesh.position.set(x, y, z);
  if (rot) mesh.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/** Кисть-столбик: квадратная или круглая труба с заглушкой. */
export function postGeometry(shape, size, height, scale) {
  let g;
  if (shape === 'round') g = tubeGeometry(height, size / 2, 'y', 16);
  else if (shape === 'rect') g = new THREE.BoxGeometry(size, height, size * 0.65);
  else g = new THREE.BoxGeometry(size, height, size);
  boxUV(g, scale);
  return g;
}
