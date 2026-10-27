// Демо библиотеки металлоконструкций MetalParts.
// Сцена, свет, UI (контролы строятся из реестра партий) и выгрузка в Unity.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { PARTS, partById, partGroups, buildPart, initialPartState, catalogJSON, SLOTS, hooksFor } from './parts/registry.js';
import {
  loadTextureSet, buildFrameMaterial, buildPanelMaterial, buildPanelSolidMaterial,
  buildWoodMaterial, buildSurfaceMaterial, buildBuildingMetalMaterial,
  buildGlassMaterial, buildNeonMaterial, buildPolyMaterial, buildPlasticMaterial,
  buildAsphaltMaterial, NEON_COLORS, TEXTURE_SETS,
  buildFurnitureMaterial, buildInteriorMetalMaterial,
} from './materials.js';
import { createGround } from './ground.js';
import { exportGLB, exportOBJ, buildUnityPackage, canvasToPng } from './exporter.js';
import { makeZip, download } from './zip.js';
import { Constructor } from './constructor.js';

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

async function rebuild() {
  // в конструкторе отдельный модуль скрыт — перекрашиваем только расставленные
  if (state.mode === 'build') {
    scheduleRestyle();
    return;
  }
  const mats = await materialsFor();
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
  const own = Object.entries(ov).map(([slot, key]) => `${SLOTS[slot].label}: ${TEXTURE_SETS[key].label}`);
  $('stat').innerHTML =
    `<b>${part.label}</b><br>мешей: <b>${stats.meshes}</b> · треугольников: <b>${stats.tris.toLocaleString('ru')}</b>`
    + `<br>габарит: <b>${size.x.toFixed(2)}×${size.y.toFixed(2)}×${size.z.toFixed(2)} м</b>`
    + (own.length ? `<br><span style="color:#8fd0ff">${own.join('<br>')}</span>` : '');
  $('cell').textContent = state.common.grateTile
    ? `≈ ${(state.common.grateTile / (TEXTURE_SETS[state.common.grateSet].cells) * 100).toFixed(1)} см`
    : '—';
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
});
constructor.setEnabled(false);

let restyleTimer = 0;
function scheduleRestyle() {
  clearTimeout(restyleTimer);
  restyleTimer = setTimeout(() => {
    constructor.restyle().catch((e) => console.error('restyle', e));
  }, 260);
}

/** HUD конструктора: число модулей и статистика выбранного. */
function updateBuildHud() {
  const n = constructor.count;
  const sel = constructor.selected;
  let html = `Модулей: <b>${n}</b>`;
  if (sel) {
    const st = sel.group.userData.stats || { meshes: 0, tris: 0 };
    const size = sel.box.getSize(new THREE.Vector3());
    html += `<br><b>${sel.label}</b>`
      + `<br>мешей: <b>${st.meshes}</b> · тр: <b>${st.tris.toLocaleString('ru')}</b>`
      + `<br>${size.x.toFixed(1)}×${size.y.toFixed(1)}×${size.z.toFixed(1)} м`
      + `<br>Y: <b>${sel.y.toFixed(2)}</b> м · ${Math.round(THREE.MathUtils.radToDeg(sel.ry))}°`;
  } else {
    html += `<br><span class="dim">кликните модуль на сцене</span>`;
  }
  const el = $('build-stats');
  if (el) el.innerHTML = html;
  if (state.mode === 'build') {
    $('stat').innerHTML = `<b>Конструктор</b><br>${html}`;
    applySceneSun();
  }
}

const VIEW_HINT = '<kbd>ЛКМ</kbd> вращение · <kbd>колесо</kbd> зум · <kbd>ПКМ</kbd> панорама';
const BUILD_HINT = '<kbd>ЛКМ</kbd> поставить / тащить · <kbd>Q</kbd><kbd>E</kbd> поворот · '
  + '<kbd>Delete</kbd> удалить · <kbd>Esc</kbd> отмена · <kbd>ПКМ</kbd> камера';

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
  $('mode-note').hidden = !build;
  $('hint').innerHTML = build ? BUILD_HINT : VIEW_HINT;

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

