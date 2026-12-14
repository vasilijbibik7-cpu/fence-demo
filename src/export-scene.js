// Экспорт сцены: кнопки Unity-пакет / OBJ / GLB / Конфиг.
// Выделен из main.js; все зависимости приходят в registerExportButtons(deps).

import * as THREE from 'three';
import { partById, catalogJSON, SLOTS } from './parts/registry.js';
import { loadTextureSet } from './materials.js';
import { exportGLB, buildUnityPackage, canvasToPng } from './exporter.js';
import { exportOBJ } from './obj-exporter.js';
import { makeZip, download } from './zip.js';
import { L } from './i18n.js';

const MAT_NAME = {
  grate: 'Fence_Grate', frame: 'Fence_Frame',
  surface: 'Bld_Surface', metal: 'Bld_Metal', poly: 'Bld_Poly',
  plastic: 'Bld_Plastic', asphalt: 'Bld_Asphalt', wall: 'Bld_Wall', floor: 'Bld_Floor',
};

/**
 * Регистрирует обработчики кнопок экспорта.
 * deps: { state, $, constructor, materialsFor, buildModule, buildExportGroup,
 *         disposeGroup, partOptions }
 */
export function registerExportButtons(deps) {
  const { state, $, constructor, materialsFor, buildModule, buildExportGroup,
    disposeGroup, partOptions } = deps;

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
    $('busy').textContent = L('Готовим Unity-пакет...');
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
      $('busy').textContent = L('Ошибка экспорта: ') + e.message;
      return;
    } finally {
      if (models) for (const m of models) disposeGroup(m.group);
    }
    $('busy').style.display = 'none';
  };

  $('btn-obj').onclick = async () => {
    $('busy').textContent = L('Готовим OBJ...');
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
      $('busy').textContent = L('Ошибка экспорта: ') + e.message;
      return;
    } finally {
      if (group) disposeGroup(group);
    }
    $('busy').style.display = 'none';
  };

  $('btn-glb').onclick = async () => {
    $('busy').textContent = L('Готовим GLB...');
    $('busy').style.display = 'block';
    let exportGroup = null;
    try {
      const building = state.mode === 'build' && constructor.count > 0;
      // как OBJ/Unity: экспорт всегда geo-сборкой, а не живым превью (там может быть alpha-панель)
      const root = building ? constructor.group : (exportGroup = await buildExportGroup());
      const name = building ? 'assembly' : state.part;
      const { blob } = await exportGLB(root, { name });
      download(blob, `${name}.glb`);
      if (exportGroup) disposeGroup(exportGroup);
    } catch (e) {
      console.error(e);
      if (exportGroup) disposeGroup(exportGroup);
      $('busy').textContent = L('Ошибка экспорта: ') + e.message;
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
    let ok;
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
    $('busy').textContent = ok ? L('Конфиг библиотеки скопирован в буфер') : L('Скопируйте вручную: ') + cfg;
    $('busy').style.display = 'block';
    setTimeout(() => { $('busy').style.display = 'none'; }, 2200);
  };
}
