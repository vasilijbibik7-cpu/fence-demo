// Демо библиотеки металлоконструкций MetalParts.
// Сцена, свет, UI (контролы строятся из реестра партий); экспорт — в export-scene.js.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { PARTS, partById, partGroups, buildPart, initialPartState, SLOTS, hooksFor } from './parts/registry.js';
import {
  loadTextureSet, loadDiscoveredSets, buildFrameMaterial, buildPanelMaterial, buildPanelSolidMaterial,
  buildWoodMaterial, buildSurfaceMaterial, buildBuildingMetalMaterial,
  buildGlassMaterial, buildNeonMaterial, buildPolyMaterial, buildPlasticMaterial,
  buildAsphaltMaterial, NEON_COLORS, TEXTURE_SETS,
  buildFurnitureMaterial, buildInteriorMetalMaterial,
} from './materials.js';
import { createGround } from './ground.js';
import { download } from './zip.js';
import { Constructor } from './constructor.js';
import { registerExportButtons } from './export-scene.js';
import { L, getLang, setLang, applyI18n } from './i18n.js';

const $ = (id) => document.getElementById(id);

const state = {
  part: 'fence',                 // активная партия (id из PARTS)
  common: {
    grateSet: 'grate-welded',
    frameSet: 'steel-scratched',
    panelMode: 'geo',      // geo — прутки настоящей геометрией (по умолчанию), alpha — плоскость
    grateTile: 0.8,
    frameTile: 0.5,
    // настройки зданий (киберпанк)
    surfaceSet: 'bld-concrete-mesh',
    metalSet: 'bld-iron-rust',
    neonColor: 'cyan',
    polySet: 'bld-poly-dark',
    plasticSet: 'bld-plastic-blue',
    asphaltSet: 'bld-asphalt',
    wallSet: 'int-plaster-warm',     // стены комнат
    floorSet: 'int-wood-floor',      // пол комнат
    bloom: true,          // свечение неона (post-processing)
    bloomStrength: 0.38,
  },
  parts: initialPartState(),     // параметры каждой партии
  overrides: {},                 // per-модульный выбор текстур: { partId: { slot: setKey } }
  fitOnNext: true,               // кадрировать камеру при следующей сборке
  mode: 'view',                  // view — осмотр партии, build — конструктор сцены
};

let panelCollapsed = false;      // панель свёрнута (см. setPanelCollapsed внизу)
let rectTextTimer = 0;
/** Слово «плит» с русской плюрализацией, в английском — slab/slabs. */
function slabWord(n) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (getLang() !== 'ru') return n === 1 ? 'slab' : 'slabs';
  return L(m10 === 1 && m100 !== 11 ? 'плита' : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? 'плиты' : 'плит');
}           // таймер возврата текста трея после превью заливки (рано: колбэки конструктора срабатывают при init)
let trayCat = null;              // категория трея; null — выбрать по умолчанию при первом рендере
let trayFilterText = '';
let trayPresetOpts = null;       // opts пресета выбранной плитки (стены дома), null — обычные параметры
let trayPresetKey = null;        // ключ выбранной плитки трея (для подсветки)
let restyleTimer = 0;            // дебаунс перекраски конструктора

/* --------------------------------------------------------- сохранение -- */

const PERSIST_KEY = 'metalparts.state.v1';
let restoredScene = null;        // сцена конструктора из прошлого визита
let restoredMode = null;         // режим из прошлого визита / URL (view | build)
let restoredStoreyHeight = null; // высота этажа конструктора из прошлого визита
let restoredLevelIndex = 0;      // текущий этаж конструктора из прошлого визита

/** Восстановить состояние из localStorage; параметры URL (part/mode) приоритетнее. */
function restorePersistedState() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(PERSIST_KEY) || 'null'); } catch { saved = null; }
  if (saved && typeof saved === 'object') {
    if (saved.common && typeof saved.common === 'object') {
      for (const k of Object.keys(state.common)) {
        if (k in saved.common) state.common[k] = saved.common[k];
      }
    }
    if (saved.parts && typeof saved.parts === 'object') {
      for (const p of PARTS) {
        const s = saved.parts[p.id];
        if (!s || typeof s !== 'object') continue;
        for (const c of p.controls) {
          if (c.key in s) state.parts[p.id][c.key] = s[c.key];
        }
      }
      // миграция старых дефолтов плиты: плоский пол (кромка-парапет → нет, балки 3 → 0, толще → тоньше)
      const fs = state.parts['bld-floor'];
      if (fs && (saved.v ?? 1) < 3) {
        if (fs.edge === 'parapet' && fs.beams === 3) { fs.edge = 'none'; fs.beams = 0; }
        if (fs.thickness === 0.25) fs.thickness = 0.12;
      }
      // миграция старых дефолтов потолка: плоский потолок по умолчанию и высота 3.0 м (под этаж)
      const cs = state.parts['bld-ceiling'];
      if (cs && (saved.v ?? 1) < 4) {
        if (!cs.style) cs.style = 'flat';
        if (cs.height === 2.8) cs.height = 3.0;
      }
    }
    if (saved.overrides && typeof saved.overrides === 'object') state.overrides = saved.overrides;
    if (saved.part && PARTS.some((p) => p.id === saved.part)) state.part = saved.part;
    if (saved.mode === 'build' || saved.mode === 'view') restoredMode = saved.mode;
    if (Number.isFinite(saved.storeyHeight)) restoredStoreyHeight = saved.storeyHeight;
    if (Number.isFinite(saved.levelIndex)) restoredLevelIndex = Math.max(0, Math.round(saved.levelIndex));
    if (saved.scene && Array.isArray(saved.scene.modules)) {
      restoredScene = saved.scene;
      // старые сцены несли «плиту с бортами» (кромка-парапет + балки) в собственных opts
      // модулей: при первом же сохранении нового формата делаем такие плиты плоскими
      if ((saved.v ?? 1) < 3) flattenLegacyFloorModules(restoredScene.modules);
      if ((saved.v ?? 1) < 4) flattenLegacyCeilingModules(restoredScene.modules);
    }
  }
  try {
    const params = new URLSearchParams(location.search);
    const urlPart = params.get('part');
    if (urlPart && PARTS.some((p) => p.id === urlPart)) state.part = urlPart;
    const urlMode = params.get('mode');
    if (urlMode === 'build' || urlMode === 'view') restoredMode = urlMode;
  } catch { /* URL недоступен (не http) — остаёмся с localStorage */ }
}
/**
 * Миграция старых сцен: плиты перекрытия, у которых параметры совпадают со старым
 * дефолтом (кромка «Парапет» + 3 балки), становятся плоскими. Явно настроенные
 * пользователем плиты (другие значения) не трогаем.
 * @param {Array} modules
 */
function flattenLegacyFloorModules(modules) {
  for (const m of modules) {
    if (!m || m.part !== 'bld-floor' || !m.opts) continue;
    if (m.opts.edge === 'parapet' && m.opts.beams === 3) {
      m.opts = { ...m.opts, edge: 'none', beams: 0 };
    }
  }
}

/** Миграция старых сцен: старые потолки без явного style переводим в плоские. */
function flattenLegacyCeilingModules(modules) {
  for (const m of modules) {
    if (!m || m.part !== 'bld-ceiling' || !m.opts) continue;
    if (!m.opts.style) m.opts = { ...m.opts, style: 'flat' };
  }
}

restorePersistedState();

let persistTimer = 0;
function schedulePersist() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(savePersistNow, 300);
}

/** Сохранить состояние (партия, режим, параметры, текстуры, сцена) + отразить part/mode в URL. */
function savePersistNow() {
  let scene = restoredScene;
  let storeyHeight = null;
  let levelIndex = null;
  try {
    scene = constructor.serialize();
    storeyHeight = constructor.storeyHeight;
    levelIndex = constructor.levelIndex;
  } catch { /* конструктор ещё не создан */ }
  try {
    localStorage.setItem(PERSIST_KEY, JSON.stringify({
      v: 4,
      version: 1,
      part: state.part,
      mode: state.mode,
      storeyHeight,
      levelIndex,
      parts: state.parts,
      common: state.common,
      overrides: state.overrides,
      scene,
    }));
  } catch { /* localStorage недоступен или переполнен */ }
  try {
    const url = new URL(location.href);
    url.searchParams.set('part', state.part);
    url.searchParams.set('mode', state.mode);
    history.replaceState(null, '', url);
  } catch { /* не http — URL не обновляем */ }
}
addEventListener('beforeunload', savePersistNow);

/** Параметры активной партии: её собственные + общие (материалы, тайлинг). */
function partOptions(panelMode) {
  return {
    ...state.parts[state.part],
    ...state.common,
    ...(panelMode ? { panelMode } : {}),
  };
}

/* ------------------------------------------------------------- РЕНДЕРЕР -- */

const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x9fb0bd, 45, 140);

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 1200);
camera.position.set(5.2, 2.6, 6.4);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.minDistance = 1.5;
controls.maxDistance = 60;
controls.target.set(3, 1, 0);

// небо — одна и та же сфера и для фона, и для отражений металла
const SUN_DIR = new THREE.Vector3(-0.55, 0.32, -0.4).normalize();
function makeSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: SUN_DIR } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vD; uniform vec3 sunDir;
      void main(){
        float h = clamp(vD.y, -0.1, 1.0);
        vec3 top = vec3(0.16, 0.30, 0.52);
        vec3 mid = vec3(0.48, 0.60, 0.72);
        vec3 hor = vec3(0.74, 0.78, 0.80);
        vec3 c = mix(hor, mix(mid, top, smoothstep(0.12, 0.85, h)), smoothstep(0.0, 0.16, h));
        float s = max(dot(normalize(vD), sunDir), 0.0);
        c += vec3(1.0, 0.94, 0.82) * pow(s, 420.0) * 3.0 + vec3(1.0, 0.9, 0.75) * pow(s, 10.0) * 0.35;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

// окружение для отражений металла — PMREM из нашего же неба
const pmrem = new THREE.PMREMGenerator(renderer);
{
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), makeSkyMaterial()));
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(60, 32),
    new THREE.MeshBasicMaterial({ color: 0xb5b0a4 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.5;
  envScene.add(floor);
  scene.environment = pmrem.fromScene(envScene, 0.03).texture;
}
scene.environmentIntensity = 1.25;

scene.add(new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), makeSkyMaterial()));

