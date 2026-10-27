// Загрузка PBR-текстур забора с ambientCG (CC0) и сборка материалов three.js.
//
// ВАЖНО про UV: во всех геометриях забора UV считаются в МЕТРАХ, делённые на tile
// (размер одного тайла текстуры в метрах). Поэтому repeat у текстур всегда 1,
// а тайлинг в Unity (Tiling 1,1) даёт ровно ту же картинку, что и в three.js.

import * as THREE from 'three';

export const TEXTURE_SETS = {
  'grate-welded': {
    label: 'Сварная сетка-решётка',
    asset: 'Fence007B',
    dir: 'fence-grate-welded',
    file: 'Fence007B_2K-JPG',
    alpha: true,
    kind: 'grate',
    cells: 8,        // ячеек в одном тайле текстуры
    tile: 0.8,       // метров в одном тайле -> ячейка ~10 см
  },
  'grid-square': {
    label: 'Квадратная сетка',
    asset: 'Fence008C',
    dir: 'fence-grid-square',
    file: 'Fence008C_1K-JPG',
    alpha: true,
    kind: 'grate',
    cells: 24,
    tile: 1.6,
  },
  'wire-mesh': {
    label: 'Сетка-рабица',
    asset: 'Fence001',
    dir: 'fence-wire-mesh',
    file: 'Fence001_1K-JPG',
    alpha: true,
    kind: 'grate',
    cells: 16,
    tile: 1.3,
  },
  'steel-scratched': {
    label: 'Сталь царапаная',
    asset: 'Metal003',
    dir: 'metal-steel-scratched',
    file: 'Metal003_2K-JPG',
    alpha: false,
    kind: 'frame',
    tile: 0.5,
  },
  'steel-brushed': {
    label: 'Сталь шлифованная',
    asset: 'Metal009',
    dir: 'metal-steel-brushed',
    file: 'Metal009_1K-JPG',
    alpha: false,
    kind: 'frame',
    tile: 0.5,
  },

  /* ------------------ киберпанк: поверхности зданий (kind: surface) ------- */
  'bld-concrete-mesh': {
    label: 'Бетон + сетка + ржавчина (фасад)',
    asset: 'Concrete042C', dir: 'bld-concrete-mesh', file: 'Concrete042C_2K-JPG',
    alpha: false, kind: 'surface', tile: 2.0,
  },
  'bld-concrete-dark': {
    label: 'Тёмный бетон (штукатурка)',
    asset: 'Concrete036', dir: 'bld-concrete-dark', metal: false, file: 'Concrete036_1K-JPG',
    alpha: false, kind: 'surface', tile: 2.0,
  },
  'bld-concrete-bunker': {
    label: 'Бетон бункер (плесень)',
    asset: 'Concrete033', dir: 'bld-concrete-bunker', metal: false, file: 'Concrete033_1K-JPG',
    alpha: false, kind: 'surface', tile: 2.0,
  },
  'bld-floor-tiles': {
    label: 'Плитка (пол, потолок)',
    asset: 'Concrete008', dir: 'bld-floor-tiles', metal: false, file: 'Concrete008_1K-JPG',
    alpha: false, kind: 'floor', tile: 2.0,
  },
  'bld-metal-painted': {
    label: 'Крашеный металл с ржавчиной',
    asset: 'PaintedMetal014', dir: 'bld-metal-painted', file: 'PaintedMetal014_1K-JPG',
    alpha: false, kind: 'surface', tile: 1.5,
  },
  'bld-metal-blue': {
    label: 'Синий крашеный металл (акцент)',
    asset: 'PaintedMetal003', dir: 'bld-metal-blue', file: 'PaintedMetal003_1K-JPG',
    alpha: false, kind: 'surface', tile: 1.5,
  },
  'bld-danger-sign': {
    label: 'Панель «опасно»',
    asset: 'PaintedMetal017', dir: 'bld-danger-sign', file: 'PaintedMetal017_1K-JPG',
    alpha: false, kind: 'surface', tile: 1.0,
  },
  'bld-plates-rust': {
    label: 'Металл-плиты с ржавчиной',
    asset: 'MetalPlates013', dir: 'bld-plates-rust', file: 'MetalPlates013_1K-JPG',
    alpha: false, kind: 'surface', tile: 2.0,
  },
  'bld-corrugated-blue': {
    label: 'Гофра синяя (кровля)',
    asset: 'CorrugatedSteel007A', dir: 'bld-corrugated-blue', file: 'CorrugatedSteel007A_1K-JPG',
    alpha: false, kind: 'surface', tile: 2.0,
  },
  'bld-corrugated-green': {
    label: 'Гофра зелёная + ржавчина',
    asset: 'CorrugatedSteel006A', dir: 'bld-corrugated-green', file: 'CorrugatedSteel006A_1K-JPG',
    alpha: false, kind: 'surface', tile: 2.0,
  },

  /* ------------------ киберпанк: металл конструкций (kind: metal) --------- */
  'bld-iron-rust': {
    label: 'Ржавое железо (трубы, лестницы)',
    asset: 'Metal053C', dir: 'bld-iron-rust', file: 'Metal053C_1K-JPG',
    alpha: false, kind: 'metal', tile: 1.0,
  },
  'bld-walkway': {
    label: 'Настил решётчатый (мостки)',
    asset: 'MetalWalkway014', dir: 'bld-walkway', file: 'MetalWalkway014_1K-JPG',
    alpha: true, kind: 'metal', tile: 1.5,
  },

  /* ------------------ полимеры и пластик (kind: poly | plastic) ---------- */
  'bld-poly-dark': {
    label: 'Поликарбонат чёрный гладкий',
    asset: 'Plastic006', dir: 'bld-poly-dark', metal: false, file: 'Plastic006_1K-JPG',
    alpha: false, kind: 'poly', tile: 1.5,
  },
  'bld-poly-scratched': {
    label: 'Поликарбонат потёртый',
    asset: 'Plastic012B', dir: 'bld-poly-scratched', metal: false, file: 'Plastic012B_1K-JPG',
    alpha: false, kind: 'poly', tile: 1.5,
  },
  'bld-carbon': {
    label: 'Карбон (ткань)',
    asset: 'Fabric004', dir: 'bld-carbon', file: 'Fabric004_1K-JPG',
    alpha: false, kind: 'poly', tile: 1.0,
  },
  'bld-plastic-blue': {
    label: 'Пластик синий',
    asset: 'Plastic015A', dir: 'bld-plastic-blue', metal: false, file: 'Plastic015A_1K-JPG',
    alpha: false, kind: 'plastic', tile: 1.0,
  },
  'bld-plastic-green': {
    label: 'Пластик тёмно-зелёный',
    asset: 'Plastic009', dir: 'bld-plastic-green', metal: false, file: 'Plastic009_1K-JPG',
    alpha: false, kind: 'plastic', tile: 1.0,
  },
  'bld-plastic-grey': {
    label: 'Пластик серый',
    asset: 'Plastic018A', dir: 'bld-plastic-grey', metal: false, file: 'Plastic018A_1K-JPG',
    alpha: false, kind: 'plastic', tile: 1.0,
  },

  /* ------------------ улица (kind: asphalt) ------------------------------ */
  'bld-asphalt-line': {
    label: 'Асфальт с разметкой',
    asset: 'Road007', dir: 'bld-asphalt-line', metal: false, file: 'Road007_1K-JPG',
    alpha: false, kind: 'asphalt', tile: 4.0,
  },
  'bld-asphalt': {
    label: 'Асфальт тёмный',
    asset: 'Asphalt033', dir: 'bld-asphalt', metal: false, file: 'Asphalt033_1K-JPG',
    alpha: false, kind: 'asphalt', tile: 4.0,
  },
  'bld-asphalt-wet': {
    label: 'Асфальт мокрый (лужи)',
    asset: 'Asphalt025C', dir: 'bld-asphalt-wet', metal: false, file: 'Asphalt025C_1K-JPG',
    alpha: false, kind: 'asphalt', tile: 4.0,
  },

  /* ------------------ интерьеры ---------------------------------------- */
  'bld-wall-painted': {
    label: 'Окрашенная штукатурка (стены комнат)',
    asset: 'PaintedPlaster006', dir: 'bld-wall-painted', metal: false, file: 'PaintedPlaster006_1K-JPG',
    alpha: false, kind: 'wall', tile: 2.5,
  },

  /* ------------------ новые наборы (добавлены пользователем) ------------- */
  'bld-bricks-red': {
    label: 'Кирпич красный',
    asset: 'Bricks101', dir: 'bld-bricks-red', metal: false, file: 'BldBricksRed_1K-JPG',
    alpha: false, kind: 'surface', tile: 1.6,
  },
  'bld-corrugated-steel': {
    label: 'Гофра стальная (серая)',
    asset: 'CorrugatedSteel009', dir: 'bld-corrugated-steel', file: 'BldCorrugatedSteel_1K-JPG',
    alpha: false, kind: 'surface', tile: 1.5,
  },
  'bld-facade-grid': {
    label: 'Сетчатый фасад (стекло-рельеф)',
    asset: 'Facade001', dir: 'bld-facade-grid', file: 'BldFacadeGrid_2K-JPG',
    alpha: false, kind: 'surface', tile: 4.0,
  },
  'bld-gravel': {
    label: 'Гравий / грунт',
    asset: 'Ground110', dir: 'bld-gravel', metal: false, file: 'BldGravel_1K-JPG',
    alpha: false, kind: 'asphalt', tile: 4.0,
  },
  'int-plaster-warm': {
    label: 'Тёплая штукатурка (интерьер)',
    asset: 'Ground080', dir: 'int-plaster-warm', metal: false, file: 'IntPlasterWarm_1K-JPG',
    alpha: false, kind: 'wall', tile: 1.6,
  },
  'int-marble': {
    label: 'Мрамор (санузел)',
    asset: 'Marble012', dir: 'int-marble', metal: false, file: 'IntMarble_1K-JPG',
    alpha: false, kind: 'floor', tile: 1.2,
  },
  'int-wood-floor': {
    label: 'Паркет (пол)',
    asset: 'WoodFlooring035', dir: 'int-wood-floor', metal: false, file: 'IntWoodFloor_1K-JPG',
    alpha: false, kind: 'floor', tile: 1.6,
  },
  'int-wood-wall': {
    label: 'Деревянные панели (стена)',
    asset: 'WoodWallCabin001', dir: 'int-wood-wall', metal: false, file: 'IntWoodWall_1K-JPG',
    alpha: false, kind: 'wall', tile: 1.8,
  },
};

