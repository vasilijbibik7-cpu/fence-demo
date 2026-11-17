// ПАРТИЯ «ЗАБОР» — модульная секция: столбы, перекладины, панель-решётка.
//
// Секции можно раскладывать (прямая, зигзаг, Г-образная, дуга), поэтому из одного
// модуля собираются и участок периметра, и поворот. Всё остальное — see shared.js.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; import { boxUV, partStats, chamferGeometry } from './shared.js';

const DEG = Math.PI / 180;

export const FENCE_DEFAULTS = {
  sections: 3,        // количество секций
  sectionWidth: 2.0,  // длина секции, м
  height: 2.0,        // высота забора над землёй, м
  postSize: 0.09,     // сторона квадратной трубы столба, м
  railSize: 0.055,    // сторона перекладины, м
  postEmbed: 0.12,    // насколько столб уходит в землю, м
  panelInset: 0.02,   // зазор панели до края столба, м
  bottomRail: 0.16,   // высота нижней перекладины над землёй, м
  topGap: 0.09,       // зазор от верхней перекладины до верха столба, м
  startPost: true,    // столб в начале секции (false — стык в чужой столб, угол без двойного столба)
  layout: 'straight', // straight | zigzag | L | arc
  panelMode: 'alpha', // alpha | geo
  grateCell: 0.1,     // ячейка сетки в геометрическом режиме, м
  grateThickness: 0.016,
  base: true,         // бетонный цоколь под столбами
  baseSize: 0.34,
  baseHeight: 0.14,
};

/** Углы направления секций (в градусах) для выбранной раскладки. */
export function sectionAngles(layout, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    switch (layout) {
      case 'zigzag': out.push(i % 2 ? 30 : -30); break;
      case 'L': out.push(i < n - 1 ? 0 : 90); break;
      case 'arc': out.push(i * 16); break;
      default: out.push(0);
    }
  }
  return out;
}

/** Геометрия сетки-решётки из прутков (для режима panelMode: 'geo'). */
export function buildGrateGeometry(width, height, cell, thickness) {
  const parts = [];
  const nx = Math.max(1, Math.round(width / cell));
  const ny = Math.max(1, Math.round(height / cell));
  const stepX = width / nx, stepY = height / ny;
  for (let i = 0; i <= nx; i++) {
    parts.push(chamferGeometry(thickness, height, thickness, 0.004)
      .translate(-width / 2 + i * stepX, 0, 0));
  }
  for (let j = 0; j <= ny; j++) {
    parts.push(chamferGeometry(width, thickness, thickness, 0.004)
      .translate(0, -height / 2 + j * stepY, 0));
  }
  return mergeGeometries(parts, false);
}

/**
 * Собирает забор.
 * @param {object} options  см. FENCE_DEFAULTS
 * @param {{frame: THREE.Material, panel: THREE.Material, panelSolid?: THREE.Material, base?: THREE.Material}} materials
 * @returns {THREE.Group}
 */
