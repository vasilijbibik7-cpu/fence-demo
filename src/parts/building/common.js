// Общие строительные блоки для модулей зданий (киберпанк).
//
// КОНВЕНЦИИ ЗДАНИЙ:
//   • модульная сетка: стена 3×3 м, этаж 3 м, толщина стены 0.25 м;
//   • origin модуля — в нижнем левом углу (x растёт вправо, y вверх, z — наружу);
//   • в Unity модули стыкуются целыми метрами, поэтому стена/плита/дверь
//     складываются в здание без «прилипания»;
//   • UV в метрах/тайл (как и у металлоконструкций).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { boxUV, add, tubeGeometry, chamferGeometry } from '../shared.js';

/** Детерминированный ГПСЧ (mulberry32) — окна не «прыгают» между сборками. */
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Плита с корректными UV и снятой фаской (метры/тайл). */
export function slab(w, h, d, mat, tile = 2, { bevel = 0.012 } = {}) {
  const g = chamferGeometry(w, h, d, bevel, 1 / tile);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Плоская плита без фасок (метры/тайл) — стыкуется вплотную без швов и «шахматки». */
export function flatSlab(w, h, d, mat, tile = 2) {
  const g = new THREE.BoxGeometry(w, h, d);
  boxUV(g, 1 / tile);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Труба с UV (метры/тайл). */
export function pipe(len, radius, axis, mat, tile = 1) {
  const g = tubeGeometry(len, radius, axis, 12);
  boxUV(g, 1 / tile);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Раскладка окон в стене: колонки/ряды, отступы.
 * @returns {{cols:number, rows:number, cellW:number, cellH:number, winW:number, winH:number, marginX:number}}
 */
export function windowLayout(p) {
  const cols = Math.max(0, Math.round(p.cols || 0));
  const rows = Math.max(0, Math.round(p.rows || 0));
  const marginX = p.marginX ?? 0.35;
  const gapX = p.gapX ?? 0.45;
  const gapY = p.gapY ?? 0.5;
  const sill = p.sill ?? 0.9;
  const topMargin = p.topMargin ?? 0.5;

  const cellW = cols > 0 ? (p.width - 2 * marginX) / cols : 0;
  const cellH = rows > 0 ? (p.height - sill - topMargin) / rows : 0;
  return {
    cols, rows, cellW, cellH, gapX, gapY, sill, topMargin, marginX,
    winW: cols > 0 ? Math.max(0.2, cellW - gapX) : 0,
    winH: rows > 0 ? Math.max(0.2, cellH - gapY) : 0,
  };
}

/**
 * Окно: рама + стекло + опциональная подсветка изнутри.
 * Ставится в проём, origin в центре проёма, плоскость XY.
 */
export function windowUnit(w, h, materials, {
  frameSize = 0.07, lit = false, mullion = false, sill = false, tile = 1.5,
  name = 'Window', simple = false,
} = {}) {
  const g = new THREE.Group();
  g.name = name;

  const frameMat = materials.metal || materials.frame;
  const s = frameSize;

  // простой режим: одно стекло без рамы (для далёких/высоких этажей)
  if (simple) {
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      (lit && materials.neon) ? materials.neon : materials.glass);
    pane.name = lit ? 'Glow' : 'Glass';
    pane.castShadow = false;
    g.add(pane);
    return g;
  }

  // рама
  add(g, slab(w, s, 0.1, frameMat, tile), 'Frame_Top', 0, h / 2 - s / 2, 0);
  add(g, slab(w, s, 0.1, frameMat, tile), 'Frame_Bottom', 0, -h / 2 + s / 2, 0);
  add(g, slab(s, h - s * 2, 0.1, frameMat, tile), 'Frame_Left', -w / 2 + s / 2, 0, 0);
  add(g, slab(s, h - s * 2, 0.1, frameMat, tile), 'Frame_Right', w / 2 - s / 2, 0, 0);

  if (mullion) {
    add(g, slab(0.05, h - s * 2, 0.08, frameMat, tile), 'Mullion', 0, 0, 0.01);
  }

  // стекло: в «светящемся» окне само стекло светится (киберпанк),
  // иначе — тёмное отражающее стекло
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(w - s * 2, h - s * 2),
    (lit && materials.neon) ? materials.neon : materials.glass);
  glass.name = lit ? 'Glow' : 'Glass';
  glass.position.z = 0.01;
  if (lit) glass.castShadow = false;
  g.add(glass);

  // подоконник
  if (sill) {
    add(g, slab(w + 0.1, 0.05, 0.16, materials.surface || materials.frame, 2), 'Sill', 0, -h / 2 - 0.02, 0.04);
  }

  return g;
}

/**
 * Стена с проёмами: собирает «гирлянду» панелей вокруг окон.
 * Плоскость стены XY, толщина по Z, origin в левом нижнем углу.
 */
export function wallSurface(p, materials, { litWindows = null, tile = 2.5, simple = false } = {}) {
  const g = new THREE.Group();
  g.name = 'Wall';
  const surf = materials.surface || materials.frame;
  const L = windowLayout(p);

  const t = p.thickness ?? 0.25;
  const bandGeos = [];

  /** Полоса стены: копится в общий меш (меньше draw calls). */
  const band = (x, y, w, h) => {
    if (w <= 0.001 || h <= 0.001) return;
    const geo = new THREE.BoxGeometry(w, h, t);
    geo.translate(x + w / 2, y + h / 2, 0);
    boxUV(geo, 1 / tile);
    bandGeos.push(geo);
  };

  const flush = () => {
    if (!bandGeos.length) return;
    const merged = bandGeos.length === 1 ? bandGeos[0] : mergeGeometries(bandGeos, false);
    const mesh = new THREE.Mesh(merged, surf);
    mesh.name = 'WallSurface';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    bandGeos.length = 0;
  };

  if (L.cols === 0 || L.rows === 0) {
    // глухая стена
    band(0, 0, p.width, p.height);
    flush();
    return { group: g, layout: L };
  }

  // нижняя (цоколь) и верхняя полосы
  band(0, 0, p.width, L.sill);
  const topY = L.sill + L.rows * L.cellH;
  band(0, topY, p.width, p.height - topY);

  // ряды окон
  for (let r = 0; r < L.rows; r++) {
    const bandY0 = L.sill + r * L.cellH;
    const winY0 = bandY0 + L.gapY / 2;
    const winY1 = bandY0 + L.cellH - L.gapY / 2;

    // вертикальные полосы (левая, между, правая)
    const colX = [];
    for (let c = 0; c < L.cols; c++) {
      const cx0 = L.marginX + c * L.cellW;
      const wx0 = cx0 + L.gapX / 2;
      const wx1 = cx0 + L.cellW - L.gapX / 2;
      colX.push([wx0, wx1]);

      // полосы под и над окном (в пределах колонки)
      band(cx0, bandY0, L.cellW, L.gapY / 2);
      band(cx0, winY1, L.cellW, bandY0 + L.cellH - winY1);

      // окно
      const lit = litWindows ? litWindows(r, c) : false;
      const win = windowUnit(L.winW, L.winH, materials, {
        lit, mullion: (L.winW > 1.4), tile: 1.5, simple,
        sill: !simple,
        name: `Window_${r}_${c}`,
      });
      add(g, win, `Window_${r}_${c}`, (wx0 + wx1) / 2, (winY0 + winY1) / 2, t / 2 - 0.06);
    }

    // вертикальные стойки между колонками и по краям
    let prev = 0;
    for (let c = 0; c < L.cols; c++) {
      const wx0 = colX[c][0];
      band(prev, bandY0, wx0 - prev, L.cellH);
      prev = colX[c][1];
    }
    band(prev, bandY0, p.width - prev, L.cellH);
  }

  flush();
  return { group: g, layout: L };
}

/** Знаковая площадь 2D-полигона [[x,z],...]: >0 для CCW, <0 для CW. */
function signedPolyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    a += x1 * z2 - x2 * z1;
  }
  return a / 2;
}