// У этих наборов нет карты AmbientOcclusion — не запрашиваем её, чтобы не ловить 404.
// Проверить актуальность: node tools/audit-textures.mjs
const NO_AO = new Set([
  'grate-welded', 'grid-square', 'wire-mesh', 'steel-scratched', 'steel-brushed',
  'bld-concrete-dark', 'bld-metal-blue', 'bld-iron-rust',
  'bld-poly-dark', 'bld-poly-scratched', 'bld-carbon',
  'bld-plastic-blue', 'bld-plastic-green', 'bld-plastic-grey',
  'bld-asphalt-line', 'bld-facade-grid', 'int-marble',
]);

const BASE = 'assets/textures';
const loader = new THREE.TextureLoader();
const cache = new Map();

/**
 * Дописывает в TEXTURE_SETS наборы из assets/texture-manifest.json —
 * манифест собирает tools/scan-textures.mjs по папкам с картами.
 * Новые паки попадают во все выпадающие списки без правки кода.
 */
export async function loadDiscoveredSets() {
  let data;
  try {
    const res = await fetch(`${BASE}/texture-manifest.json`);
    if (!res.ok) return;
    data = await res.json();
  } catch {
    return; // нет манифеста — работаем на встроенных наборах
  }
  let added = 0;
  for (const s of data.sets || []) {
    if (TEXTURE_SETS[s.key]) continue;
    TEXTURE_SETS[s.key] = {
      label: s.label || s.key,
      asset: s.file.replace(/_.*$/, ''),
      dir: s.dir,
      file: s.file,
      alpha: !!s.alpha,
      kind: s.kind || 'surface',
      tile: s.tile || 2,
      custom: true,
    };
    added++;
  }
  if (added) console.log(`наборов текстур из манифеста: +${added}`);
}