export function createFence(options = {}, materials) {
  const o = { ...FENCE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Fence';

  const angles = sectionAngles(o.layout, o.sections);
  const frameScale = 1 / (o.frameTile || 0.5);
  const grateScale = 1 / (o.grateTile || 0.8);
  const panelMat = o.panelMode === 'geo' && materials.panelSolid ? materials.panelSolid : materials.panel;

  let px = 0, pz = 0;
  const postPositions = [];

  for (let i = 0; i < o.sections; i++) {
    const a = angles[i] * DEG;
    const dx = Math.cos(a), dz = Math.sin(a);
    const len = o.sectionWidth;
    const start = new THREE.Vector3(px, 0, pz);
    const end = new THREE.Vector3(px + dx * len, 0, pz + dz * len);
    if (i > 0 || o.startPost) postPositions.push(start);

    // ---------- панель ----------
    const panelW = Math.max(0.2, len - o.postSize - o.panelInset * 2);
    const panelBottom = o.bottomRail;
    const panelTop = o.height - o.topGap - o.railSize / 2;
    const panelH = Math.max(0.2, panelTop - panelBottom);
    const panelCenterY = (panelBottom + panelTop) / 2;
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);

    let panelGeo;
    if (o.panelMode === 'geo') {
      panelGeo = buildGrateGeometry(panelW, panelH, o.grateCell, o.grateThickness);
      boxUV(panelGeo, grateScale);
    } else {
      panelGeo = new THREE.PlaneGeometry(panelW, panelH);
      const pos = panelGeo.attributes.position;
      const uv = panelGeo.attributes.uv;
      for (let k = 0; k < pos.count; k++) {
        uv.setXY(k, (pos.getX(k) + panelW / 2) * grateScale, (pos.getY(k) + panelH / 2) * grateScale);
      }
      uv.needsUpdate = true;
    }
    const panel = new THREE.Mesh(panelGeo, panelMat);
    panel.name = `Panel_${i}`;
    panel.position.set(mid.x, panelCenterY, mid.z);
    panel.rotation.y = -a;
    panel.castShadow = true;
    panel.receiveShadow = true;
    group.add(panel);

    // ---------- горизонтальные перекладины ----------
    const railLen = Math.max(0.2, len - o.postSize + 0.04);
    for (const [railName, railY] of [['Bottom', o.bottomRail + o.railSize / 2],
                                    ['Top', o.height - o.topGap - o.railSize / 2]]) {
      const g = chamferGeometry(railLen, o.railSize, o.railSize);
      boxUV(g, frameScale);
      const rail = new THREE.Mesh(g, materials.frame);
      rail.name = `Rail${railName}_${i}`;
      rail.position.set(mid.x, railY, mid.z);
      rail.rotation.y = -a;
      rail.castShadow = true;
      rail.receiveShadow = true;
      group.add(rail);
    }

    // ---------- вертикальные стойки панели (крайние) ----------
    for (const s of [-1, 1]) {
      const g = chamferGeometry(o.railSize, panelH, o.railSize);
      boxUV(g, frameScale);
      const stile = new THREE.Mesh(g, materials.frame);
      stile.name = `Stile_${i}_${s > 0 ? 'R' : 'L'}`;
      stile.position.set(
        mid.x + dx * s * (panelW / 2 - o.railSize / 2),
        panelCenterY,
        mid.z + dz * s * (panelW / 2 - o.railSize / 2));
      stile.rotation.y = -a;
      stile.castShadow = true;
      stile.receiveShadow = true;
      group.add(stile);
    }

    px = end.x; pz = end.z;
  }
  postPositions.push(new THREE.Vector3(px, 0, pz));

  // ---------- столбы ----------
  postPositions.forEach((p, i) => {
    const h = o.height + o.postEmbed;
    const g = chamferGeometry(o.postSize, h, o.postSize);
    boxUV(g, frameScale);
    const post = new THREE.Mesh(g, materials.frame);
    post.name = `Post_${i}`;
    post.position.set(p.x, h / 2 - o.postEmbed, p.z);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);

    // заглушка на верх столба
    const capG = chamferGeometry(o.postSize * 1.06, 0.018, o.postSize * 1.06);
    boxUV(capG, frameScale);
    const cap = new THREE.Mesh(capG, materials.frame);
    cap.name = `PostCap_${i}`;
    cap.position.set(p.x, o.height + 0.009, p.z);
    cap.castShadow = true;
    group.add(cap);

    // бетонный цоколь
    if (o.base && materials.base) {
      const bG = chamferGeometry(o.baseSize, o.baseHeight, o.baseSize);
      boxUV(bG, 0.5);
      const base = new THREE.Mesh(bG, materials.base);
      base.name = `Base_${i}`;
      base.position.set(p.x, o.baseHeight / 2 - 0.02, p.z);
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);
    }
  });

  group.userData = { part: 'fence', options: o, angles, stats: partStats(group) };
  return group;
}