function busy(text, done) {
  const el = $('busy');
  el.textContent = text;
  el.style.display = 'block';
  setTimeout(() => {
    el.style.display = 'none';
    if (done) done();
  }, done ? 400 : 0);
}

/* ------------------------------------------------------- ЭКСПОРТ СЦЕНЫ -- */

const MAT_NAME = {
  grate: 'Fence_Grate', frame: 'Fence_Frame',
  surface: 'Bld_Surface', metal: 'Bld_Metal', poly: 'Bld_Poly',
  plastic: 'Bld_Plastic', asphalt: 'Bld_Asphalt', wall: 'Bld_Wall', floor: 'Bld_Floor',
};

/** Наборы текстур для всех слотов, которые используются в сборке. */
async function assemblyTextureSets(entries) {
  const slots = new Set();
  for (const e of entries) for (const s of partById(e.part).slots) slots.add(s);
  const out = {};
  for (const s of slots) {
    const info = SLOTS[s];
    if (info) out[s] = await loadTextureSet(state.common[info.global]);
  }
  return out;
}

/** Копия модуля с трансформом из конструктора — для экспорта. */
async function buildModuleExport(entry) {
  const group = await buildModule(entry.part, entry.opts);
  group.position.set(entry.x, entry.y, entry.z);
  group.rotation.y = entry.ry;
  return group;
}

/** Пути и PNG-файлы текстур для OBJ/MTL. */
async function objTextureFiles(loaded) {
  const texturePaths = {};
  const files = [];
  for (const [slot, set] of Object.entries(loaded)) {
    const mn = MAT_NAME[slot];
    if (!mn || !set?.albedoCanvas) continue;
    texturePaths[mn] = {
      albedo: `../Textures/${mn}_Albedo.png`,
      normal: `../Textures/${mn}_Normal.png`,
    };
    files.push({ name: `Textures/${mn}_Albedo.png`, data: await canvasToPng(set.albedoCanvas) });
    if (set.normalCanvas) {
      files.push({ name: `Textures/${mn}_Normal.png`, data: await canvasToPng(set.normalCanvas) });
    }
  }
  return { texturePaths, files };
}

$('btn-unity').onclick = async () => {
  $('busy').textContent = 'Готовим Unity-пакет...';
  $('busy').style.display = 'block';
  let models = null;
  try {
    const building = state.mode === 'build' && constructor.count > 0;
    const mats = await materialsFor();

    let name;
    let catalog;
    if (building) {
      models = [];
      let i = 0;
      for (const e of constructor.entries) {
        const group = await buildModuleExport(e);
        models.push({ name: `${e.part}_${String(++i).padStart(2, '0')}`, group });
      }
      name = 'assembly';
      catalog = catalogJSON();
    } else {
      const group = await buildExportGroup();
      models = [{ name: state.part, group }];
      name = state.part;
      catalog = catalogJSON({ [state.part]: partOptions() });
    }

    const tex = building ? await assemblyTextureSets(constructor.entries) : mats.loaded;
    const files = await buildUnityPackage({
      models, name, catalog,
      grate: tex.grate, frame: tex.frame, wood: mats.loaded.wood,
      surface: tex.surface, metal: tex.metal,
      poly: tex.poly, plastic: tex.plastic, asphalt: tex.asphalt,
    });
    download(await makeZip(files), `${name}-unity-package.zip`);
  } catch (e) {
    console.error(e);
    $('busy').textContent = 'Ошибка экспорта: ' + e.message;
    return;
  } finally {
    if (models) for (const m of models) disposeGroup(m.group);
  }
  $('busy').style.display = 'none';
};