/** Привести полигон [[x,z],...] к нужной ориентации (ccw=true → против часовой). */
function orientPoly(pts, ccw = true) {
  const area = signedPolyArea(pts);
  if (ccw ? area < 0 : area > 0) return [...pts].reverse();
  return pts;
}

/**
 * Все проёмы плиты в локальных осях (origin — угол, x вправо, z наружу):
 * авто-проёмы holesAuto (под лестницы/шахты), полигональные clipHoles и ручной проём hole*.
 * Возвращает объекты { x, z, w, d, kind, poly? }. Дубли схлопываются.
 */
export function slabHoleRects(o) {
  const w = o.width || 3;
  const d = o.depth || 3;
  const out = [];
  const seen = new Set();
  const push = (r) => {
    if (!r) return;
    let rx = r.x;
    let rz = r.z;
    let rw = r.w;
    let rd = r.d;
    const hasPoly = Array.isArray(r.poly) && r.poly.length >= 3;
    if (!Number.isFinite(rx) || !Number.isFinite(rz) || !Number.isFinite(rw) || !Number.isFinite(rd)) {
      if (hasPoly) {
        const xs = r.poly.map((p) => p[0]);
        const zs = r.poly.map((p) => p[1]);
        rx = Math.min(...xs); rz = Math.min(...zs);
        rw = Math.max(...xs) - rx; rd = Math.max(...zs) - rz;
      } else if (Number.isFinite(r.cx) && Number.isFinite(r.cz) && Number.isFinite(r.w) && Number.isFinite(r.d)) {
        rx = r.cx - r.w / 2; rz = r.cz - r.d / 2;
        rw = r.w; rd = r.d;
      } else {
        return;
      }
    }
    if (!Number.isFinite(rx) || !Number.isFinite(rz) || !Number.isFinite(rw) || !Number.isFinite(rd)) return;
    // Не обрезаем на 5 см от края — разрешаем проёму доходить до границы плиты (без бетонной перемычки).
    const x0 = Math.max(0, Math.min(w - 0.05, rx));
    const z0 = Math.max(0, Math.min(d - 0.05, rz));
    const x1 = Math.max(x0 + 0.05, Math.min(w, rx + rw));
    const z1 = Math.max(z0 + 0.05, Math.min(d, rz + rd));
    if (x1 - x0 < 0.15 || z1 - z0 < 0.15) return;
    const poly = hasPoly
      ? r.poly.map(([px, pz]) => [Math.max(0, Math.min(w, px)), Math.max(0, Math.min(d, pz))])
      : null;
    const rect = { x: x0, z: z0, w: x1 - x0, d: z1 - z0, kind: r.kind || 'stair', poly };
    const key = [rect.x, rect.z, rect.w, rect.d].map((v) => Math.round(v * 50)).join(',');
    if (seen.has(key)) return;
    seen.add(key);
    out.push(rect);
  };
  const autos = Array.isArray(o.holesAuto) ? o.holesAuto : [];
  for (const r of autos) push(r);
  if (Array.isArray(o.clipHoles)) {
    for (const h of o.clipHoles) {
      if (!Array.isArray(h) || h.length < 3) continue;
      const xs = h.map((p) => p[0]);
      const zs = h.map((p) => p[1]);
      push({
        x: Math.min(...xs), z: Math.min(...zs),
        w: Math.max(...xs) - Math.min(...xs), d: Math.max(...zs) - Math.min(...zs),
        poly: h,
      });
    }
  }
  // ручной проём (или легаси авто-проём старой сцены, где holesAuto ещё нет)
  if (o.hole && o.hole !== 'none' && (!o.holeAuto || !autos.length)) {
    push({ x: o.holeX ?? 0.3, z: o.holeZ ?? 0.3, w: o.holeW ?? 1.2, d: o.holeD ?? 1.2, kind: o.hole });
  }
  return out;
}