scene.add(new THREE.HemisphereLight(0xbcd2e2, 0x5b5750, 0.45));

const sun = new THREE.DirectionalLight(0xfff1dc, 2.0);
sun.position.set(-14, 16, -10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

// чуть ниже нуля: пол интерьеров лежит ровно на y=0, иначе z-fighting
const ground = createGround({ size: 220, repeat: 34 });
ground.position.y = -0.006;
scene.add(ground);

/* ------------------------------------------------------------- МАТЕРИАЛЫ -- */

const matCache = new Map();

const baseMaterial = new THREE.MeshStandardMaterial({
  name: 'Fence_Base',
  color: 0x8b8f8c,
  roughness: 0.95,
  metalness: 0.0,
});

// Кэш материалов по слоту и набору текстур.
const slotCache = new Map();

/** Материал слота: набор текстур + режим панели (alpha | geo). */
async function slotMaterial(slot, setKey, mode = '') {
  const info = SLOTS[slot];
  const key = info.kind + ':' + setKey + ':' + mode;
  if (slotCache.has(key)) return slotCache.get(key);
  const loaded = await loadTextureSet(setKey);
  let mat;
  switch (info.kind) {
    case 'grate': mat = mode === 'geo' ? buildPanelSolidMaterial(loaded) : buildPanelMaterial(loaded); break;
    case 'surface': mat = buildSurfaceMaterial(loaded); break;
    case 'metal': mat = buildBuildingMetalMaterial(loaded); break;
    case 'poly': mat = buildPolyMaterial(loaded); break;
    case 'plastic': mat = buildPlasticMaterial(loaded); break;
    case 'asphalt': mat = buildAsphaltMaterial(loaded); break;
    case 'wall': mat = buildSurfaceMaterial(loaded, { normalScale: 0.5 }); break;
    case 'floor': mat = buildSurfaceMaterial(loaded, { normalScale: 0.5 }); break;
    default: mat = buildFrameMaterial(loaded); break;   // 'frame'
  }
  slotCache.set(key, mat);
  return mat;
}

/** Эффективный набор для слота: переопределение текущего модуля или общий. */
function setForSlot(partId, slot) {
  const ov = state.overrides[partId];
  if (ov && ov[slot]) return ov[slot];
  return state.common[SLOTS[slot].global];
}

/** Прутки решётки: сталь каркаса, чуть темнее стоек. */
async function barMaterial(setKey) {
  const key = 'bar:' + setKey;
  if (!matCache.has(key)) {
    matCache.set(key, buildFrameMaterial(await loadTextureSet(setKey), { color: 0x8a9299 }));
  }
  return matCache.get(key);
}

/**
 * Собирает набор материалов для партии (по умолчанию — активной).
 * Учитывает per-модульные переопределения текстур (state.overrides).
 * @param {string} [partId]
 * @param {boolean} [useOverrides]  false — только общие текстуры (конструктор)
 */
async function materialsFor(partId = state.part, useOverrides = true) {
  const part = partById(partId);
  const keyFor = (slot) => (useOverrides
    ? setForSlot(partId, slot)
    : state.common[SLOTS[slot].global]);

  if (!matCache.has('wood')) matCache.set('wood', buildWoodMaterial());
  if (!matCache.has('glass')) matCache.set('glass', buildGlassMaterial());
  if (!matCache.has('neon:' + state.common.neonColor)) {
    matCache.set('neon:' + state.common.neonColor, buildNeonMaterial(NEON_COLORS[state.common.neonColor]));
  }

  const mats = {
    base: baseMaterial,
    wood: matCache.get('wood').material,
    glass: matCache.get('glass'),
    neon: matCache.get('neon:' + state.common.neonColor),
  };

  // какие слоты реально нужны этой партии (+ базовые grate/frame)
  const slots = new Set([...part.slots, 'grate', 'frame']);
  const used = {};          // slot -> setKey
  const loaded = {};        // slot -> загруженный набор (для экспорта текстур)

  for (const slot of slots) {
    const setKey = keyFor(slot);
    used[slot] = setKey;
    if (slot === 'grate') {
      mats.panel = await slotMaterial('grate', setKey, 'alpha');
      // геометрические прутки — это сталь каркаса, а не фотография решётки
      mats.panelSolid = await barMaterial(keyFor('frame'));
      mats.grate = state.common.panelMode === 'geo' ? mats.panelSolid : mats.panel;
    } else {
      mats[slot] = await slotMaterial(slot, setKey);
    }
    loaded[slot] = await loadTextureSet(setKey);
  }

  // алиасы: партии часто просят materials.surface / materials.metal
  if (!mats.wall) mats.wall = mats.surface;
  if (!mats.surface) mats.surface = mats.wall || mats.frame;   // интерьер: потолок = стены
  if (!mats.metal) mats.metal = mats.frame;
  if (!mats.poly) mats.poly = mats.frame;
  if (!mats.plastic) mats.plastic = mats.frame;
  if (!mats.asphalt) mats.asphalt = mats.surface;
  if (!mats.floor) mats.floor = mats.surface;

  // интерьеры: мебель и каркасы — чистые материалы, а не ржавый металл конструкций
  if (part.interior) {
    if (!matCache.has('furniture')) matCache.set('furniture', buildFurnitureMaterial());
    if (!matCache.has('steel')) matCache.set('steel', buildInteriorMetalMaterial());
    mats.furniture = matCache.get('furniture');
    mats.metal = matCache.get('steel');
  }

  mats.used = used;
  mats.loaded = loaded;
  return mats;
}

function disposeGroup(group) {
  group.traverse((o) => {
    if (o.isMesh) o.geometry.dispose();
  });
}

/* --------------------------------------------------------------- СБОРКА -- */

let current = null;

// состояние панели параметров выбранного модуля (см. syncSelectedParams)
let paramsEntry = null;
let paramPre = null;
let listSig = '';        // сигнатура для перерисовки списка модулей сцены

// Перестройка по слайдеру: отложено (60 мс) и с порядковым номером —
// устаревшие пересборки не затирают свежие, в отличие от голого rebuild() на каждый тик.
let rebuildSeq = 0;
let rebuildTimer = 0;
function scheduleRebuild() {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => { rebuildTimer = 0; rebuild(); }, 60);
}

async function rebuild() {
  clearTimeout(rebuildTimer);
  rebuildTimer = 0;
  // в конструкторе отдельный модуль скрыт — перекрашиваем только расставленные
  if (state.mode === 'build') {
    scheduleRestyle();
    return;
  }
  const seq = ++rebuildSeq;
  const mats = await materialsFor();
  if (seq !== rebuildSeq) return;   // пришла более свежая перестройка
  if (current) {
    scene.remove(current);
    disposeGroup(current);
  }
  current = buildPart(state.part, partOptions(), mats);
  current.visible = true;
  scene.add(current);

  // интерьеры: прячем потолок, чтобы было видно комнату
  const isInterior = !!partById(state.part).interior;
  if (isInterior) {
    current.traverse((o) => {
      if (o.isMesh && o.name === 'Ceiling') o.visible = false;
    });
  }

  // камера/свет подгоняются под габариты объекта
  const box = new THREE.Box3().setFromObject(current);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  controls.target.lerp(new THREE.Vector3(center.x, box.min.y + size.y * 0.55, center.z), 1);
  sun.target.position.copy(center);
  sun.position.set(center.x - size.x * 0.8 - 10, 16, center.z - 9);
  const sc = sun.shadow.camera;
  const r = Math.max(size.x, size.z, 6) * 0.75 + 4;
  sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r;
  sc.near = 1; sc.far = 80;
  sc.updateProjectionMatrix();

  // кадрирование: интерьеры — «кукольный» вид сверху (потолок скрыт), остальные — по габаритам
  if (state.fitOnNext) {
    if (isInterior) {
      const sph = box.getBoundingSphere(new THREE.Sphere());
      const fov = THREE.MathUtils.degToRad(camera.fov);
      const dist = Math.max(sph.radius / Math.sin(fov / 2) * 1.12, 4.4);
      controls.target.set(center.x, box.min.y + size.y * 0.28, center.z);
      camera.position.copy(controls.target)
        .addScaledVector(new THREE.Vector3(0.34, 0.92, 0.44).normalize(), dist);
      camera.lookAt(controls.target);
    } else {
      // модуль целиком в кадре, направление взгляда сохраняем
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      const fov = THREE.MathUtils.degToRad(camera.fov);
      const dist = Math.max(sphere.radius / Math.sin(fov / 2) * 1.28, 3.2);
      const dir = new THREE.Vector3().subVectors(camera.position, controls.target);
      if (dir.lengthSq() < 0.001) dir.set(0.75, 0.45, 0.9);
      dir.normalize();
      // сохраняем азимут, но ограничиваем угол подъёма (0.18–0.42 рад)
      const az = Math.atan2(dir.x, dir.z);
      const el = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1)), 0.18, 0.42);
      dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      controls.target.set(center.x, box.min.y + size.y * 0.5, center.z);
      camera.position.copy(controls.target).addScaledVector(dir, dist);
      camera.lookAt(controls.target);
      controls.maxDistance = Math.max(60, dist * 2.2);
      controls.minDistance = Math.min(1.5, dist * 0.05);
    }
    state.fitOnNext = false;
  }

  const part = partById(state.part);
  const stats = current.userData.stats;
  // пометка: какие текстуры применены к этому модулю
  const ov = state.overrides[state.part] || {};
  const own = Object.entries(ov).map(([slot, key]) => `${L(SLOTS[slot].label)}: ${L(TEXTURE_SETS[key].label)}`);
  $('stat').innerHTML =
    `<b>${L(part.label)}</b><br>${L('мешей')}: <b>${stats.meshes}</b> · ${L('треугольников')}: <b>${stats.tris.toLocaleString(getLang() === 'ru' ? 'ru' : 'en-US')}</b>`
    + `<br>${L('габарит')}: <b>${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)} ${L('м')}</b>`
    + (own.length ? `<br><span style="color:#8fd0ff">${own.join('<br>')}</span>` : '');
  $('cell').textContent = state.common.grateTile
    ? `≈ ${(state.common.grateTile / (TEXTURE_SETS[state.common.grateSet].cells) * 100).toFixed(1)} ${L('см')}`
    : '—';
  buildMaterialsSection();   // подписи/миниатюры могли смениться с общими текстурами
  schedulePersist();
}

