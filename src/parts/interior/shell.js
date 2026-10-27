// ОБОЛОЧКА ПОМЕЩЕНИЯ — общая основа для модулей квартир/интерьеров.
//
// Планировка: комната W×D, высота H. Стены строятся с прямоугольными проёмами
// (дверь, окно) — как в настоящей кладке. Origin — в левом переднем углу
// на уровне пола, комната растёт в +X (ширина) и +Z (глубина), вверх +Y.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { boxUV, add, tubeGeometry, chamferGeometry } from '../shared.js';

/** Стена с проёмами: собирает полосы вокруг прямоугольных вырезов. */
export function interiorWall(width, height, thickness, holes = [], mat, tile = 2) {
  const geos = [];
  const T = thickness;

  const box = (x, y, w, h) => {
    if (w <= 0.002 || h <= 0.002) return;
    const g = new THREE.BoxGeometry(w, h, T);
    boxUV(g, 1 / tile);
    // проёмы задаются от левого края стены, а origin стены — в её центре
    g.translate(x + w / 2 - width / 2, y + h / 2, 0);
    geos.push(g);
  };

  // разбиваем стену по вертикали на полосы между проёмами (сортируем по X)
  const sorted = [...holes].sort((a, b) => a.x - b.x);
  let cursor = 0;
  for (const h of sorted) {
    const hx0 = h.x;
    const hx1 = h.x + h.w;
    // сплошная часть слева
    box(cursor, 0, hx0 - cursor, height);
    // части над и под проёмом
    if (h.y > 0) box(hx0, 0, h.w, h.y);                       // под проёмом
    if (h.y + h.h < height) box(hx0, h.y + h.h, h.w, height - h.y - h.h);
    cursor = hx1;
  }
  box(cursor, 0, width - cursor, height);

  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'Wall';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Оболочка комнаты: пол, потолок, 4 стены с проёмами, плинтус, трубы под потолком.
 *
 * @param {object} o
 *   width, depth, height — габариты
 *   wallThickness — толщина стен
 *   doors: [{ wall:'front'|'back'|'left'|'right', x, w, h }] — x от левого края стены
 *   windows: [{ wall, x, w, h, y }]
 *   ceilingPipes: bool — трубы и короба под потолком
 * @param {object} materials  wall / floor / ceiling / metal / neon / glass
 */
export function roomShell(o, materials, {
  wallMat = null, floorMat = null, ceilingMat = null, metalMat = null,
  tileWall = 1.2, tileFloor = 1.2,
} = {}) {
  const group = new THREE.Group();
  group.name = 'Room';

  const wMat = wallMat || materials.wall || materials.surface || materials.frame;
  const fMat = floorMat || materials.floor || materials.surface || materials.frame;
  const cMat = ceilingMat || materials.surface || materials.frame;
  const mMat = metalMat || materials.metal || materials.frame;

  const W = o.width, D = o.depth, H = o.height;
  const T = o.wallThickness ?? 0.15;

  // пол
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, D), fMat);
  boxUV(floor.geometry, 1 / tileFloor);
  floor.name = 'Floor';
  floor.position.set(W / 2, -0.06, D / 2);
  floor.receiveShadow = true;
  group.add(floor);

  // потолок
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, D), cMat);
  boxUV(ceil.geometry, 1 / tileFloor);
  ceil.name = 'Ceiling';
  ceil.position.set(W / 2, H + 0.06, D / 2);
  group.add(ceil);

  // стены
  const doorHole = (wall) => (o.doors || []).filter(d => d.wall === wall)
    .map(d => ({ x: d.x, w: d.w, y: 0, h: d.h ?? 2.05 }));
  const winHole = (wall) => (o.windows || []).filter(w => w.wall === wall)
    .map(w => ({ x: w.x, w: w.w, y: w.y ?? 0.9, h: w.h ?? 1.4 }));

  const walls = {
    // передняя стена (z = 0), смотрит наружу (-Z)
    front: { len: W, pos: [W / 2, 0, -T / 2], rot: 0 },
    // задняя (z = D)
    back: { len: W, pos: [W / 2, 0, D + T / 2], rot: Math.PI },
    // левая (x = 0)
    left: { len: D, pos: [-T / 2, 0, D / 2], rot: -Math.PI / 2 },
    // правая (x = W)
    right: { len: D, pos: [W + T / 2, 0, D / 2], rot: Math.PI / 2 },
  };

  for (const [name, def] of Object.entries(walls)) {
    const holes = [...doorHole(name), ...winHole(name)];
    const mesh = interiorWall(def.len, H, T, holes, wMat, tileWall);
    mesh.name = `Wall_${name}`;
    mesh.position.set(...def.pos);
    mesh.rotation.y = def.rot;
    group.add(mesh);
  }

  // плинтус
  const skirt = new THREE.Mesh(chamferGeometry(W, 0.1, 0.03), mMat);
  boxUV(skirt.geometry, 1);
  skirt.name = 'Skirting_F';
  skirt.position.set(W / 2, 0.05, 0.02);
  group.add(skirt);

  // окна (стекло + рама)
  for (const win of (o.windows || [])) {
    const def = walls[win.wall];
    const g = new THREE.Group();
    g.name = `Window_${win.wall}`;
    const w = win.w, h = win.h ?? 1.4, y = win.y ?? 0.9;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), materials.glass);
    glass.name = 'Glass';
    g.add(glass);
    const frameMat = mMat;
    const s = 0.05;
    const mk = (gw, gh, gx, gy, name) => {
      const m = new THREE.Mesh(chamferGeometry(gw, gh, 0.08), frameMat);
      boxUV(m.geometry, 1);
      m.name = name;
      m.position.set(gx, gy, 0);
      g.add(m);
    };
    mk(w + s * 2, s, 0, h / 2, 'Frame_Top');
    mk(w + s * 2, s, 0, -h / 2, 'Frame_Bottom');
    mk(s, h, -w / 2, 0, 'Frame_Left');
    mk(s, h, w / 2, 0, 'Frame_Right');
    // подоконник с выносом внутрь комнаты
    const sill = new THREE.Mesh(chamferGeometry(w + 0.2, 0.04, 0.26, 0.008), mMat);
    boxUV(sill.geometry, 1);
    sill.name = 'Sill';
    sill.position.set(0, -h / 2 - 0.06, 0.08);
    g.add(sill);
    g.position.set(win.x + w / 2, y + h / 2, 0);
    // позиционируем окно на своей стене
    if (win.wall === 'front') g.position.z = -0.02;
    else if (win.wall === 'back') { g.position.z = D + 0.02; g.rotation.y = Math.PI; }
    else if (win.wall === 'left') { g.position.set(0.02, g.position.y, win.x + w / 2); g.rotation.y = -Math.PI / 2; }
    else { g.position.set(W - 0.02, g.position.y, win.x + w / 2); g.rotation.y = Math.PI / 2; }
    group.add(g);
  }

  // двери (полотно в проёме)
  for (const door of (o.doors || [])) {
    const g = new THREE.Group();
    g.name = `Door_${door.wall}`;
    const dw = door.w, dh = door.h ?? 2.05;
    const leaf = new THREE.Mesh(chamferGeometry(dw - 0.04, dh - 0.04, 0.05), mMat);
    boxUV(leaf.geometry, 1);
    leaf.name = 'Leaf';
    leaf.position.set(0, 0, 0);
    g.add(leaf);
    const handle = new THREE.Mesh(chamferGeometry(0.05, 0.05, 0.12), mMat);
    boxUV(handle.geometry, 1);
    handle.name = 'Handle';
    handle.position.set(dw / 2 - 0.12, 0, -0.07);
    g.add(handle);

    // наличник: накладка вокруг проёма (иначе дверь выглядит «дыркой в стене»)
    const cs = 0.065;
    const mkCase = (cw, ch, cx, cy, name) => {
      const m = new THREE.Mesh(chamferGeometry(cw, ch, 0.035, 0.006), mMat);
      boxUV(m.geometry, 1);
      m.name = name;
      m.position.set(cx, cy, 0.035);
      g.add(m);
    };
    mkCase(cs, dh + cs, -dw / 2 - cs / 2 + 0.005, cs / 2, 'Casing_L');
    mkCase(cs, dh + cs, dw / 2 + cs / 2 - 0.005, cs / 2, 'Casing_R');
    mkCase(dw + cs * 2, cs, 0, dh / 2 + cs / 2, 'Casing_T');
    g.position.set(door.x + dw / 2, dh / 2, 0);
    if (door.wall === 'front') g.position.z = -0.02;
    else if (door.wall === 'back') { g.position.z = D + 0.02; g.rotation.y = Math.PI; }
    else if (door.wall === 'left') { g.position.set(0.02, g.position.y, door.x + dw / 2); g.rotation.y = -Math.PI / 2; }
    else { g.position.set(W - 0.02, g.position.y, door.x + dw / 2); g.rotation.y = Math.PI / 2; }
    group.add(g);
  }

  // трубы и короба под потолком
  if (o.ceilingPipes !== false) {
    for (let i = 0; i < 3; i++) {
      const r = 0.03 + i * 0.015;
      const p = new THREE.Mesh(tubeGeometry(W - 0.1, r, 'x', 8), mMat);
      boxUV(p.geometry, 1);
      p.name = `CeilingPipe_${i}`;
      p.position.set(W / 2, H - 0.18 - (i % 2) * 0.1, D * (0.25 + i * 0.18));
      group.add(p);
    }
    const duct = new THREE.Mesh(chamferGeometry(W - 0.2, 0.22, 0.28), mMat);
    boxUV(duct.geometry, 1);
    duct.name = 'Duct';
    duct.position.set(W / 2, H - 0.24, D * 0.72);
    group.add(duct);
  }

  void walls;
  return group;
}

/**
 * Убирает оболочку помещения (стены, пол, потолок, окна) — комната живёт
 * внутри этажа здания: пол, стены и потолок там уже есть.
 * @param {THREE.Group} group
 * @returns {THREE.Group}
 */
export function stripShell(group) {
  for (const child of group.children.slice()) {
    if (child.name === 'Room') group.remove(child);
  }
  return group;
}

/** Неоновая потолочная лампа/светильник. */
export function ceilingLamp(materials, { w = 0.6, d = 0.18 } = {}) {
  const g = new THREE.Group();
  g.name = 'CeilingLamp';
  const body = new THREE.Mesh(chamferGeometry(w, 0.08, d), materials.metal || materials.frame);
  boxUV(body.geometry, 1);
  body.name = 'Body';
  g.add(body);
  const tube = new THREE.Mesh(chamferGeometry(w * 0.9, 0.05, d * 0.5), materials.neon);
  tube.name = 'Tube';
  tube.position.y = -0.06;
  g.add(tube);
  return g;
}