/**
 * Плоская плита экструзией: верх в y=0, тело вниз на th (без фасок и швов).
 * clip — контур [[x,z],...] в локальных осях или null (полный прямоугольник w×d);
 * rects — проёмы {x,z,w,d,poly?}. liftY сдвигает плиту вверх (кровля/потолок).
 */
export function extrudedSlabGeometry(w, d, th, rects, tile = 2, clip = null, liftY = 0) {
  const outerPts = orientPoly(
    Array.isArray(clip) && clip.length >= 3
      ? clip
      : [[0, 0], [w, 0], [w, d], [0, d]],
    true,
  );
  const shape = new THREE.Shape(outerPts.map(([x, z]) => new THREE.Vector2(x, z)));
  const EPS = 0.01;
  for (const r of rects || []) {
    const raw = Array.isArray(r.poly) && r.poly.length >= 3
      ? r.poly
      : [[r.x, r.z], [r.x + r.w, r.z], [r.x + r.w, r.z + r.d], [r.x, r.z + r.d]];
    // Для Shape.holes отверстие должно быть чуть внутри внешнего прямоугольника (без вырождения earcut)
    const clamped = !clip
      ? raw.map(([px, pz]) => [Math.max(EPS, Math.min(w - EPS, px)), Math.max(EPS, Math.min(d - EPS, pz))])
      : raw;
    if (Math.abs(signedPolyArea(clamped)) < 0.02) continue;
    const holePts = orientPoly(clamped, false);
    shape.holes.push(new THREE.Path(holePts.map(([x, z]) => new THREE.Vector2(x, z))));
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);   // верх плиты в y=0, тело вниз на th
  if (liftY) geo.translate(0, liftY, 0);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
  return geo;
}