async function buildExportGroup() {
  // экспорт всегда в режиме 'geo' — прутки настоящей геометрией, без альфы
  const mats = await materialsFor();
  return buildPart(state.part, partOptions('geo'), {
    ...mats,
    panel: mats.panelSolid,
  });
}

/* ----------------------------------------------------------- КОНСТРУКТОР -- */

/** Модуль для конструктора: общие текстуры, геометрические прутки. */
async function buildModule(partId, opts) {
  const mats = await materialsFor(partId, false);
  return buildPart(partId, {
    ...state.parts[partId],
    ...(opts || {}),
    ...state.common,
    panelMode: 'geo',
  }, { ...mats, panel: mats.panelSolid });
}

const constructor = new Constructor({
  scene, camera, controls, canvas,
  build: buildModule,
  // параметры партии фиксируются в момент установки: можно ставить
  // одинаковые модули с разными размерами (высоты башен, этажность и т. п.)
  captureOpts: (partId) => ({ ...state.parts[partId] }),
  // точки стыковки: окно/дверь притягиваются ровно в проём стены
  hooks: (partId, opts) => hooksFor(partId, opts),
  onChange: () => updateBuildHud(),
  onRectPreview: (info) => onRectPreviewInfo(info),
  onPolyPreview: (info) => onPolyPreviewInfo(info),
});
constructor.setEnabled(false);
constructor.group.visible = false;   // стартовый режим — Библиотека: сцена конструктора скрыта (setMode('build') покажет)
// высота этажа / текущий этаж из прошлого визита (иначе новые лестницы после перезагрузки
// получают этаж 3 м и не стыкуются с проёмами плит сохранённой сцены)
if (restoredStoreyHeight !== null) {
  constructor.setStoreyHeight(restoredStoreyHeight);
  const sh = $('storey-height');
  if (sh) sh.value = constructor.storeyHeight;
}
if (restoredLevelIndex) constructor.setLevel(restoredLevelIndex);

function scheduleRestyle() {
  clearTimeout(restyleTimer);
  restyleTimer = setTimeout(() => {
    constructor.restyle().catch((e) => console.error('restyle', e));
  }, 260);
}

/** HUD конструктора: число модулей и статистика выбранного. */
/** Подпись текущего этажа: «Этаж N · высота м». */
function updateLevelLabel() {
  const el = $('level-label');
  if (!el) return;
  const n = constructor.levelIndex;
  const y = (n * constructor.storeyHeight).toFixed(1);
  el.textContent = `${L('Этаж')} ${n} · ${y} ${L('м')}`;
}

function updateBuildHud() {
  schedulePersist();   // сцена/выбор могли измениться — сохраняем отложенно
  updateLevelLabel();
  syncSelectedParams();
  updateBuildList();
  const n = constructor.count;
  const sel = constructor.selected;
  // действия с выбранным модулем без выбора бессмысленны — гасим заранее
  for (const id of ['build-rot-l', 'build-rot-r', 'build-dup', 'build-del']) {   // up/down работают и без выбора: двигают уровень кисти
    const b = $(id);
    if (b) b.disabled = !sel;
  }
  let html = `${L('Модулей')}: <b>${n}</b>`;
  if (sel) {
    const st = sel.group.userData.stats || { meshes: 0, tris: 0 };
    const size = sel.box.getSize(new THREE.Vector3());
    html += `<br><b>${L(sel.label)}</b>`
      + `<br>${L('мешей')}: <b>${st.meshes}</b> · ${L('тр.')}: <b>${st.tris.toLocaleString(getLang() === 'ru' ? 'ru' : 'en-US')}</b>`
      + `<br>${size.x.toFixed(1)}×${size.y.toFixed(1)}×${size.z.toFixed(1)} ${L('м')}`
      + `<br>Y: <b>${sel.y.toFixed(2)}</b> ${L('м')} · ${Math.round(THREE.MathUtils.radToDeg(sel.ry))}°`;
  } else {
    html += `<br><span class="dim">${L('кликните модуль на сцене')}</span>`;
  }
  const el = $('build-stats');
  if (el) el.innerHTML = html;
  if (state.mode === 'build') {
    $('stat').innerHTML = `<b>${L('Конструктор')}</b><br>${html}`;
    applySceneSun();
  }
}

const viewHint = () => `<kbd>${L('ЛКМ')}</kbd> ${L('вращение')} · <kbd>${L('колесо')}</kbd> ${L('зум')} · <kbd>${L('ПКМ')}</kbd> ${L('панорама')}`;

/* ---------------------------------------- параметры выбранного модуля -- */

function syncSelectedParams() {
  const sel = constructor.selected;
  if (sel === paramsEntry) return;
  paramsEntry = sel;
  paramPre = null;
  buildSelectedParams();
}

/** Панель параметров выбранного модуля — контролы реестра, но пишут в entry.opts. */
function buildSelectedParams() {
  const box = $('build-params');
  if (!box) return;
  box.innerHTML = '';
  const entry = paramsEntry;
  if (!entry) return;

  const part = partById(entry.part);
  // opts может быть частичным (старые сцены) — досыпаем дефолты партии
  entry.opts = { ...part.defaults, ...(entry.opts || {}) };

  const commitIfPending = () => {
    if (paramPre !== null) { constructor._commit(paramPre); paramPre = null; }
  };
  let resetEntryBtn = null;   // кнопка сброса — создаётся после контролов

  for (const c of part.controls) {
    const row = document.createElement('div');
    row.className = 'row';
    const fmt = (v) => (c.fmt === 0 ? String(v) : v.toFixed(c.fmt ?? 2));

    if (c.type === 'checkbox') {
      row.innerHTML = `<label>${L(c.label)}</label>`;
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = !!entry.opts[c.key];
      input.style.width = 'auto';
      input.setAttribute('aria-label', L(c.label));
      input.addEventListener('change', () => {
        if (paramPre === null) paramPre = constructor.snapshot();
        entry.opts[c.key] = input.checked;
        if (resetEntryBtn) resetEntryBtn.disabled = false;
        commitIfPending();
        constructor.rebuildEntry(entry);
      });
      row.appendChild(input);
      box.appendChild(row);
      continue;
    }

    if (c.type === 'select') {
      row.innerHTML = `<label>${L(c.label)}</label>`;
      const sel = document.createElement('select');
      sel.innerHTML = c.options.map(([v, l]) => `<option value="${v}">${L(l)}</option>`).join('');
      sel.value = String(entry.opts[c.key]);
      sel.setAttribute('aria-label', L(c.label));
      sel.addEventListener('change', () => {
        if (paramPre === null) paramPre = constructor.snapshot();
        const num = Number(sel.value);
        entry.opts[c.key] = Number.isNaN(num) ? sel.value : num;
        if (resetEntryBtn) resetEntryBtn.disabled = false;
        commitIfPending();
        constructor.rebuildEntry(entry);
      });
      row.appendChild(sel);
      box.appendChild(row);
      continue;
    }

    // range + числовой инпут: пока тянут — живая пересборка; на отпускании — один шаг истории
    row.innerHTML = `<label>${L(c.label)}</label>`;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = c.min; input.max = c.max; input.step = c.step; input.value = entry.opts[c.key];
    input.setAttribute('aria-label', L(c.label));
    const num = makeNumInput(c, fmt, () => entry.opts[c.key], (v) => {
      if (paramPre === null) paramPre = constructor.snapshot();
      entry.opts[c.key] = v;
      input.value = v;
      if (resetEntryBtn) resetEntryBtn.disabled = false;
      commitIfPending();
      constructor.rebuildEntry(entry);
    });
    row.appendChild(num);
    input.addEventListener('input', () => {
      if (paramPre === null) paramPre = constructor.snapshot();
      const v = parseFloat(input.value);
      entry.opts[c.key] = v;
      num.value = fmt(v);
      if (resetEntryBtn) resetEntryBtn.disabled = false;
      constructor.requestRebuild(entry);
    });
    input.addEventListener('change', () => commitIfPending());
    box.appendChild(row);
    box.appendChild(input);
  }

  resetEntryBtn = document.createElement('button');
  resetEntryBtn.textContent = L('↺ Сбросить параметры');
  resetEntryBtn.style.marginTop = '8px';
  resetEntryBtn.style.width = '100%';
  resetEntryBtn.disabled = optsAtDefaults(entry.part, entry.opts);
  resetEntryBtn.onclick = () => {
    if (paramPre === null) paramPre = constructor.snapshot();
    entry.opts = partDefaultsFilled(entry.part);
    commitIfPending();
    constructor.rebuildEntry(entry);
    buildSelectedParams();
  };
  box.appendChild(resetEntryBtn);

  const note = document.createElement('p');
  note.className = 'note';
  note.style.marginTop = '8px';
  note.textContent = L('Параметры применяются к выбранному модулю на месте: позиция и поворот сохраняются.');
  box.appendChild(note);
}

/* ----------------------------------------------------- модули сцены -- */

