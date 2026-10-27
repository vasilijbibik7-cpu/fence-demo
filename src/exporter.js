// Экспорт забора для переноса в Unity.
//
//  • exportOBJ()      — Wavefront OBJ + MTL (нативный импорт Unity, геометрия без альфы)
//  • exportGLB()      — бинарный glTF (для glTFast / Blender / мобилок)
//  • buildUnityPackage() — готовый .zip со структурой Assets/... и C#-скриптом
//
// Текстуры для Unity:
//  Albedo.png      — цвет (у решётки сразу с альфа-каналом)
//  Normal.png      — карта нормалей OpenGL (та же конвенция, что в three.js и в Unity)
//  Mask_ORM.png    — R=AO(1), G=Roughness, B=Metalness  → HDRP Mask Map
//  Mask_URP.png    — R=AO(1), G=Smoothness(1-Rough), B=Metalness → URP Lit _MetallicGlossMap

import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { exportOBJ } from './obj-exporter.js';

export { exportOBJ };

/* ------------------------------------------------------------------ GLB -- */

/** Бинарный glTF (GLB) со встроенными текстурами. */
export function exportGLB(root, { name = 'fence' } = {}) {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (result) => {
        const blob = new Blob([result], { type: 'model/gltf-binary' });
        resolve({ blob, name });
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true, maxTextureSize: 1024, includeCustomExtensions: false },
    );
  });
}

/* -------------------------------------------------------------- PNG/маски -- */