/**
 * Собрать плоскую горизонтальную плиту с произвольным контуром clip и проёмами holeRects.
 * Используется для пола (bld-floor), потолка (bld-ceiling) и настила кровли (bld-roof).
 * @param {THREE.Group} g
 * @param {{width:number,depth:number,thickness:number,clip?:Array,liftY?:number,name?:string}} cfg
 */
export function buildFlatSlabBody(g, cfg, holeRects, surf, tile = 2) {
  const { width: w, depth: d, thickness: th, clip = null, liftY = 0, name = 'Slab' } = cfg;
  const clipped = Array.isArray(clip) && clip.length >= 3;
  const hasHoles = holeRects.length > 0;
  const singleRect = !clipped && holeRects.length === 1 && !holeRects[0].poly ? holeRects[0] : null;
  const touchesEdge = singleRect && (
    singleRect.x <= 0.015 || singleRect.z <= 0.015
    || singleRect.x + singleRect.w >= w - 0.015 || singleRect.z + singleRect.d >= d - 0.015
  );

  if (touchesEdge) {
    // Проём касается края прямоугольной плиты: режем на 1–3 плоские полосы без фасок,
    // чтобы край проёма оставался полностью открытым (без бетонной перемычки).
    const x0 = singleRect.x, z0 = singleRect.z, x1 = x0 + singleRect.w, z1 = z0 + singleRect.d;
    const band = (bw, bd, bx, bz, tag) => {
      if (bw <= 0.005 || bd <= 0.005) return;
      add(g, flatSlab(bw, th, bd, surf, tile), `${name}_${tag}`, bx + bw / 2, liftY - th / 2, bz + bd / 2);
    };
    band(w, z0, 0, 0, 'F');
    band(w, d - z1, 0, z1, 'B');
    band(x0, singleRect.d, 0, z0, 'L');
    band(w - x1, singleRect.d, x1, z0, 'R');
  } else if (clipped || hasHoles) {
    // Полигональный контур и/или проёмы внутри: одна цельная плоская плита без единого шва.
    const m = new THREE.Mesh(extrudedSlabGeometry(w, d, th, holeRects, tile, clipped ? clip : null, liftY), surf);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  } else {
    add(g, flatSlab(w, th, d, surf, tile), name, w / 2, liftY - th / 2, d / 2);
  }
}