/** Компактный список модулей сцены: группы по типам, клик — выбрать и навести. */
function updateBuildList() {
  const el = $('build-list');
  if (!el) return;
  const selIdx = constructor.selected ? constructor.entries.indexOf(constructor.selected) : -1;
  const sig = `${constructor.count}:${selIdx}`;
  if (sig === listSig) return;
  listSig = sig;

  const groups = new Map();
  constructor.entries.forEach((e) => {
    const key = e.label || e.part;
    if (!groups.has(key)) groups.set(key, { label: key, count: 0, first: e });
    const g = groups.get(key);
    g.count++;
    if (!g.first) g.first = e;
  });

  if (!groups.size) {
    el.innerHTML = `<div class="empty">${L('сцена пуста — выберите модуль в каталоге и кликните по земле')}</div>`;
    return;
  }
  const selKey = constructor.selected ? (constructor.selected.label || constructor.selected.part) : null;
  el.innerHTML = '';
  for (const g of groups.values()) {
    const row = document.createElement('div');
    row.className = 'brow' + (g.label === selKey ? ' on' : '');
    row.innerHTML = `<span>${L(g.label)}</span><span class="cnt">×${g.count}</span>`;
    row.title = L('Клик — выбрать модуль и навести камеру (F)');
    row.onclick = () => {
      constructor.select(g.first);
      constructor.focusSelected();
    };
    el.appendChild(row);
  }
}
const buildHint = () => `<kbd>${L('ЛКМ')}</kbd> ${L('поставить')} · ${L('зажал и ведёшь — цепочка')} · ${L('забор и стены — линией клик-клик по углам')} · ${L('плитку из трея можно тянуть на поле')} · `
  + `<kbd>WASD</kbd> ${L('панорама')} · <kbd>T</kbd> ${L('вид сверху')} · <kbd>Q</kbd><kbd>E</kbd> ${L('поворот')} (<kbd>Shift</kbd> 15°) · `
  + `<kbd>Ctrl</kbd>+<kbd>D</kbd> ${L('дубль')} · <kbd>Ctrl</kbd>+<kbd>Z</kbd> ${L('отмена')} · `
  + `<kbd>F</kbd> ${L('фокус')} · <kbd>Alt</kbd> ${L('без привязки')} · `
  + `<kbd>Delete</kbd> ${L('удалить')} · <kbd>Esc</kbd> / <kbd>${L('ПКМ')}</kbd> ${L('отмена')} · ${L('перетаскивание ПКМ — камера')}`;

let hintTimer = 0;
/** Показать подсказку и приглушить через 12 с (наведение вернёт полную яркость). */
function pokeHint() {
  const h = $('hint');
  if (!h) return;
  h.classList.remove('faded');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => h.classList.add('faded'), 12000);
}

/** Переключение «Библиотека ↔ Конструктор». */
function setMode(mode) {
  if (mode === state.mode) return;
  state.mode = mode;
  const build = mode === 'build';

  if (current) current.visible = !build;
  constructor.group.visible = build;
  $('view-block').hidden = build;
  $('build-block').hidden = !build;
  $('mode-view').classList.toggle('on', !build);
  $('mode-build').classList.toggle('on', build);
  $('panel')?.classList.toggle('mode-build', build);   // каталог ниже в конструкторе
  document.body.classList.toggle('build-mode', build);
  if ($('tray')) $('tray').hidden = !build;
  if (build) renderTray();
  $('mode-note').hidden = !build;
  $('hint').innerHTML = build ? buildHint() : viewHint();
  pokeHint();
  schedulePersist();

  constructor.setEnabled(build);
  if (build) {
    constructor.fit();
    applySceneSun();
    updateBuildHud();
  } else {
    state.fitOnNext = true;
    rebuild();
  }
}

/** Тень и солнце под габариты сборки — иначе высотки не помещаются в shadow map. */
function applySceneSun() {
  const b = constructor.bounds();
  const center = b.getCenter(new THREE.Vector3());
  const size = b.getSize(new THREE.Vector3());
  sun.target.position.set(center.x, b.min.y, center.z);
  sun.position.set(center.x - size.x * 0.8 - 12, Math.max(16, size.y * 1.4), center.z - 10);
  const sc = sun.shadow.camera;
  const r = Math.max(size.x, size.z, 8) * 0.75 + 6;
  sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r;
  sc.near = 1; sc.far = Math.max(120, size.y * 2.5 + 60);
  sc.updateProjectionMatrix();
}

/* ------------------------------------------------------------------ UI -- */

/** Дефолты партии с досыпанными значениями по controls (initialPartState). */
function partDefaultsFilled(partId) {
  return { ...partById(partId).defaults, ...initialPartState()[partId] };
}

/** Совпадают ли значения по всем controls партии с дефолтами. */
function optsAtDefaults(partId, opts) {
  if (!opts) return true;
  const d = partDefaultsFilled(partId);
  return partById(partId).controls.every((c) => String(opts[c.key]) === String(d[c.key]));
}

/**
 * Числовой инпут рядом со слайдером: точный ввод вместо ползания по range.
 * onValue(v) вызывается с клампнутым и округлённым до шага значением.
 */
function makeNumInput(c, fmt, getValue, onValue) {
  const num = document.createElement('input');
  num.type = 'number';
  num.className = 'num';
  num.min = c.min; num.max = c.max; num.step = c.step;
  num.value = fmt(getValue());
  num.setAttribute('aria-label', L(c.label) + L(', значение'));
  num.title = L('Точное значение (Enter — применить)');
  num.addEventListener('change', () => {
    let v = parseFloat(num.value);
    if (Number.isNaN(v)) { num.value = fmt(getValue()); return; }
    v = Math.min(c.max, Math.max(c.min, v));
    if (c.step) v = parseFloat((Math.round(v / c.step) * c.step).toFixed(6));
    num.value = fmt(v);
    onValue(v);
  });
  num.addEventListener('keydown', (e) => { if (e.key === 'Enter') num.blur(); });
  return num;
}

/* ---------------------------------------------- материалы модуля -- */

const thumbCache = new Map();

/** Миниатюра набора текстур (центральный квадрат albedo) в dataURL, с кэшем. */
async function textureThumbURL(key) {
  if (thumbCache.has(key)) return thumbCache.get(key);
  const loaded = await loadTextureSet(key);
  const src = loaded.albedoCanvas;
  if (!src) return '';
  const S = 68;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const side = Math.min(src.width, src.height);
  cv.getContext('2d').drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, S, S);
  const url = cv.toDataURL('image/png');
  thumbCache.set(key, url);
  return url;
}

async function fillTextureThumb(img, key) {
  try {
    const url = await textureThumbURL(key);
    if (url && img.isConnected) img.src = url;
  } catch { /* миниатюра необязательна */ }
}

/** Наборы для слота: для решётки — тот же список, что в общем блоке (alpha). */
function setsForSlot(slot, info) {
  if (slot === 'grate') return setsAlpha();
  const kinds = info.kinds || [info.kind];
  return Object.keys(TEXTURE_SETS).filter((k) => kinds.includes(TEXTURE_SETS[k].kind));
}

/**
 * Секция «Материалы» активной партии: по строке на слот — миниатюра, бейдж
 * своя/общая, выбор набора и сброс к общей. Общие наборы живут ниже в
 * «Общих текстурах»; здесь только переопределения для текущего модуля.
 */
function buildMaterialsSection() {
  const box = $('materials-list');
  if (!box) return;
  const part = partById(state.part);
  const slots = part.slots || [];
  box.innerHTML = '';
  if (!slots.length) {
    const p = document.createElement('p');
    p.className = 'note';
    p.textContent = L('У этой партии нет настраиваемых текстур.');
    box.appendChild(p);
    return;
  }
  const ov = state.overrides[state.part] || {};

  for (const slot of slots) {
    const info = SLOTS[slot];
    if (!info) continue;
    const sets = setsForSlot(slot, info);
    if (!sets.length) continue;
    const globalKey = state.common[info.global];
    const globalLabel = TEXTURE_SETS[globalKey] ? TEXTURE_SETS[globalKey].label : globalKey;
    const ownKey = ov[slot] || '';
    const effectiveKey = ownKey || globalKey;

    const row = document.createElement('div');
    row.className = 'mat-row';

    const img = document.createElement('img');
    img.className = 'mat-thumb';
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.title = TEXTURE_SETS[effectiveKey] ? TEXTURE_SETS[effectiveKey].label : effectiveKey;
    fillTextureThumb(img, effectiveKey);

    const main = document.createElement('div');
    main.className = 'mat-main';
    const labelRow = document.createElement('div');
    labelRow.className = 'mat-label';
    const labelText = document.createElement('span');
    labelText.textContent = L(info.label);
    const badge = document.createElement('span');
    badge.className = 'mat-badge' + (ownKey ? ' own' : '');
    badge.textContent = ownKey ? L('своя') : L('общая');
    labelRow.append(labelText, badge);

    const sel = document.createElement('select');
    sel.innerHTML = `<option value="">${L('Общая')}: ${L(globalLabel)}</option>`
      + sets.map((k) => `<option value="${k}">${L(TEXTURE_SETS[k].label)}</option>`).join('');
    sel.value = ownKey;
    sel.setAttribute('aria-label', `${L(info.label)} (${L('текстура модуля')})`);
    sel.addEventListener('change', () => {
      if (!state.overrides[state.part]) state.overrides[state.part] = {};
      if (sel.value) state.overrides[state.part][slot] = sel.value;
      else delete state.overrides[state.part][slot];
      buildMaterialsSection();
      rebuild();
    });
    main.append(labelRow, sel);
    if (ownKey) {
      const meta = document.createElement('div');
      meta.className = 'mat-meta';
      meta.textContent = `${L('общая')}: ${L(globalLabel)}`;
      main.appendChild(meta);
    }
    row.append(img, main);

    if (ownKey) {
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'mat-reset';
      reset.textContent = '↺';
      reset.title = `${L('Сбросить')} «${L(info.label)}» ${L('к общей текстуре')}`;
      reset.setAttribute('aria-label', reset.title);
      reset.addEventListener('click', () => {
        if (state.overrides[state.part]) delete state.overrides[state.part][slot];
        buildMaterialsSection();
        rebuild();
      });
      row.appendChild(reset);
    }
    box.appendChild(row);
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = L('↺ Сбросить все текстуры модуля');
  btn.style.marginTop = '4px';
  btn.style.width = '100%';
  btn.disabled = !Object.keys(ov).length;
  btn.addEventListener('click', () => {
    delete state.overrides[state.part];
    buildMaterialsSection();
    rebuild();
  });
  box.appendChild(btn);
}

/** Строит контролы активной партии по спецификации из реестра. */
function buildControls() {
  const part = partById(state.part);
  const box = $('controls');
  box.innerHTML = '';

  for (const c of part.controls) {
    const row = document.createElement('div');
    row.className = 'row';
    const val = state.parts[state.part][c.key];

    if (c.type === 'checkbox') {
      row.innerHTML = `<label>${L(c.label)}</label>`;
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = !!val;
      input.style.width = 'auto';
      input.setAttribute('aria-label', L(c.label));
      input.addEventListener('change', () => {
        state.parts[state.part][c.key] = input.checked;
        resetBtn.disabled = false;
        rebuild();
      });
      row.appendChild(input);
      box.appendChild(row);
      continue;
    }

    if (c.type === 'select') {
      row.innerHTML = `<label>${L(c.label)}</label>`;
      const sel = document.createElement('select');
      sel.innerHTML = c.options.map(([v, l]) => `<option value="${v}">${L(l)}</option>`).join('');
      sel.value = String(val);
      sel.setAttribute('aria-label', L(c.label));
      sel.addEventListener('change', () => {
        const raw = sel.value;
        const num = Number(raw);
        state.parts[state.part][c.key] = Number.isNaN(num) ? raw : num;
        resetBtn.disabled = false;
        rebuild();
      });
      row.appendChild(sel);
      box.appendChild(row);
      continue;
    }

    // range + числовой инпут для точного значения
    const fmt = (v) => (c.fmt === 0 ? String(v) : v.toFixed(c.fmt ?? 2));
    row.innerHTML = `<label>${L(c.label)}</label>`;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = c.min; input.max = c.max; input.step = c.step; input.value = val;
    input.setAttribute('aria-label', L(c.label));
    const num = makeNumInput(c, fmt, () => state.parts[state.part][c.key], (v) => {
      state.parts[state.part][c.key] = v;
      input.value = v;
      resetBtn.disabled = false;
      scheduleRebuild();
    });
    row.appendChild(num);
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      state.parts[state.part][c.key] = v;
      num.value = fmt(v);
      resetBtn.disabled = false;
      scheduleRebuild();
    });
    box.appendChild(row);
    box.appendChild(input);
  }

  // сброс параметров партии к дефолтам реестра
  const resetBtn = document.createElement('button');
  resetBtn.textContent = L('↺ Сбросить параметры');
  resetBtn.style.marginTop = '8px';
  resetBtn.style.width = '100%';
  resetBtn.disabled = optsAtDefaults(state.part, state.parts[state.part]);
  resetBtn.onclick = () => {
    state.parts[state.part] = partDefaultsFilled(state.part);
    buildControls();
    rebuild();
  };
  box.appendChild(resetBtn);

  // материалы модуля — отдельной секцией ниже параметров (buildMaterialsSection)
  buildMaterialsSection();

  // переключатель «Панель» — только партиям с решёткой
  $('panel-mode-block').style.display = part.usesPanel ? '' : 'none';
  // блок зданий — только строительным партиям
  $('building-block').style.display = part.building ? '' : 'none';
}