function loadTexture(url, srgb) {
  return new Promise((resolve, reject) => {
    loader.load(url, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      else t.colorSpace = THREE.NoColorSpace;
      resolve(t);
    }, undefined, () => reject(new Error('не найдена текстура: ' + url)));
  });
}

function texToCanvas(tex) {
  const img = tex.image;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0);
  return c;
}

/** Склеивает Color (RGB) и Opacity (альфа-канал) в одну RGBA-текстуру. */
function mergeRGBA(colorCanvas, opacityCanvas) {
  const c = document.createElement('canvas');
  c.width = colorCanvas.width;
  c.height = colorCanvas.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(colorCanvas, 0, 0);
  const dst = g.getImageData(0, 0, c.width, c.height);
  const src = opacityCanvas.getContext('2d', { willReadFrequently: true })
    .getImageData(0, 0, opacityCanvas.width, opacityCanvas.height).data;
  const n = Math.min(dst.data.length, src.length);
  for (let i = 0; i < n; i += 4) dst.data[i + 3] = src[i];  // яркость Opacity -> alpha
  g.putImageData(dst, 0, 0);
  return c;
}

/** Умножает albedo на AO — дешёвый контактный объём без второй UV-развёртки. */
function multiplyAO(targetCanvas, aoCanvas) {
  const g = targetCanvas.getContext('2d', { willReadFrequently: true });
  const dst = g.getImageData(0, 0, targetCanvas.width, targetCanvas.height);
  const ao = aoCanvas.getContext('2d', { willReadFrequently: true })
    .getImageData(0, 0, aoCanvas.width, aoCanvas.height).data;
  const n = Math.min(dst.data.length, ao.length);
  for (let i = 0; i < n; i += 4) {
    const k = (ao[i] + ao[i + 1] + ao[i + 2]) / 765;  // AO в градациях серого
    dst.data[i] = Math.min(255, dst.data[i] * k);
    dst.data[i + 1] = Math.min(255, dst.data[i + 1] * k);
    dst.data[i + 2] = Math.min(255, dst.data[i + 2] * k);
  }
  g.putImageData(dst, 0, 0);
  return targetCanvas;
}