/** Плита перекрытия: абсолютно плоская плита без фасок/швов + опциональные кромка/балки/ограждение проёма. */
export function floorSlab(p, materials, { tile = 2, metalTile = 1 } = {}) {
  const g = new THREE.Group();
  g.name = 'Floor';
  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;

  const w = p.width, d = p.depth, th = p.thickness ?? 0.12;
  const holeRects = slabHoleRects(p);
  const hasHoles = holeRects.length > 0;
  const clipped = Array.isArray(p.clip) && p.clip.length >= 3;

  buildFlatSlabBody(g, { width: w, depth: d, thickness: th, clip: p.clip, liftY: 0, name: 'Slab' }, holeRects, surf, tile);

  // ограждение проёмов по периметру (если включено)
  if (p.holeRail && hasHoles) {
    const rh = p.holeRailH ?? 0.9;
    holeRects.forEach((h, idx) => {
      const sfx = idx ? `_${idx}` : '';
      const x0 = h.x, z0 = h.z, x1 = h.x + h.w, z1 = h.z + h.d;
      add(g, slab(h.w + 0.08, rh, 0.08, metal, metalTile), `HoleRail_F${sfx}`, x0 + h.w / 2, rh / 2, z0 - 0.04);
      add(g, slab(h.w + 0.08, rh, 0.08, metal, metalTile), `HoleRail_B${sfx}`, x0 + h.w / 2, rh / 2, z1 + 0.04);
      add(g, slab(0.08, rh, h.d, metal, metalTile), `HoleRail_L${sfx}`, x0 - 0.04, rh / 2, z0 + h.d / 2);
      add(g, slab(0.08, rh, h.d, metal, metalTile), `HoleRail_R${sfx}`, x1 + 0.04, rh / 2, z0 + h.d / 2);
    });
  }

  if (!clipped && !hasHoles && p.edge === 'parapet') {
    const ph = p.parapet ?? 0.9;
    add(g, slab(w, ph, 0.12, surf, tile), 'Parapet_F', w / 2, ph / 2, 0.06);
    add(g, slab(w, ph, 0.12, surf, tile), 'Parapet_B', w / 2, ph / 2, d - 0.06);
    add(g, slab(0.12, ph, d, surf, tile), 'Parapet_L', 0.06, ph / 2, d / 2);
    add(g, slab(0.12, ph, d, surf, tile), 'Parapet_R', w - 0.06, ph / 2, d / 2);
  } else if (!clipped && !hasHoles && p.edge === 'grate') {
    add(g, slab(w, 0.06, 0.08, metal, metalTile), 'Edge_F', w / 2, 0.03, 0.04);
    add(g, slab(w, 0.06, 0.08, metal, metalTile), 'Edge_B', w / 2, 0.03, d - 0.04);
  }

  if (!clipped && !hasHoles && p.beams !== false && (p.beams ?? 0) > 0) {
    const n = Math.max(1, Math.round(p.beams));
    for (let i = 0; i < n; i++) {
      const x = (w * (i + 0.5)) / n;
      add(g, slab(0.12, 0.22, d - 0.1, metal, metalTile), `Beam_${i}`, x, -th - 0.11, d / 2);
    }
  }
  return g;
}