$('btn-obj').onclick = async () => {
  $('busy').textContent = 'Готовим OBJ...';
  $('busy').style.display = 'block';
  let group = null;
  try {
    const building = state.mode === 'build' && constructor.count > 0;
    let name = state.part;
    let tex;

    if (building) {
      group = new THREE.Group();
      group.name = 'Assembly';
      for (const e of constructor.entries) group.add(await buildModuleExport(e));
      name = 'assembly';
      tex = await assemblyTextureSets(constructor.entries);
    } else {
      group = await buildExportGroup();
      tex = (await materialsFor()).loaded;
    }

    const { texturePaths, files } = await objTextureFiles(tex);
    const { obj, mtl } = exportOBJ(group, {
      name,
      texturePaths,
      materialKd: {
        Fence_Base: '0.52 0.53 0.51',
        Bld_Furniture: '0.82 0.79 0.74',
        Bld_Steel: '0.24 0.27 0.30',
      },
    });
    files.push({ name: `Models/${name}.obj`, data: obj });
    files.push({ name: `Models/${name}.mtl`, data: mtl });
    download(await makeZip(files), `${name}-obj.zip`);
  } catch (e) {
    console.error(e);
    $('busy').textContent = 'Ошибка экспорта: ' + e.message;
    return;
  } finally {
    if (group) disposeGroup(group);
  }
  $('busy').style.display = 'none';
};

$('btn-glb').onclick = async () => {
  $('busy').textContent = 'Готовим GLB...';
  $('busy').style.display = 'block';
  try {
    const building = state.mode === 'build' && constructor.count > 0;
    const root = building ? constructor.group : current;
    const name = building ? 'assembly' : state.part;
    const { blob } = await exportGLB(root, { name });
    download(blob, `${name}.glb`);
  } catch (e) {
    console.error(e);
    $('busy').textContent = 'Ошибка экспорта: ' + e.message;
    return;
  }
  $('busy').style.display = 'none';
};