/** Mask-карта для Unity: R = AO, G = Roughness, B = Metalness (HDRP/URP). */
function makeMask(roughCanvas, metalCanvas, aoCanvas) {
  const c = document.createElement('canvas');
  c.width = roughCanvas.width;
  c.height = roughCanvas.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(roughCanvas, 0, 0);
  const dst = g.getImageData(0, 0, c.width, c.height);
  let ao = null;
  if (aoCanvas) {
    ao = aoCanvas.getContext('2d', { willReadFrequently: true })
      .getImageData(0, 0, aoCanvas.width, aoCanvas.height).data;
  }
  const metal = metalCanvas
    ? metalCanvas.getContext('2d', { willReadFrequently: true })
      .getImageData(0, 0, metalCanvas.width, metalCanvas.height).data
    : null;
  for (let i = 0; i < dst.data.length; i += 4) {
    dst.data[i] = ao ? ao[i] : 255;          // AO -> R
    dst.data[i + 2] = metal ? metal[i] : 0;  // Metalness -> B
    dst.data[i + 3] = 255;
  }
  g.putImageData(dst, 0, 0);
  return c;
}

function canvasTexture(canvas, srgb) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/**
 * Загружает набор карт ассета.
 * Карта Metalness опциональна (у бетона её нет) — тогда металличность задаётся константой.
 * @returns {Promise<{key,set,map,normalMap,roughnessMap,metalnessMap,albedoCanvas,...}>}
 */