export function canvasToPng(canvas) {
  return new Promise((resolve) => {
    canvas.toBlob(async (blob) => {
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, 'image/png');
  });
}

/**
 * Собирает маски из карт roughness/metalness (+ AO, если есть).
 * @param {HTMLCanvasElement} roughCanvas
 * @param {HTMLCanvasElement|null} metalCanvas
 * @param {number} size  сторона итоговой маски в пикселях
 * @param {HTMLCanvasElement|null} aoCanvas
 */
export function buildMaskCanvases(roughCanvas, metalCanvas, size = 1024, aoCanvas = null) {
  const w = roughCanvas.width, h = roughCanvas.height;
  const rough = roughCanvas.getContext('2d', { willReadFrequently: true })
    .getImageData(0, 0, w, h).data;
  const metal = metalCanvas
    ? metalCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data
    : null;
  const ao = aoCanvas
    ? aoCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data
    : null;

  const make = (fn) => {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    const img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const sx = Math.min(w - 1, Math.floor(x * w / size));
        const sy = Math.min(h - 1, Math.floor(y * h / size));
        const si = (sy * w + sx) * 4;
        const di = (y * size + x) * 4;
        const px = fn(rough[si], metal ? metal[si] : 0, ao ? ao[si] : 255);
        img.data[di] = px[0]; img.data[di + 1] = px[1]; img.data[di + 2] = px[2]; img.data[di + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  };

  return {
    // HDRP Mask Map: R=AO, G=Roughness, B=Metallic
    orm: make((r, m, a) => [a, r, m]),
    // URP Lit _MetallicGlossMap: R=AO, G=Smoothness, B=Metallic
    urp: make((r, m, a) => [a, 255 - r, m]),
  };
}

/* ------------------------------------------------------- Unity-пакет ZIP -- */

/** C#-скрипты, README и лицензия лежат в папке unity/ и кладутся в пакет как есть. */
async function loadUnityAssets() {
  const [cs, nav, mask, readme, license] = await Promise.all([
    fetch('unity/MetalPartsSetup.cs').then((r) => r.text()),
    fetch('unity/MetalPartsNavSetup.cs').then((r) => r.text()),
    fetch('unity/MetalPartsMaskPacker.cs').then((r) => r.text()),
    fetch('unity/README.md').then((r) => r.text()),
    fetch('unity/LICENSE-CC0.txt').then((r) => r.text()),
  ]);
  return { cs, nav, mask, readme, license };
}

/**
 * Собирает содержимое Unity-пакета.
 * @param {object} o
 * @param {THREE.Group} [o.group]   одна модель (простой вариант)
 * @param {{name:string, group:THREE.Group}[]} [o.models]  несколько партий — каждый свой OBJ
 * @param {object} o.grate        результат loadTextureSet для решётки
 * @param {object} o.frame        результат loadTextureSet для каркаса
 * @param {object} [o.wood]       { albedoCanvas } — процедурная текстура дерева
 * @param {object} [o.surface]    набор текстур фасада (Bld_Surface)
 * @param {object} [o.metal]      набор текстур металла зданий (Bld_Metal)
 * @param {object} [o.poly]       набор текстур поликарбоната (Bld_Poly)
 * @param {object} [o.plastic]    набор текстур пластика (Bld_Plastic)
 * @param {object} [o.asphalt]    набор текстур асфальта (Bld_Asphalt)
 * @param {string} [o.catalog]    JSON каталога сборных партий (catalog.json)
 * @returns {Promise<{name:string, data:Uint8Array}[]>}
 */
export async function buildUnityPackage({ group, models, grate, frame, wood, surface, metal, poly, plastic, asphalt, name = 'metalparts', catalog }) {
  const files = [];
  const list = models || [{ name, group }];

  const texturePaths = {
    Fence_Grate: {
      albedo: '../Textures/Fence_Grate_Albedo.png',
      normal: '../Textures/Fence_Grate_Normal.png',
    },
    Fence_Frame: {
      albedo: '../Textures/Fence_Frame_Albedo.png',
      normal: '../Textures/Fence_Frame_Normal.png',
    },
  };
  for (const m of list) {
    const { obj, mtl } = exportOBJ(m.group, {
      name: m.name,
      texturePaths,
      materialKd: {
        Fence_Base: '0.52 0.53 0.51',
        Bld_Furniture: '0.82 0.79 0.74',
        Bld_Steel: '0.24 0.27 0.30',
      },
    });
    files.push({ name: `Assets/MetalParts/Models/${m.name}.obj`, data: obj });
    files.push({ name: `Assets/MetalParts/Models/${m.name}.mtl`, data: mtl });
  }
  if (catalog) files.push({ name: 'Assets/MetalParts/catalog.json', data: catalog });

  const grateMasks = grate
    ? buildMaskCanvases(grate.roughnessCanvas, grate.metalnessCanvas, 1024, grate.aoCanvas)
    : null;
  const frameMasks = frame
    ? buildMaskCanvases(frame.roughnessCanvas, frame.metalnessCanvas, 1024, frame.aoCanvas)
    : null;

  const tex = [];
  if (grate) {
    tex.push(
      ['Fence_Grate_Albedo.png', grate.albedoCanvas],
      ['Fence_Grate_Normal.png', grate.normalCanvas],
      ['Fence_Grate_Mask_ORM.png', grateMasks.orm],
      ['Fence_Grate_Mask_URP.png', grateMasks.urp],
    );
  }
  if (frame) {
    tex.push(
      ['Fence_Frame_Albedo.png', frame.albedoCanvas],
      ['Fence_Frame_Normal.png', frame.normalCanvas],
      ['Fence_Frame_Mask_ORM.png', frameMasks.orm],
      ['Fence_Frame_Mask_URP.png', frameMasks.urp],
    );
  }
  for (const [file, canvas] of tex) {
    files.push({ name: `Assets/MetalParts/Textures/${file}`, data: await canvasToPng(canvas) });
  }
  if (wood && wood.albedoCanvas) {
    files.push({
      name: 'Assets/MetalParts/Textures/Fence_Wood_Albedo.png',
      data: await canvasToPng(wood.albedoCanvas),
    });
  }

  // поверхности и металл зданий
  for (const [prefix, loaded] of [['Bld_Surface', surface], ['Bld_Metal', metal],
    ['Bld_Poly', poly], ['Bld_Plastic', plastic], ['Bld_Asphalt', asphalt]]) {
    if (!loaded || !loaded.albedoCanvas) continue;
    const masks = buildMaskCanvases(loaded.roughnessCanvas, loaded.metalnessCanvas, 1024, loaded.aoCanvas);
    files.push({ name: `Assets/MetalParts/Textures/${prefix}_Albedo.png`, data: await canvasToPng(loaded.albedoCanvas) });
    files.push({ name: `Assets/MetalParts/Textures/${prefix}_Normal.png`, data: await canvasToPng(loaded.normalCanvas) });
    files.push({ name: `Assets/MetalParts/Textures/${prefix}_Mask_ORM.png`, data: await canvasToPng(masks.orm) });
    files.push({ name: `Assets/MetalParts/Textures/${prefix}_Mask_URP.png`, data: await canvasToPng(masks.urp) });
  }

  const unity = await loadUnityAssets();
  files.push({ name: 'Assets/MetalParts/Editor/MetalPartsSetup.cs', data: unity.cs });
  files.push({ name: 'Assets/MetalParts/Editor/MetalPartsNavSetup.cs', data: unity.nav });
  files.push({ name: 'Assets/MetalParts/Editor/MetalPartsMaskPacker.cs', data: unity.mask });
  files.push({ name: 'Assets/MetalParts/README.md', data: unity.readme });
  files.push({ name: 'Assets/MetalParts/LICENSE-CC0.txt', data: unity.license });
  return files;
}