$('btn-config').onclick = async () => {
  const cfg = state.mode === 'build'
    ? JSON.stringify({ module: 'metalparts-scene', ...constructor.serialize() }, null, 2)
    : JSON.stringify({
      module: 'metalparts',
      part: state.part,
      common: state.common,
      parts: state.parts,
      overrides: state.overrides,
    }, null, 2);
  let ok = false;
  try {
    await navigator.clipboard.writeText(cfg);
    ok = true;
  } catch {
    // fallback для браузеров без доступа к clipboard API
    try {
      const ta = document.createElement('textarea');
      ta.value = cfg;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch { ok = false; }
  }
  $('busy').textContent = ok ? 'Конфиг библиотеки скопирован в буфер' : 'Скопируйте вручную: ' + cfg;
  $('busy').style.display = 'block';
  setTimeout(() => { $('busy').style.display = 'none'; }, 2200);
};

/* ------------------------------------------------------------------ UI -- */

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
      row.innerHTML = `<label>${c.label}</label>`;
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = !!val;
      input.style.width = 'auto';
      input.addEventListener('change', () => {
        state.parts[state.part][c.key] = input.checked;
        rebuild();
      });
      row.appendChild(input);
      box.appendChild(row);
      continue;
    }

    if (c.type === 'select') {
      row.innerHTML = `<label>${c.label}</label>`;
      const sel = document.createElement('select');
      sel.innerHTML = c.options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
      sel.value = String(val);
      sel.addEventListener('change', () => {
        const raw = sel.value;
        const num = Number(raw);
        state.parts[state.part][c.key] = Number.isNaN(num) ? raw : num;
        rebuild();
      });
      row.appendChild(sel);
      box.appendChild(row);
      continue;
    }

    // range
    const fmt = (v) => (c.fmt === 0 ? String(v) : v.toFixed(c.fmt ?? 2));
    row.innerHTML = `<label>${c.label}</label><span class="val">${fmt(val)}</span>`;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = c.min; input.max = c.max; input.step = c.step; input.value = val;
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      state.parts[state.part][c.key] = v;
      row.querySelector('.val').textContent = fmt(v);
      rebuild();
    });
    box.appendChild(row);
    box.appendChild(input);
  }

  // ---- выбор текстур под конкретный модуль ----
  const slots = part.slots || [];
  if (slots.length) {
    const title = document.createElement('h2');
    title.textContent = 'Текстуры модуля';
    box.appendChild(title);

    const ov = state.overrides[state.part] || {};

    for (const slot of slots) {
      const info = SLOTS[slot];
      if (!info) continue;
      const kinds = info.kinds || [info.kind];
      const sets = Object.keys(TEXTURE_SETS).filter((k) => kinds.includes(TEXTURE_SETS[k].kind));
      if (!sets.length) continue;

      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<label>${info.label}</label>`;

      const sel = document.createElement('select');
      const globalKey = state.common[info.global];
      const globalLabel = TEXTURE_SETS[globalKey] ? TEXTURE_SETS[globalKey].label : globalKey;
      sel.innerHTML = `<option value="">Общая: ${globalLabel}</option>`
        + sets.map((k) => `<option value="${k}">${TEXTURE_SETS[k].label}</option>`).join('');
      sel.value = ov[slot] || '';
      sel.addEventListener('change', () => {
        if (!state.overrides[state.part]) state.overrides[state.part] = {};
        if (sel.value) state.overrides[state.part][slot] = sel.value;
        else delete state.overrides[state.part][slot];
        buildControls();      // обновить список и кнопку сброса
        rebuild();
      });
      row.appendChild(sel);
      box.appendChild(row);
    }

    // кнопка сброса переопределений этого модуля
    const btn = document.createElement('button');
    btn.textContent = '↺ Сбросить текстуры модуля';
    btn.style.marginTop = '8px';
    btn.disabled = !Object.keys(ov).length;
    btn.onclick = () => {
      delete state.overrides[state.part];
      buildControls();
      rebuild();
    };
    box.appendChild(btn);
  }

  // переключатель «Панель» — только партиям с решёткой
  $('panel-mode-block').style.display = part.usesPanel ? '' : 'none';
  // блок зданий — только строительным партиям
  $('building-block').style.display = part.building ? '' : 'none';
}

function fillParts() {
  const el = $('part');
  el.innerHTML = partGroups().map((gr) =>
    `<optgroup label="${gr}">` +
    PARTS.filter((p) => p.group === gr).map((p) => `<option value="${p.id}">${p.label}</option>`).join('') +
    '</optgroup>').join('');
  el.value = state.part;
}

/** Каталог конструктора — те же партии, сгруппированные по разделам. */
function fillBuildCatalog() {
  const el = $('build-part');
  el.innerHTML = partGroups().map((gr) =>
    `<optgroup label="${gr}">` +
    PARTS.filter((p) => p.group === gr).map((p) => `<option value="${p.id}">${p.label}</option>`).join('') +
    '</optgroup>').join('');
  el.value = state.part;
}

function fillSelect(id, keys, labels) {
  const el = $(id);
  el.innerHTML = keys.map((k, i) => `<option value="${k}">${labels[i]}</option>`).join('');
}

fillParts();
fillBuildCatalog();
fillSelect('grate-set',
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].alpha),
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].alpha).map((k) => TEXTURE_SETS[k].label));
fillSelect('frame-set',
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'frame'),
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'frame').map((k) => TEXTURE_SETS[k].label));
fillSelect('surface-set',
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'surface'),
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'surface').map((k) => TEXTURE_SETS[k].label));
fillSelect('metal-set',
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'metal'),
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'metal').map((k) => TEXTURE_SETS[k].label));
fillSelect('poly-set',
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'poly'),
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'poly').map((k) => TEXTURE_SETS[k].label));
fillSelect('plastic-set',
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'plastic'),
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'plastic').map((k) => TEXTURE_SETS[k].label));
fillSelect('asphalt-set',
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'asphalt'),
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'asphalt').map((k) => TEXTURE_SETS[k].label));
fillSelect('wall-set',
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'wall'),
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'wall').map((k) => TEXTURE_SETS[k].label));
fillSelect('floor-set',
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'floor'),
  Object.keys(TEXTURE_SETS).filter((k) => TEXTURE_SETS[k].kind === 'floor').map((k) => TEXTURE_SETS[k].label));
fillSelect('neon-color',
  Object.keys(NEON_COLORS),
  Object.keys(NEON_COLORS).map((k) => ({
    cyan: 'Циан', magenta: 'Маджента', lime: 'Лайм',
    amber: 'Янтарь', red: 'Красный', white: 'Белый',
  })[k]));

$('grate-set').value = state.common.grateSet;
$('frame-set').value = state.common.frameSet;
$('panel-mode').value = state.common.panelMode;
$('surface-set').value = state.common.surfaceSet;
$('metal-set').value = state.common.metalSet;
$('poly-set').value = state.common.polySet;
$('plastic-set').value = state.common.plasticSet;
$('asphalt-set').value = state.common.asphaltSet;
$('wall-set').value = state.common.wallSet;
$('floor-set').value = state.common.floorSet;
$('neon-color').value = state.common.neonColor;

$('part').addEventListener('change', () => {
  state.part = $('part').value;
  state.fitOnNext = true;
  buildControls();
  rebuild();
});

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
});
$('bloom-strength').addEventListener('input', () => {
  state.common.bloomStrength = parseFloat($('bloom-strength').value);
  $('bloom-strength-val').textContent = state.common.bloomStrength.toFixed(2);
  if (bloomPass) bloomPass.strength = state.common.bloomStrength;
});

for (const [id, key] of [['grate-tile', 'grateTile'], ['frame-tile', 'frameTile']]) {
  const el = $(id);
  el.value = state.common[key];
  el.addEventListener('input', () => {
    state.common[key] = parseFloat(el.value);
    $(id + '-val').textContent = state.common[key].toFixed(2) + ' м';
    rebuild();
  });
  $(id + '-val').textContent = state.common[key].toFixed(2) + ' м';
}

buildControls();

/* -------------------------------------------------- UI КОНСТРУКТОРА -- */

/** Взять модуль из каталога в «кисть» (с индикатором загрузки текстур). */
async function pickBrush(partId) {
  $('busy').textContent = 'Готовим модуль...';
  $('busy').style.display = 'block';
  try {
    await constructor.setBrush(partId);
  } catch (e) {
    console.error(e);
    $('busy').textContent = 'Ошибка модуля: ' + e.message;
    return;
  }
  $('busy').style.display = 'none';
}

$('mode-view').addEventListener('click', () => setMode('view'));
$('mode-build').addEventListener('click', () => setMode('build'));

$('build-part').addEventListener('change', () => pickBrush($('build-part').value));
$('build-add').addEventListener('click', () => pickBrush($('build-part').value));
$('build-rot-l').addEventListener('click', () => constructor.rotate(-1));
$('build-rot-r').addEventListener('click', () => constructor.rotate(1));
$('build-up').addEventListener('click', () => constructor.lift(0.25));
$('build-down').addEventListener('click', () => constructor.lift(-0.25));
$('build-del').addEventListener('click', () => constructor.deleteSelected());
$('build-clear').addEventListener('click', () => {
  if (constructor.count && !confirm(`Удалить все модули со сцены (${constructor.count})?`)) return;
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
  $('busy').textContent = 'Загружаем сцену...';
  $('busy').style.display = 'block';
  try {
    const data = JSON.parse(await file.text());
    await constructor.load(data);
    $('busy').style.display = 'none';
  } catch (e) {
    console.error(e);
    $('busy').textContent = 'Ошибка сцены: ' + e.message;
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
  if (w > 900) camera.setViewOffset(w, h, -PANEL_WIDTH / 2, 0, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
applyViewOffset();

addEventListener('resize', () => {
  applyViewOffset();
  renderer.setSize(innerWidth, innerHeight);
  if (composer) composer.setSize(innerWidth, innerHeight);
});

renderer.setAnimationLoop(() => {
  controls.update();
  // туман подстраивается под дистанцию: иначе небоскрёб «тонет» при отдалении
  const camDist = camera.position.distanceTo(controls.target);
  scene.fog.near = camDist * 1.15;
  scene.fog.far = camDist * 3.4;
  if (useBloom() && composer) composer.render();
  else renderer.render(scene, camera);
});

/* ---------------------------------------------------------------- BOOT -- */

setupComposer();

$('boot').style.display = 'none';
$('busy').textContent = 'Загружаем PBR-текстуры...';
$('busy').style.display = 'block';
rebuild().then(() => {
  $('busy').style.display = 'none';
}).catch((e) => {
  console.error(e);
  $('busy').textContent = 'Ошибка загрузки текстур: ' + e.message;
  $('busy').style.display = 'block';
});

window.__dbg = {
  scene, camera, renderer, controls, state, partOptions,
  get current() { return current; },
  constructor, setMode,
  rebuild, buildControls,
};