/** Пучок труб/кабелей по стене: вертикальный, с гусаком, коллектором или изоляцией. */
export function pipeRun(p, materials, { metalTile = 1 } = {}) {
  const g = new THREE.Group();
  g.name = 'Pipes';
  const metal = materials.metal || materials.frame;
  const count = Math.max(1, Math.round(p.count ?? 3));
  const rBase = (p.diameter ?? 0.12) / 2;
  const len = p.length ?? 3;
  const style = p.style ?? 'vertical';
  const x0 = p.x ?? 0.2;
  const spacing = p.spacing ?? 0.22;
  const insulated = style === 'insulated';
  const pipes = [];

  for (let i = 0; i < count; i++) {
    const z = (i - (count - 1) / 2) * spacing;
    const core = i === count - 1 && p.fatPipe ? rBase * 1.8 : rBase;
    const outer = insulated ? core * 1.32 : core;
    add(g, pipe(len, outer, 'y', metal, metalTile), `Pipe_${i}`, x0, len / 2, z);
    pipes.push({ core, outer, z });

    // изоляция: кожух с бандажами
    if (insulated) {
      const bands = Math.max(2, Math.round(len / 0.7));
      for (let b = 0; b <= bands; b++) {
        const y = Math.min(len - 0.03, Math.max(0.03, (len * b) / bands));
        add(g, pipe(0.035, outer * 1.06, 'y', metal, metalTile), `InsBand_${i}_${b}`, x0, y, z);
      }
    }

    // фланцы
    if (p.flanges) {
      const n = Math.max(1, Math.round(len / 0.9));
      for (let f = 1; f <= n; f++) {
        add(g, pipe(0.045, outer * 1.16, 'y', metal, metalTile),
          `Flange_${i}_${f}`, x0, (len * f) / (n + 1), z);
      }
    }

    // гусак: поворот на 90° от стены + раструб
    if (style === 'vent') {
      add(g, new THREE.Mesh(new THREE.SphereGeometry(outer * 1.12, 10, 8), metal), `VentElbow_${i}`, x0, len, z);
      const outLen = 0.44;
      add(g, pipe(outLen, outer, 'x', metal, metalTile), `VentOut_${i}`, x0 + outLen / 2, len, z);
      add(g, pipe(0.07, outer * 1.18, 'x', metal, metalTile), `VentCap_${i}`, x0 + outLen, len, z);
    }
  }

  // коллектор: горизонтальная ветка с вентилем
  if (style === 'manifold' && pipes.length) {
    const y = len * 0.55;
    const z = pipes[0].z;
    const bl = 0.62;
    const br = Math.max(0.018, rBase * 0.6);
    add(g, new THREE.Mesh(new THREE.SphereGeometry(pipes[0].outer * 1.14, 10, 8), metal), 'ManifoldElbow', x0, y, z);
    add(g, pipe(bl, br, 'x', metal, metalTile), 'Branch', x0 + bl / 2, y, z);
    add(g, pipe(0.05, br * 1.35, 'x', metal, metalTile), 'BranchFlange', x0 + bl * 0.55, y, z);
    add(g, slab(0.13, 0.18, 0.13, metal, 1), 'BranchValve', x0 + bl - 0.09, y, z);
    add(g, pipe(0.1, 0.013, 'y', metal, 1), 'BranchStem', x0 + bl - 0.09, y + 0.13, z);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 6, 16), metal);
    wheel.rotation.x = -Math.PI / 2;
    add(g, wheel, 'BranchWheel', x0 + bl - 0.09, y + 0.19, z);
  }

  // вентиль на вертикальной трубе (stem в комнату, колесо видно спереди)
  if (p.valves && pipes.length) {
    const pp = pipes[0];
    const y = len * 0.72;
    add(g, slab(0.14, 0.2, 0.14, metal, 1), 'ValveBody', x0, y, pp.z);
    add(g, pipe(0.12, 0.015, 'x', metal, 1), 'ValveStem', x0 + pp.outer + 0.05, y, pp.z);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 6, 16), metal);
    wheel.rotation.y = Math.PI / 2;
    add(g, wheel, 'ValveWheel', x0 + pp.outer + 0.1, y, pp.z);
  }

  // хомуты
  const clamps = Math.max(1, Math.round(p.clamps ?? 2));
  const maxOuter = Math.max(...pipes.map((q) => q.outer), rBase);
  for (let c = 0; c < clamps; c++) {
    const y = (len * (c + 0.5)) / clamps;
    add(g, slab(0.06, 0.05, (count - 1) * spacing + maxOuter * 2 + 0.1, metal, metalTile),
      `Clamp_${c}`, x0 - maxOuter - 0.03, y, 0);
  }
  return g;
}