export async function loadTextureSet(key) {
  if (cache.has(key)) return cache.get(key);
  const set = TEXTURE_SETS[key];
  if (!set) throw new Error('нет набора текстур: ' + key);
  const dir = `${BASE}/${set.dir}`;
  const f = set.file;

  const optional = (url) => loadTexture(url, false).catch(() => null);

  // AO опционален: у части ассетов его нет
  const [color, normal, rough, metal, ao] = await Promise.all([
    loadTexture(`${dir}/${f}_Color.jpg`, true),
    loadTexture(`${dir}/${f}_NormalGL.jpg`, false),
    loadTexture(`${dir}/${f}_Roughness.jpg`, false),
    set.metal === false ? Promise.resolve(null) : optional(`${dir}/${f}_Metalness.jpg`),
    NO_AO.has(key) ? Promise.resolve(null) : optional(`${dir}/${f}_AmbientOcclusion.jpg`),
  ]);

  const aoCanvas = ao ? texToCanvas(ao) : null;
  const albedoBase = texToCanvas(color);
  if (aoCanvas) multiplyAO(albedoBase, aoCanvas);

  let map = color;
  let albedoCanvas = albedoBase;
  if (set.alpha) {
    const opacity = await loadTexture(`${dir}/${f}_Opacity.jpg`, false);
    albedoCanvas = mergeRGBA(albedoCanvas, texToCanvas(opacity));
    map = canvasTexture(albedoCanvas, true);
  }
  const normalCanvas = texToCanvas(normal);
  const roughnessCanvas = texToCanvas(rough);
  const metalnessCanvas = metal ? texToCanvas(metal) : null;
  const maskCanvas = makeMask(roughnessCanvas, metalnessCanvas, aoCanvas);

  // неквадратные текстуры (например гофра 2:1) — компенсируем repeat по U
  if (set.aspect && set.aspect !== 1) {
    for (const t of [map, normal, rough, metal, ao]) {
      if (t) { t.repeat.set(1 / set.aspect, 1); t.needsUpdate = true; }
    }
  }

  const result = {
    key, set,
    map,
    normalMap: normal,
    roughnessMap: rough,
    metalnessMap: metal,
    hasMetalness: !!metal,
    albedoCanvas,
    normalCanvas,
    roughnessCanvas,
    metalnessCanvas,
    aoCanvas,
    maskCanvas,
    maskTexture: canvasTexture(maskCanvas, false),
  };
  cache.set(key, result);
  return result;
}

/**
 * Материал каркаса (столбы, перекладины).
 * @param {object} loaded результат loadTextureSet
 */
export function buildFrameMaterial(loaded, { color = 0xacb4bc, macro = 0.3 } = {}) {
  const m = new THREE.MeshStandardMaterial({
    name: 'Fence_Frame',
    color,
    map: loaded.map,
    normalMap: loaded.normalMap,
    roughnessMap: loaded.roughnessMap,
    metalnessMap: loaded.metalnessMap,
    metalness: loaded.hasMetalness ? 1.0 : 0.0,
    roughness: 1.0,
    normalScale: new THREE.Vector2(0.6, 0.6),
    envMapIntensity: 1.2,
  });
  if (macro) withMacroVariation(m, { scale: 0.18, strength: macro });
  return m;
}

/**
 * Материал панели-решётки: альфа-клиппинг по карте Opacity.
 * В Unity это даёт режим Surface Type = Transparent + Alpha Clipping.
 */
export function buildPanelMaterial(loaded, { alphaTest = 0.5, side = THREE.DoubleSide } = {}) {
  return new THREE.MeshStandardMaterial({
    name: 'Fence_Grate',
    map: loaded.map,
    normalMap: loaded.normalMap,
    roughnessMap: loaded.roughnessMap,
    metalnessMap: loaded.metalnessMap,
    metalness: 1.0,
    roughness: 1.0,
    normalScale: new THREE.Vector2(1.0, 1.0),
    alphaTest,
    transparent: false,
    alphaToCoverage: true,   // мягкие края сетки при MSAA
    side,
    envMapIntensity: 1.0,
  });
}

/**
 * Материал панели для режима panelMode: 'geo' — прутки настоящей геометрии.
 * Альфа-клиппинг здесь выключен: дырки уже настоящие, резать текстуру не нужно.
 */