/* ------------------------------------------------------------ каталог -- */

const CATALOG_PREFS_KEY = 'metalparts.catalog.v1';
let catalogPrefs = { favorites: [], recent: [], collapsedGroups: [] };
try {
  const raw = JSON.parse(localStorage.getItem(CATALOG_PREFS_KEY) || 'null');
  if (raw && typeof raw === 'object') {
    const valid = (arr) => (Array.isArray(arr) ? arr.filter((id) => PARTS.some((p) => p.id === id)) : []);
    catalogPrefs = {
      favorites: valid(raw.favorites),
      recent: valid(raw.recent),
      collapsedGroups: Array.isArray(raw.collapsedGroups) ? raw.collapsedGroups.filter((g) => typeof g === 'string') : [],
    };
  }
} catch { /* каталог без сохранённых предпочтений */ }
const collapsedGroups = new Set(catalogPrefs.collapsedGroups);

function saveCatalogPrefs() {
  catalogPrefs.collapsedGroups = [...collapsedGroups];
  try { localStorage.setItem(CATALOG_PREFS_KEY, JSON.stringify(catalogPrefs)); } catch { /* недоступен */ }
}

function markRecent(id) {
  catalogPrefs.recent = [id, ...catalogPrefs.recent.filter((x) => x !== id)].slice(0, 8);
  saveCatalogPrefs();
}

function toggleFavorite(id) {
  const i = catalogPrefs.favorites.indexOf(id);
  if (i >= 0) catalogPrefs.favorites.splice(i, 1);
  else catalogPrefs.favorites.unshift(id);
  saveCatalogPrefs();
  renderCatalog();
  if (state.mode === 'build') renderTray();
  document.querySelector(`button[data-star="${id}"]`)?.focus({ preventScroll: true });
}

/** Единый каталог обоих режимов: группы, избранное («★») и недавние, фильтр сверху. */
function renderCatalog() {
  const box = $('catalog-list');
  if (!box) return;
  const q = ($('catalog-filter')?.value || '').trim().toLowerCase();
  const matches = (p) => !q || `${p.label} ${p.id} ${p.group}`.toLowerCase().includes(q);
  box.innerHTML = '';

  const makeItem = (p) => {
    const row = document.createElement('div');
    row.className = 'cat-row';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-item' + (p.id === state.part ? ' on' : '');
    btn.dataset.part = p.id;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', p.id === state.part ? 'true' : 'false');
    const name = document.createElement('span');
    name.textContent = L(p.label);
    const cid = document.createElement('span');
    cid.className = 'cid';
    cid.textContent = p.id;
    btn.append(name, cid);
    btn.title = `${p.label} (${p.id})`;
    btn.addEventListener('click', () => selectPart(p.id));
    const fav = catalogPrefs.favorites.includes(p.id);
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'cat-star' + (fav ? ' fav' : '');
    star.textContent = fav ? '★' : '☆';
    star.dataset.star = p.id;
    star.title = fav ? L('Убрать из избранного') : L('В избранное');
    star.setAttribute('aria-label', `${star.title}: ${L(p.label)}`);
    star.addEventListener('click', () => toggleFavorite(p.id));
    row.append(btn, star);
    return row;
  };

  const appendSection = (title, parts, collapsible) => {
    if (!parts.length) return 0;
    const collapsed = collapsible && collapsedGroups.has(title);
    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'cat-group-head';
    head.dataset.catGroup = title;
    head.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    const cap = document.createElement('span');
    cap.textContent = `${collapsed ? '▸' : '▾'} ${L(title)}`;
    const cnt = document.createElement('span');
    cnt.className = 'cnt';
    cnt.textContent = String(parts.length);
    head.append(cap, cnt);
    if (collapsible) {
      head.addEventListener('click', () => {
        if (collapsedGroups.has(title)) collapsedGroups.delete(title);
        else collapsedGroups.add(title);
        saveCatalogPrefs();
        renderCatalog();
        document.querySelector(`button[data-cat-group="${title}"]`)?.focus({ preventScroll: true });
      });
    }
    box.appendChild(head);
    if (!collapsed) for (const p of parts) box.appendChild(makeItem(p));
    return parts.length;
  };

  let total = 0;
  if (!q) {
    const byId = (id) => PARTS.find((p) => p.id === id);
    total += appendSection('Избранное', catalogPrefs.favorites.map(byId).filter(Boolean), false);
    total += appendSection('Недавние', catalogPrefs.recent.map(byId).filter(Boolean), false);
  }
  for (const gr of partGroups()) {
    total += appendSection(gr, PARTS.filter((p) => p.group === gr && matches(p)), true);
  }
  if (!total) {
    const empty = document.createElement('div');
    empty.className = 'cat-empty';
    empty.textContent = L('ничего не найдено — измените запрос');
    box.appendChild(empty);
  }

  const cnt = $('catalog-count');
  if (cnt) cnt.textContent = !q ? '' : (total ? `${total} ${L('из')} ${PARTS.length}` : L('ничего не найдено'));
  const clr = $('catalog-clear');
  if (clr) clr.hidden = !q;
}

/** Прокрутить каталог к выбранной партии (восстановление на старте). */
function scrollSelectedCatalogItem() {
  document.querySelector('#catalog-list .cat-item.on')?.scrollIntoView({ block: 'nearest' });
}

/** Выбор партии из каталога: в Библиотеке — осмотр, в Конструкторе — кисть. */
function selectPart(id, opts = null, key = null) {
  if (!PARTS.some((p) => p.id === id)) return;
  state.part = id;
  trayPresetOpts = opts;
  trayPresetKey = key;
  // пресет трея НЕ пишется в state.parts: он действует только на кисть из трея,
  // иначе выбор плитки молча и навсегда меняет параметры партии в Библиотеке
  markRecent(id);
  renderCatalog();
  if (state.mode === 'build') renderTray();
  if (state.mode === 'build') {
    pickBrush(id, opts);
  } else {
    state.fitOnNext = true;
    buildControls();
    rebuild();
  }
  schedulePersist();
}

/* ------------------------------------------- трей конструктора (игра) -- */