/** Неоновая трубка: светящаяся + кронштейны + подложка. */
export function neonSign(p, materials, { metalTile = 1 } = {}) {
  const g = new THREE.Group();
  g.name = 'Neon';
  const metal = materials.metal || materials.frame;
  const len = p.length ?? 1.6;
  const r = p.radius ?? 0.035;
  const shape = p.shape ?? 'tube';

  if (p.backing !== false) {
    add(g, slab(len + 0.12, (p.backingHeight ?? r * 4), 0.06, metal, metalTile),
      'Backing', len / 2, 0, -0.06);
  }

  if (shape === 'ring') {
    const torus = new THREE.TorusGeometry(p.radius ?? 0.35, r, 8, 24);
    boxUV(torus, 1);
    const m = new THREE.Mesh(torus, materials.neon);
    m.name = 'NeonTube';
    m.position.set(p.radius ?? 0.35, 0, 0.02);
    g.add(m);
  } else if (shape === 'box') {
    add(g, slab(len, r * 2, r * 2, materials.neon, 1), 'NeonTube', len / 2, 0, 0.02);
  } else {
    add(g, pipe(len, r, 'x', materials.neon, 1), 'NeonTube', len / 2, 0, 0.02);
  }

  if (p.brackets !== false) {
    const n = Math.max(1, Math.round(p.brackets ?? 2));
    for (let i = 0; i < n; i++) {
      const x = (len * (i + 0.5)) / n;
      add(g, slab(0.05, 0.05, 0.14, metal, metalTile), `Bracket_${i}`, x, 0, -0.09);
    }
  }
  return g;
}

/** Блок кондиционера/вентиляции на стене. */
export function hvacUnit(p, materials, { metalTile = 1 } = {}) {
  const g = new THREE.Group();
  g.name = 'HVAC';
  const metal = materials.metal || materials.frame;
  const surf = materials.surface || materials.frame;

  const w = p.width ?? 0.9, h = p.height ?? 0.6, d = p.depth ?? 0.35;
  add(g, slab(w, h, d, metal, metalTile), 'Body', w / 2, h / 2, d / 2);

  // рёбра / решётка
  const fins = Math.max(0, Math.round(p.fins ?? 6));
  for (let i = 0; i < fins; i++) {
    const y = (h * (i + 0.5)) / fins;
    add(g, slab(w * 0.92, 0.03, 0.03, metal, metalTile), `Fin_${i}`, w / 2, y, d + 0.01);
  }
  // вентилятор
  if (p.fan !== false) {
    const ring = new THREE.TorusGeometry(h * 0.28, 0.025, 6, 16);
    boxUV(ring, 1 / metalTile);
    const fan = new THREE.Mesh(ring, metal);
    fan.name = 'Fan';
    fan.position.set(w * 0.5, h * 0.5, d + 0.02);
    g.add(fan);
    const blades = new THREE.Mesh(
      new THREE.CircleGeometry(h * 0.26, 12), materials.glass);
    blades.name = 'FanGlass';
    blades.position.set(w * 0.5, h * 0.5, d + 0.015);
    g.add(blades);
  }
  // кронштейны
  for (const x of [w * 0.15, w * 0.85]) {
    add(g, slab(0.08, 0.08, 0.14, metal, metalTile), `Bracket_${x > w / 2 ? 'R' : 'L'}`, x, h * 0.2, -0.07);
  }
  // трубка конденсата
  if (p.drain !== false) {
    add(g, pipe(h * 0.9, 0.025, 'y', metal, metalTile), 'Drain', w * 0.85, -h * 0.45, d * 0.5);
  }
  void surf;
  return g;
}