export function buildPanelSolidMaterial(loaded, { side = THREE.DoubleSide } = {}) {
  return new THREE.MeshStandardMaterial({
    name: 'Fence_Grate',
    map: loaded.map,
    normalMap: loaded.normalMap,
    roughnessMap: loaded.roughnessMap,
    metalnessMap: loaded.metalnessMap,
    metalness: 1.0,
    roughness: 1.0,
    normalScale: new THREE.Vector2(1.0, 1.0),
    transparent: false,
    side,
    envMapIntensity: 1.0,
  });
}

/* ------------------------------------------- КРУПНЫЕ ПЯТНА (вариативность) -- */

// Повторяемость текстур — главная причина «обойного» вида. Лечим дешёвым
// способом: вторая, крупнопятнистая карта умножается на albedo в шейдере.
// Период пятен — метры (через UV, которые у нас в метрах), поэтому соседние
// модули не повторяют один и тот же рисунок.
let macroTex = null;

function getMacroTexture() {
  if (typeof document === 'undefined') return null;   // Node-сборка — без патча
  if (macroTex) return macroTex;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#8f8f8f';
  g.fillRect(0, 0, size, size);
  const rand = rng(918273);
  const blob = (x, y, r, color) => {
    const grd = g.createRadialGradient(x, y, 1, x, y, r);
    grd.addColorStop(0, color);
    grd.addColorStop(1, 'rgba(143,143,143,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 60;
    const light = rand() < 0.45;
    const color = light ? 'rgba(235,235,235,0.20)' : 'rgba(45,45,45,0.20)';
    // рисуем с переносом через края, чтобы карта тайлилась без шва
    for (const [ox, oy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      blob(x + ox, y + oy, r, color);
    }
  }
  macroTex = new THREE.CanvasTexture(c);
  macroTex.wrapS = macroTex.wrapT = THREE.RepeatWrapping;
  macroTex.colorSpace = THREE.NoColorSpace;
  return macroTex;
}

/**
 * Добавляет материалу крупные пятна (вариативность без новых текстур).
 * @param {THREE.Material} mat
 * @param {{scale?:number, strength?:number}} o  scale — период в UV (метры^1), strength — контраст
 */
export function withMacroVariation(mat, { scale = 0.13, strength = 0.5 } = {}) {
  const tex = getMacroTexture();
  if (!tex) return mat;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.macroMap = { value: tex };
    shader.uniforms.macroScale = { value: scale };
    shader.uniforms.macroStrength = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float macroScale;\nvarying vec2 vMacroUv;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_UV
  vMacroUv = uv * macroScale;
#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D macroMap;\nuniform float macroStrength;\nvarying vec2 vMacroUv;')
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_UV
  float macroV = texture2D( macroMap, vMacroUv ).r;
  diffuseColor.rgb *= clamp( 1.0 + ( macroV - 0.55 ) * macroStrength, 0.55, 1.35 );
#endif`);
  };
  mat.customProgramCacheKey = () => `macro:${scale}:${strength}`;
  return mat;
}

/* --------------------------------------------------- ЗДАНИЯ / КИБЕРПАНК -- */


/**
 * Материал поверхности здания (бетон, крашеный металл, гофра).
 * Металличность берётся из карты ассета (у бетона там ~0), поэтому материал один
 * и для бетона, и для металла.
 */
export function buildSurfaceMaterial(loaded, { color = 0xffffff, normalScale = 0.8, macro = 0.5 } = {}) {
  const m = new THREE.MeshStandardMaterial({
    name: 'Bld_Surface',
    color,
    map: loaded.map,
    normalMap: loaded.normalMap,
    roughnessMap: loaded.roughnessMap,
    metalnessMap: loaded.metalnessMap,
    metalness: loaded.hasMetalness ? 1.0 : 0.0,
    roughness: 1.0,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    envMapIntensity: 0.9,
  });
  if (macro) withMacroVariation(m, { scale: 0.11, strength: macro });
  return m;
}

/** Металл конструкций здания (трубы, настилы, лестницы) — своя текстура. */
export function buildBuildingMetalMaterial(loaded, { color = 0xffffff } = {}) {
  const m = new THREE.MeshStandardMaterial({
    name: 'Bld_Metal',
    color,
    map: loaded.map,
    normalMap: loaded.normalMap,
    roughnessMap: loaded.roughnessMap,
    metalnessMap: loaded.metalnessMap,
    metalness: 1.0,
    roughness: 1.0,
    normalScale: new THREE.Vector2(0.8, 0.8),
    envMapIntensity: 1.0,
  });
  withMacroVariation(m, { scale: 0.14, strength: 0.42 });
  // у настила-решётки есть альфа-канал с дырками — режем по альфе
  if (loaded.set && loaded.set.alpha) {
    m.alphaTest = 0.5;
    m.alphaToCoverage = true;
    m.side = THREE.DoubleSide;
  }
  return m;
}

/** Нейтральная поверхность мебели: светлый матовый МДФ/пластик (интерьеры). */
export function buildFurnitureMaterial({ color = 0xcfc8bd, roughness = 0.68 } = {}) {
  return new THREE.MeshStandardMaterial({
    name: 'Bld_Furniture', color, roughness, metalness: 0.0, envMapIntensity: 0.8,
  });
}

/** Чистая сталь для интерьеров: ножки, каркасы, трубы (без ржавчины). */
export function buildInteriorMetalMaterial({ color = 0x49525a, roughness = 0.42 } = {}) {
  return new THREE.MeshStandardMaterial({
    name: 'Bld_Steel', color, roughness, metalness: 0.75, envMapIntensity: 1.0,
  });
}

/** Тёмное стекло окна: отражает небо, слегка зелёное изнутри. */export function buildGlassMaterial({ color = 0x0a1418 } = {}) {
  return new THREE.MeshStandardMaterial({
    name: 'Bld_Glass',
    color,
    roughness: 0.08,
    metalness: 0.2,
    envMapIntensity: 2.2,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
}

/**
 * Неон: самосветящаяся эмиссия (цвет задаётся глобально в демо).
 * В Unity это материал с _EmissionColor.
 */
export function buildNeonMaterial(color = 0x35e0ff, { intensity = 1.25 } = {}) {
  return new THREE.MeshStandardMaterial({
    name: 'Bld_Neon',
    color: 0x0a0a0a,
    emissive: new THREE.Color(color),
    emissiveIntensity: intensity,
    roughness: 0.4,
    metalness: 0.0,
    toneMapped: true,
  });
}

/** Цвета неона для UI. */
export const NEON_COLORS = {
  cyan: 0x35e0ff,
  magenta: 0xff2e88,
  lime: 0x7dff3c,
  amber: 0xffb020,
  red: 0xff3040,
  white: 0xdff3ff,
};

/**
 * Тёмный поликарбонат: дымчатый полупрозрачный пластик с отражением неба.
 * В Unity — Lit с Albedo/Normal и Alpha ≈ 0.85.
 */
export function buildPolyMaterial(loaded, { color = 0x0b0f12, opacity = 0.72, roughness = 0.18 } = {}) {
  const m = new THREE.MeshStandardMaterial({
    name: 'Bld_Poly',
    color,
    map: loaded.map,
    normalMap: loaded.normalMap,
    roughnessMap: loaded.roughnessMap,
    metalness: 0.0,
    roughness,
    transparent: true,
    opacity,
    normalScale: new THREE.Vector2(0.5, 0.5),
    envMapIntensity: 1.1,
    side: THREE.DoubleSide,
  });
  withMacroVariation(m, { scale: 0.22, strength: 0.28 });
  return m;
}

/** Матовый/глянцевый пластик (корпуса автоматов, баки, панели). */
export function buildPlasticMaterial(loaded, { color = 0xffffff, roughness = 0.55 } = {}) {
  const m = new THREE.MeshStandardMaterial({
    name: 'Bld_Plastic',
    color,
    map: loaded.map,
    normalMap: loaded.normalMap,
    roughnessMap: loaded.roughnessMap,
    metalness: 0.0,
    roughness,
    normalScale: new THREE.Vector2(0.6, 0.6),
    envMapIntensity: 1.1,
  });
  withMacroVariation(m, { scale: 0.22, strength: 0.3 });
  return m;
}

/** Асфальт улицы: матовый, слегка бликующий на мокрых участках. */
export function buildAsphaltMaterial(loaded, { color = 0xffffff } = {}) {
  const m = new THREE.MeshStandardMaterial({
    name: 'Bld_Asphalt',
    color,
    map: loaded.map,
    normalMap: loaded.normalMap,
    roughnessMap: loaded.roughnessMap,
    metalness: 0.0,
    roughness: 0.95,
    normalScale: new THREE.Vector2(0.6, 0.6),
    envMapIntensity: 0.6,
  });
  withMacroVariation(m, { scale: 0.09, strength: 0.5 });
  return m;
}

/* ------------------------------------------------------------- ДЕРЕВО -- */

/** Простой детерминированный ГПСЧ (mulberry32) — текстура одинакова везде. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Процедурная текстура досок (ламели скамеек) — без DOM, работает и в Node.
 * @returns {{data: Uint8Array, size: number}} RGBA-пиксели
 */
export function makeWoodPixels(size = 512) {
  const rand = rng(20240617);
  const data = new Uint8Array(size * size * 4);
  const planks = 6;
  const ph = size / planks;

  // базовая заливка + лёгкий шум
  for (let i = 0; i < size * size; i++) {
    const n = (rand() - 0.5) * 14;
    data[i * 4] = Math.max(0, Math.min(255, 139 + n));
    data[i * 4 + 1] = Math.max(0, Math.min(255, 94 + n * 0.7));
    data[i * 4 + 2] = Math.max(0, Math.min(255, 60 + n * 0.5));
    data[i * 4 + 3] = 255;
  }

  for (let p = 0; p < planks; p++) {
    const y0 = Math.round(p * ph);
    const y1 = Math.round((p + 1) * ph);
    const shade = 0.82 + rand() * 0.36;
    for (let y = y0; y < y1; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        data[i] = Math.min(255, data[i] * shade);
        data[i + 1] = Math.min(255, data[i + 1] * shade);
        data[i + 2] = Math.min(255, data[i + 2] * shade);
      }
    }
    // волокна
    for (let k = 0; k < 46; k++) {
      const yy = y0 + rand() * (ph - 4);
      const alpha = 0.05 + rand() * 0.1;
      for (let x = 0; x < size; x++) {
        const wave = Math.sin((x / size) * 6.28 * (2 + rand() * 0.02) + k) * 2;
        const y = Math.round(yy + wave);
        if (y < y0 || y >= y1) continue;
        const i = (y * size + x) * 4;
        data[i] = data[i] * (1 - alpha);
        data[i + 1] = data[i + 1] * (1 - alpha);
        data[i + 2] = data[i + 2] * (1 - alpha);
      }
    }
    // тень в зазоре между ламелями
    for (let y = y1 - 3; y < y1; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        data[i] *= 0.42; data[i + 1] *= 0.42; data[i + 2] *= 0.42;
      }
    }
  }
  return { data, size };
}

/** RGBA-пиксели -> canvas (только для браузера). */
export function pixelsToCanvas(pix) {
  const c = document.createElement('canvas');
  c.width = c.height = pix.size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(pix.size, pix.size);
  img.data.set(pix.data);
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Материал деревянных ламелей. В Unity уходит как Fence_Wood (Albedo + цвет).
 * @returns {{material: THREE.MeshStandardMaterial, albedoCanvas: HTMLCanvasElement, pixels: object}}
 */
export function buildWoodMaterial({ color = 0xffffff } = {}) {
  const pixels = makeWoodPixels();
  const canvas = pixelsToCanvas(pixels);
  const map = canvasTexture(canvas, true);
  const material = new THREE.MeshStandardMaterial({
    name: 'Fence_Wood',
    color,
    map,
    roughness: 0.85,
    metalness: 0.0,
    envMapIntensity: 0.6,
  });
  return { material, albedoCanvas: canvas, pixels };
}