// Игровые категории трея поверх групп реестра (id = имя группы PARTS).
const GAME_CATS = [
  { id: 'fav', icon: '★', label: 'Избранное' },
  { id: 'recent', icon: '◷', label: 'Недавние' },
  { id: 'house', icon: '🏠', label: 'Дом: стройка' },
  { id: 'Ограждение', icon: '🚧', label: 'Заборы и ворота' },
  { id: 'Улица', icon: '🛣️', label: 'Дороги и улица' },
  { id: 'Каркас здания', icon: '🏗️', label: 'Каркас' },
  { id: 'Стойки и опоры', icon: '🔩', label: 'Опоры' },
  { id: 'Доступ и лестницы', icon: '🪜', label: 'Лестницы' },
  { id: 'Мебель', icon: '🪑', label: 'Мебель' },
  { id: 'Квартиры · интерьеры', icon: '🏠', label: 'Интерьеры' },
  { id: 'Навесы и укрытия', icon: '⛺', label: 'Навесы' },
  { id: 'Обшивка и панели', icon: '🧱', label: 'Фасады' },
  { id: 'Здания · киберпанк', icon: '🌃', label: 'Киберпанк' },
  { id: 'Здания · высотки', icon: '🏙️', label: 'Высотки' },
  { id: 'Инженерия', icon: '🔧', label: 'Инженерия' },
];
function trayPartsForCat(id) {
  const byId = (pid) => PARTS.find((p) => p.id === pid);
  const asItem = (p) => ({ part: p, partId: p.id, label: p.label, opts: null, key: p.id });
  if (id === 'fav') return catalogPrefs.favorites.map(byId).filter(Boolean).map(asItem);
  if (id === 'recent') return catalogPrefs.recent.map(byId).filter(Boolean).map(asItem);
  if (id === 'house') {
    const hp = (pid, label = null, opts = null) => ({
      part: byId(pid), partId: pid,
      label: label || byId(pid).label,
      opts, key: opts ? `${pid}:${label}` : pid,
    });
    return [
      hp('bld-floor'),
      hp('bld-wall', 'Стена глухая', { variant: 'solid' }),
      hp('bld-wall', 'Стена с сеткой окон', { variant: 'grid' }),
      hp('bld-corner'), hp('bld-column'),
      hp('bld-window'), hp('bld-door'), hp('bld-shutter'),
      hp('bld-ceiling'), hp('bld-roof'), hp('bld-stair'), hp('bld-elevator'), hp('bld-balcony'),
      hp('stair'), hp('bld-catwalk'),
    ].filter((it) => it.part);
  }
  return PARTS.filter((p) => p.group === id).map(asItem);
}

function renderTrayCats() {
  const box = $('tray-cats');
  if (!box) return;
  if (!trayCat) {
    trayCat = catalogPrefs.favorites.length ? 'fav'
      : catalogPrefs.recent.length ? 'recent' : 'house';
  }
  box.innerHTML = '';
  for (const cat of GAME_CATS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tray-cat' + (cat.id === trayCat ? ' on' : '');
    btn.dataset.cat = cat.id;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', cat.id === trayCat ? 'true' : 'false');
    const cnt = document.createElement('span');
    cnt.className = 'cnt';
    cnt.textContent = ' ' + trayPartsForCat(cat.id).length;
    btn.append(document.createTextNode(`${cat.icon} ${L(cat.label)}`), cnt);
    btn.addEventListener('click', () => {
      trayCat = cat.id;
      renderTrayCats();
      renderTrayItems();
    });
    box.appendChild(btn);
  }
}

/** Текст трея во время заливки прямоугольника: превью («9 плит · 9×6 м»), итог — «Готово: N плит». */
function onRectPreviewInfo(info) {
  const el = $('tray-selected');
  if (!el) return;
  clearTimeout(rectTextTimer);
  if (!info) { updateTraySelected(); return; }
  if (info.done) {
    const skipped = info.skipped ? ` · ${L('пропущено занятых')}: ${info.skipped}` : '';
    el.textContent = `${L('Готово')}: ${info.placed} ${slabWord(info.placed)} · ${info.w.toFixed(1)}×${info.d.toFixed(1)} ${L('м')}${skipped}`;
    rectTextTimer = setTimeout(updateTraySelected, 2500);
  } else {
    el.textContent = `${L(partById(info.partId).label)}: ${info.nx * info.nz} ${slabWord(info.nx * info.nz)} · ${info.w.toFixed(1)}×${info.d.toFixed(1)} ${L('м')}`;
  }
}

/** Текст трея во время полигона пола: счётчик вершин, по завершении — итог как у прямоугольника. */
function onPolyPreviewInfo(info) {
  const el = $('tray-selected');
  if (!el) return;
  clearTimeout(rectTextTimer);
  if (!info) { updateTraySelected(); return; }
  if (info.room) {
    const action = state.part === 'bld-roof'
      ? L('клик закроет крышей')
      : state.part === 'bld-ceiling'
        ? L('клик закроет потолком')
        : L('клик зальёт пол');
    el.textContent = `${L('Комната')} · ${info.area.toFixed(1)} ${L('м²')} — ${action}`;
    return;
  }
  if (info.done) {
    const skipped = info.skipped ? ` · ${L('пропущено занятых')}: ${info.skipped}` : '';
    el.textContent = info.placed
      ? `${L('Готово')}: ${info.placed} ${slabWord(info.placed)} · ${info.w.toFixed(1)}×${info.d.toFixed(1)} ${L('м')}${skipped}`
      : L('В контуре нет места для плит');
    rectTextTimer = setTimeout(updateTraySelected, 2500);
  } else {
    const kindLabel = state.part === 'bld-roof'
      ? L('Крыша по точкам')
      : state.part === 'bld-ceiling'
        ? L('Потолок по точкам')
        : L('Пол по точкам');
    el.textContent = info.closing
      ? L('Замыкаем контур — клик зафиксирует плиту')
      : `${kindLabel}: ${info.count} — ${L('кликайте углы комнаты')}`;
  }
}

/** Перерисовать весь интерфейс на текущем языке (статика + динамика + селекты + подсказка). */
function refreshLanguage() {
  applyI18n();
  $('lang-toggle').textContent = getLang().toUpperCase();
  renderCatalog();
  buildControls();
  renderTray();
  updateBuildHud();
  fillTextureSelects();
  $('hint').innerHTML = state.mode === 'build' ? buildHint() : viewHint();
  rebuild();
}

function updateTraySelected() {
  const el = $('tray-selected');
  if (!el) return;
  const part = partById(state.part);
  el.textContent = '';
  const name = document.createElement('span');
  name.textContent = L(part.label);
  const dim = document.createElement('span');
  dim.className = 'dim';
  const variantKey = trayPresetOpts && trayPresetOpts.variant
    ? { solid: 'глухая', window: 'под окно', door: 'с дверью' }[trayPresetOpts.variant] || ''
    : '';
  const variant = variantKey ? ` · ${L(variantKey)}` : '';
  dim.textContent = ` · ${part.id}${variant} — ` + ((part.id === 'fence' || part.id === 'bld-wall')
    ? L('линией: клик-клик по углам или зажал и потянул')
    : part.id === 'bld-floor'
      ? L('комната: клик внутри зальёт пол, или полигон по точкам')
      : part.id === 'bld-ceiling'
        ? L('комната: клик внутри закроет потолком, или полигон по точкам')
        : part.id === 'bld-roof'
          ? L('крыша: клик внутри комнаты или полигон по точкам')
          : L('клик, тяните или ведите цепочку'));
  el.append(name, dim);
}

function renderTrayItems() {
  const box = $('tray-items');
  if (!box) return;
  if (!trayCat) renderTrayCats();
  const q = trayFilterText.trim().toLowerCase();
  const parts = trayPartsForCat(trayCat)
    .filter((it) => !q || `${it.label} ${it.partId} ${it.part.group}`.toLowerCase().includes(q));
  box.innerHTML = '';
  if (!parts.length) {
    const empty = document.createElement('div');
    empty.className = 'tray-empty';
    empty.textContent = q ? L('ничего не найдено')
      : trayCat === 'fav' ? L('пусто — нажмите ★ на любой плитке')
        : trayCat === 'recent' ? L('пусто — выберите модуль в каталоге')
          : L('в категории пока пусто');
    box.appendChild(empty);
    updateTraySelected();
    return;
  }
  for (const it of parts) {
    const isOn = it.partId === state.part && it.key === (trayPresetKey || it.partId);
    const tile = document.createElement('div');
    tile.className = 'tray-tile' + (isOn ? ' on' : '');
    tile.dataset.part = it.partId;
    tile.dataset.key = it.key;
    tile.setAttribute('role', 'option');
    tile.setAttribute('aria-selected', isOn ? 'true' : 'false');
    tile.tabIndex = 0;
    tile.title = `${L(it.label)} (${it.partId}) — ${L('клик: взять, перетащить на поле: поставить')}`;

    const wrap = document.createElement('div');
    wrap.className = 'tray-thumb-wrap';
    const ph = document.createElement('span');
    ph.className = 'ph';
    ph.textContent = '🧱';
    ph.setAttribute('aria-hidden', 'true');
    const img = document.createElement('img');
    img.className = 'tray-thumb';
    img.alt = '';
    img.draggable = false;
    if (partThumbCache.has(it.key)) img.src = partThumbCache.get(it.key);
    wrap.append(ph, img);

    const name = document.createElement('span');
    name.className = 'tray-name';
    name.textContent = L(it.label);

    const fav = catalogPrefs.favorites.includes(it.partId);
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'tray-star' + (fav ? ' fav' : '');
    star.dataset.star = it.partId;
    star.textContent = fav ? '★' : '☆';
    star.title = fav ? L('Убрать из избранного') : L('В избранное');
    star.setAttribute('aria-label', `${star.title}: ${L(it.label)}`);
    star.addEventListener('pointerdown', (e) => e.stopPropagation());
    star.addEventListener('click', (e) => { e.stopPropagation(); toggleFavorite(it.partId); });

    tile.append(wrap, name, star);
    tile.addEventListener('click', () => { if (!justDraggedAt || Date.now() - justDraggedAt > 50) selectPart(it.partId, it.opts, it.key); });
    tile.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectPart(it.partId, it.opts, it.key); }
    });
    tile.addEventListener('pointerdown', (e) => onTilePointerDown(e, it));
    box.appendChild(tile);
  }
  updateTraySelected();
  generateThumbsFor(parts);
}

function renderTray() {
  renderTrayCats();
  renderTrayItems();
  updateTraySelected();
}

/* ------------------------------------- миниатюры партий для трея -- */

const partThumbCache = new Map();
let partThumbToken = 0;
let thumbRT = null;

/**
 * Снимок партии в RenderTarget главным рендерером (без вспышек на экране):
 * группа временно ставится далеко от сцены, рендерится отдельной камерой.
 */
async function generatePartThumb(partId, opts = null, cacheKey = partId) {
  if (partThumbCache.has(cacheKey)) return partThumbCache.get(cacheKey);
  const group = await buildModule(partId, opts);
  group.traverse((o) => { if (o.isMesh && o.name === 'Ceiling') o.visible = false; });
  group.position.set(1200, 0, 0);
  scene.add(group);
  try {
    const box3 = new THREE.Box3().setFromObject(group);
    const center = box3.getCenter(new THREE.Vector3());
    const sphere = box3.getBoundingSphere(new THREE.Sphere());
    const cam = new THREE.PerspectiveCamera(35, 4 / 3, 0.1, 4000);
    const fov = THREE.MathUtils.degToRad(cam.fov / 2);
    const dist = Math.max(sphere.radius / Math.sin(fov) * 1.12, 3);
    const dir = new THREE.Vector3(0.75, 0.6, 1).normalize();
    cam.position.copy(center).addScaledVector(dir, dist);
    cam.lookAt(center);
    if (!thumbRT) thumbRT = new THREE.WebGLRenderTarget(320, 240);
    const fog = scene.fog;
    const bg = scene.background;
    scene.fog = null;
    scene.background = new THREE.Color(0x93a7b8);   // светлый «студийный» фон: тёмный металл читается
    renderer.setRenderTarget(thumbRT);
    renderer.render(scene, cam);
    const W = 320, H = 240;
    const buf = new Uint8Array(W * H * 4);
    renderer.readRenderTargetPixels(thumbRT, 0, 0, W, H, buf);
    renderer.setRenderTarget(null);
    scene.fog = fog;
    scene.background = bg;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const cx = cv.getContext('2d');
    const imgData = cx.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      imgData.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    }
    cx.putImageData(imgData, 0, 0);
    const url = cv.toDataURL('image/png');
    partThumbCache.set(cacheKey, url);
    return url;
  } finally {
    renderer.setRenderTarget(null);
    scene.remove(group);
    disposeGroup(group);
  }
}

async function generateThumbsFor(items) {
  const token = ++partThumbToken;
  for (const it of items) {
    if (token !== partThumbToken) return;
    if (partThumbCache.has(it.key)) continue;
    try { await generatePartThumb(it.partId, it.opts, it.key); }
    catch (e) { console.error('thumb', it.key, e); continue; }
    if (token !== partThumbToken) return;
    const img = document.querySelector(`#tray-items .tray-tile[data-key="${it.key}"] .tray-thumb`);
    if (img) img.src = partThumbCache.get(it.key);
    await new Promise((r) => setTimeout(r, 0));   // дать браузеру отрисоваться между тяжёлыми партиями
  }
}

/* ------------------------------- перетаскивание плитки на поле -- */

let trayDrag = null;
let justDraggedAt = 0;

function positionDragPreview(ev, item) {
  const prev = $('drag-preview');
  if (!prev) return;
  prev.hidden = false;
  prev.style.left = ev.clientX + 'px';
  prev.style.top = ev.clientY + 'px';
  prev.querySelector('span').textContent = L(item.label);
  const img = prev.querySelector('img');
  const url = partThumbCache.get(item.key);
  if (url && img.getAttribute('src') !== url) img.src = url;
}

function onTilePointerDown(e, item) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.target.closest && e.target.closest('.tray-star')) return;
  const partId = item.partId;
  trayDrag = { partId, x0: e.clientX, y0: e.clientY, dragging: false };

  const move = (ev) => {
    if (!trayDrag) return;
    if (!trayDrag.dragging) {
      if (Math.hypot(ev.clientX - trayDrag.x0, ev.clientY - trayDrag.y0) <= 7) return;
      trayDrag.dragging = true;
      if (state.part !== partId || trayPresetKey !== item.key) selectPart(partId, item.opts, item.key);
      else pickBrush(partId, item.opts);
    }
    positionDragPreview(ev, item);
    const prev = $('drag-preview');
    if (prev) prev.hidden = ev.target === $('c');      // над полем виден живой призрак
  };

  const up = async (ev) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    const wasDrag = trayDrag && trayDrag.dragging;
    trayDrag = null;
    const prev = $('drag-preview');
    if (prev) prev.hidden = true;
    if (!wasDrag) return;
    justDraggedAt = Date.now();
    const el = document.elementFromPoint(ev.clientX, ev.clientY);
    if (el === $('c')) {
      // Штатная постановка без синтетического pointerdown: он долбит OrbitControls
      // (setPointerCapture без активного указателя). Делаем как onPointerDown канваса:
      await constructor.setBrush(partId, item.opts);
      constructor.lastPointer = { clientX: ev.clientX, clientY: ev.clientY, altKey: false };
      constructor.updateGhost();
      await constructor.place();
    } else {
      constructor.setBrush(null);           // отпустили не над полем — отмена драга
    }
  };

  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

/* ----------------------------------- камера: пресеты и WASD-панорама -- */

function setCameraView(kind) {
  if (kind === 'fit') {
    if (state.mode === 'build') constructor.fit();
    else { state.fitOnNext = true; rebuild(); }
    return;
  }
  const bounds = state.mode === 'build'
    ? constructor.bounds()
    : (current ? new THREE.Box3().setFromObject(current) : null);
  if (!bounds || bounds.isEmpty()) return;
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  const halfFovV = THREE.MathUtils.degToRad(camera.fov / 2);
  const halfFovH = Math.atan(Math.tan(halfFovV) * camera.aspect);
  const dist = Math.max(
    sphere.radius / Math.sin(halfFovV),
    sphere.radius / Math.sin(halfFovH),
  ) * 1.05;
  const dir = kind === 'top'
    ? new THREE.Vector3(0, 1, 0.02).normalize()
    : new THREE.Vector3(0.62, 0.48, 0.78).normalize();
  controls.target.copy(sphere.center);
  camera.position.copy(sphere.center).addScaledVector(dir, dist);
  camera.lookAt(sphere.center);
  controls.update();
}

const panKeys = new Set();
let lastPanAt = 0;
function applyPanKeys(now) {
  if (!panKeys.size || state.mode !== 'build') { lastPanAt = now; return; }
  const dt = Math.min(0.05, Math.max(0, (now - lastPanAt) / 1000));
  lastPanAt = now;
  if (!dt) return;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  if (fwd.lengthSq() < 1e-6) return;
  fwd.normalize();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
  const move = new THREE.Vector3();
  if (panKeys.has('KeyW') || panKeys.has('ArrowUp')) move.add(fwd);
  if (panKeys.has('KeyS') || panKeys.has('ArrowDown')) move.sub(fwd);
  if (panKeys.has('KeyD') || panKeys.has('ArrowRight')) move.add(right);
  if (panKeys.has('KeyA') || panKeys.has('ArrowLeft')) move.sub(right);
  if (!move.lengthSq()) return;
  move.normalize().multiplyScalar(camera.position.distanceTo(controls.target) * 0.9 * dt);
  camera.position.add(move);
  controls.target.add(move);
}

addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) || '';
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag)) return;
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    if (!e.ctrlKey && !e.metaKey && state.mode === 'build') {
      panKeys.add(e.code);
      e.preventDefault();
    }
  } else if (e.code === 'KeyT' && state.mode === 'build' && !e.ctrlKey && !e.metaKey) {
    setCameraView('top');
  }
});
addEventListener('keyup', (e) => panKeys.delete(e.code));

function fillSelect(id, keys, labels) {
  const el = $(id);
  el.innerHTML = keys.map((k, i) => `<option value="${k}">${labels[i]}</option>`).join('');
}

applyI18n();
$('lang-toggle').textContent = getLang().toUpperCase();
renderCatalog();

// Селекты текстур заполняются после подхвата манифеста (новые паки
// из assets/textures/ попадают в списки без правки кода).
const setsOfKind = (kind) => Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === kind);
const setsAlpha = () => Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].alpha);

function fillTextureSelects() {
  fillSelect('grate-set', setsAlpha(), setsAlpha().map((k) => L(TEXTURE_SETS[k].label)));
  for (const [id, kind] of [
    ['frame-set', 'frame'], ['surface-set', 'surface'], ['metal-set', 'metal'],
    ['poly-set', 'poly'], ['plastic-set', 'plastic'], ['asphalt-set', 'asphalt'],
    ['wall-set', 'wall'], ['floor-set', 'floor'],
  ]) {
    const keys = setsOfKind(kind);
    fillSelect(id, keys, keys.map((k) => L(TEXTURE_SETS[k].label)));
  }
  fillSelect('neon-color',
    Object.keys(NEON_COLORS),
    Object.keys(NEON_COLORS).map((k) => L({
      cyan: 'Циан', magenta: 'Маджента', lime: 'Лайм',
      amber: 'Янтарь', red: 'Красный', white: 'Белый',
    }[k])));

  $('grate-set').value = state.common.grateSet;
  $('frame-set').value = state.common.frameSet;
  $('surface-set').value = state.common.surfaceSet;
  $('metal-set').value = state.common.metalSet;
  $('poly-set').value = state.common.polySet;
  $('plastic-set').value = state.common.plasticSet;
  $('asphalt-set').value = state.common.asphaltSet;
  $('wall-set').value = state.common.wallSet;
  $('floor-set').value = state.common.floorSet;
  $('neon-color').value = state.common.neonColor;
}

(async () => {
  await loadDiscoveredSets();
  fillTextureSelects();
  buildMaterialsSection();   // списки наборов могли дополниться дискавери
})();

$('panel-mode').value = state.common.panelMode;
$('bloom').checked = state.common.bloom;
$('bloom-strength').value = state.common.bloomStrength;
$('bloom-strength-val').textContent = state.common.bloomStrength.toFixed(2);

$('btn-fit').addEventListener('click', () => {
  state.fitOnNext = true;
  rebuild();
});

$('grate-set').addEventListener('change', () => {
  state.common.grateSet = $('grate-set').value;
  rebuild();
});
$('frame-set').addEventListener('change', () => {
  state.common.frameSet = $('frame-set').value;
  rebuild();
});
$('panel-mode').addEventListener('change', () => {
  state.common.panelMode = $('panel-mode').value;
  rebuild();
});
$('surface-set').addEventListener('change', () => {
  state.common.surfaceSet = $('surface-set').value;
  rebuild();
});
$('metal-set').addEventListener('change', () => {
  state.common.metalSet = $('metal-set').value;
  rebuild();
});
$('neon-color').addEventListener('change', () => {
  state.common.neonColor = $('neon-color').value;
  rebuild();
});
$('poly-set').addEventListener('change', () => {
  state.common.polySet = $('poly-set').value;
  rebuild();
});
$('plastic-set').addEventListener('change', () => {
  state.common.plasticSet = $('plastic-set').value;
  rebuild();
});
$('asphalt-set').addEventListener('change', () => {
  state.common.asphaltSet = $('asphalt-set').value;
  rebuild();
});
$('wall-set').addEventListener('change', () => {
  state.common.wallSet = $('wall-set').value;
  rebuild();
});
$('floor-set').addEventListener('change', () => {
  state.common.floorSet = $('floor-set').value;
  rebuild();
});
$('bloom').addEventListener('change', () => {
  state.common.bloom = $('bloom').checked;
  schedulePersist();
});
$('bloom-strength').addEventListener('input', () => {
  state.common.bloomStrength = parseFloat($('bloom-strength').value);
  $('bloom-strength-val').textContent = state.common.bloomStrength.toFixed(2);
  if (bloomPass) bloomPass.strength = state.common.bloomStrength;
  schedulePersist();
});

for (const [id, key] of [['grate-tile', 'grateTile'], ['frame-tile', 'frameTile']]) {
  const el = $(id);
  el.value = state.common[key];
  el.addEventListener('input', () => {
    state.common[key] = parseFloat(el.value);
    $(id + '-val').textContent = state.common[key].toFixed(2) + ' ' + L('м');
    scheduleRebuild();
  });
  $(id + '-val').textContent = state.common[key].toFixed(2) + ' ' + L('м');
}

buildControls();

/* -------------------------------------------------- UI КОНСТРУКТОРА -- */

/** Взять модуль из каталога в «кисть» (с индикатором загрузки текстур). */
async function pickBrush(partId, optsOverride = null) {
  $('busy').textContent = L('Готовим модуль...');
  $('busy').style.display = 'block';
  try {
    await constructor.setBrush(partId, optsOverride);
  } catch (e) {
    console.error(e);
    $('busy').textContent = L('Ошибка модуля: ') + e.message;
    return;
  }
  $('busy').style.display = 'none';
}

$('mode-view').addEventListener('click', () => setMode('view'));
$('mode-build').addEventListener('click', () => setMode('build'));

// «Взять модуль» берёт ТЕКУЩИЕ параметры партии из Библиотеки, а не устаревший пресет трея
$('build-add').addEventListener('click', () => pickBrush(state.part));
$('build-rot-l').addEventListener('click', () => constructor.rotate(-1));
$('build-rot-r').addEventListener('click', () => constructor.rotate(1));
$('build-up').addEventListener('click', () => constructor.lift(0.25));
$('build-down').addEventListener('click', () => constructor.lift(-0.25));
$('level-up').addEventListener('click', () => constructor.levelStep(1));
$('level-down').addEventListener('click', () => constructor.levelStep(-1));
$('storey-height').addEventListener('change', () => {
  const v = parseFloat($('storey-height').value);
  if (!Number.isNaN(v)) constructor.setStoreyHeight(v);
  $('storey-height').value = constructor.storeyHeight;
  updateLevelLabel();
});
document.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) || '';
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag)) return;
  if (state.mode !== 'build') return;
  if (e.key === 'PageUp') { e.preventDefault(); constructor.levelStep(1); }
  else if (e.key === 'PageDown') { e.preventDefault(); constructor.levelStep(-1); }
});
$('build-dup').addEventListener('click', () => constructor.duplicateSelected());
$('build-undo').addEventListener('click', () => constructor.undo());
$('build-redo').addEventListener('click', () => constructor.redo());
$('build-del').addEventListener('click', () => constructor.deleteSelected());
$('build-clear').addEventListener('click', () => {
  if (constructor.count && !confirm(`${L('Удалить все модули со сцены')} (${constructor.count})?`)) return;
  constructor.clear();
});
$('build-fit').addEventListener('click', () => constructor.fit());

$('build-save').addEventListener('click', () => {
  const data = JSON.stringify(constructor.serialize(), null, 2);
  download(new Blob([data], { type: 'application/json' }), 'metalparts-scene.json');
});

$('build-load').addEventListener('click', () => $('build-file').click());
$('build-file').addEventListener('change', async () => {
  const file = $('build-file').files && $('build-file').files[0];
  if (!file) return;
  $('busy').textContent = L('Загружаем сцену...');
  $('busy').style.display = 'block';
  try {
    const data = JSON.parse(await file.text());
    await constructor.load(data);
    $('busy').style.display = 'none';
  } catch (e) {
    console.error(e);
    $('busy').textContent = L('Ошибка сцены: ') + e.message;
  }
  $('build-file').value = '';
});

/* ------------------------------------------------------------- BLOOM -- */

// Свечение неона: UnrealBloom + OutputPass. Включается только для зданий.
let composer = null;
let bloomPass = null;

function setupComposer() {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(innerWidth, innerHeight),
    state.common.bloomStrength, 0.7, 0.85);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  composer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(Math.min(devicePixelRatio, 2));
}

function useBloom() {
  if (!state.common.bloom) return false;
  if (state.mode === 'build' && constructor.count) {
    return constructor.entries.some((e) => partById(e.part).building);
  }
  return !!partById(state.part).building;
}

/* ---------------------------------------------------------------- LOOP -- */

// Панель управления перекрывает левую часть кадра — сдвигаем проекцию,
// чтобы модуль оказывался в свободной области, а не под панелью.
const PANEL_WIDTH = 424;
function applyViewOffset() {
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h;
  if (!panelCollapsed && w > 900) camera.setViewOffset(w, h, -PANEL_WIDTH / 2, 0, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
applyViewOffset();

addEventListener('resize', () => {
  applyViewOffset();
  renderer.setSize(innerWidth, innerHeight);
  if (composer) composer.setSize(innerWidth, innerHeight);
});

renderer.setAnimationLoop((now) => {
  applyPanKeys(now);
  controls.update();
  // туман подстраивается под дистанцию: иначе небоскрёб «тонет» при отдалении
  const camDist = camera.position.distanceTo(controls.target);
  scene.fog.near = camDist * 1.15;
  scene.fog.far = camDist * 3.4;
  if (useBloom() && composer) composer.render();
  else renderer.render(scene, camera);
});

/* ---------------------------------------------------------------- BOOT -- */

registerExportButtons({
  state, $, constructor, materialsFor, buildModule, buildExportGroup,
  disposeGroup, partOptions, getCurrent: () => current,
});

/* ---------------------------------------------------------- СКРИНШОТ -- */

/** Скриншот окна в двойном разрешении (панели — DOM, в кадр не попадают). */
$('btn-shot').onclick = async () => {
  const cap = 4096 / Math.max(innerWidth, innerHeight);
  const scale = Math.min(2, cap);
  const pr = renderer.getPixelRatio();
  const cpr = composer ? composer.getPixelRatio ? composer.getPixelRatio() : pr : pr;
  renderer.setPixelRatio(scale);
  renderer.setSize(innerWidth, innerHeight, false);
  if (composer) { composer.setPixelRatio(scale); composer.setSize(innerWidth, innerHeight); }
  camera.updateProjectionMatrix();
  // один кадр в повышенном разрешении и захват буфера в том же тике
  if (useBloom() && composer) composer.render();
  else renderer.render(scene, camera);
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  renderer.setPixelRatio(pr);
  if (composer) { composer.setPixelRatio(cpr); composer.setSize(innerWidth, innerHeight); }
  if (blob) download(blob, 'metalparts-screenshot.png');
};

/* ------------------------------------------------- фильтры каталогов -- */

$('catalog-filter').addEventListener('input', () => renderCatalog());
$('catalog-clear').addEventListener('click', () => {
  $('catalog-filter').value = '';
  renderCatalog();
  $('catalog-filter').focus();
});

$('lang-toggle').addEventListener('click', () => {
  setLang(getLang() === 'ru' ? 'en' : 'ru');
  refreshLanguage();
});

$('tray-filter').addEventListener('input', (e) => {
  trayFilterText = e.target.value;
  renderTrayItems();
});
$('cam-top').addEventListener('click', () => setCameraView('top'));
$('cam-iso').addEventListener('click', () => setCameraView('iso'));

/* ------------------------------------------------ сворачивание панели -- */

function setPanelCollapsed(collapsed, save = true) {
  panelCollapsed = collapsed;
  const panel = $('panel');
  panel.classList.toggle('collapsed', collapsed);
  panel.setAttribute('aria-hidden', collapsed ? 'true' : 'false');
  panel.inert = collapsed;
  $('tray')?.classList.toggle('left-collapsed', collapsed);
  $('panel-open').hidden = !collapsed;
  if (save) {
    try { localStorage.setItem('metalparts.panel', collapsed ? 'closed' : 'open'); } catch { /* localStorage недоступен */ }
  }
  applyViewOffset();
}
$('panel-toggle').addEventListener('click', () => setPanelCollapsed(true));
$('panel-open').addEventListener('click', () => setPanelCollapsed(false));
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.code === 'KeyB') {
    e.preventDefault();
    setPanelCollapsed(!panelCollapsed);
  }
});
try {
  if (localStorage.getItem('metalparts.panel') === 'closed') setPanelCollapsed(true, false);
} catch { /* localStorage недоступен — панель просто открыта */ }
pokeHint();

setupComposer();

$('boot').style.display = 'none';
$('busy').textContent = L('Загружаем PBR-текстуры...');
$('busy').style.display = 'block';
(async () => {
  // восстановление прошлого визита: сцена конструктора, затем режим и партия
  if (restoredScene && restoredScene.modules.length) {
    try { await constructor.load(restoredScene); }
    catch (e) { console.error('restore scene', e); }
  }
  if (restoredMode === 'build') setMode('build');
  scrollSelectedCatalogItem();
  await rebuild();
})().then(() => {
  $('busy').style.display = 'none';
}).catch((e) => {
  console.error(e);
  $('busy').textContent = L('Ошибка загрузки текстур: ') + e.message;
  $('busy').style.display = 'block';
});

window.__dbg = {
  scene, camera, renderer, controls, state, partOptions,
  get current() { return current; },
  constructor, setMode,
  rebuild, buildControls,
};
