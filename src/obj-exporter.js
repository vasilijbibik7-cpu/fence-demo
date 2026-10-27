// Экспорт группы three.js в Wavefront OBJ + MTL.
// Без зависимостей от DOM — работает и в браузере, и в Node.js (см. tools/build-unity-package.mjs).

import * as THREE from 'three';

/**
 * @param {THREE.Object3D} root
 * @param {object} opts
 * @param {string} [opts.name]
 * @param {Record<string, {albedo?:string, normal?:string, opacity?:string}>} [opts.texturePaths]
 * @param {Record<string, string>} [opts.materialKd]  цвет diffuse для материалов без текстуры
 * @param {number} [opts.bumpScale]
 * @returns {{obj:string, mtl:string}}
 */
export function exportOBJ(root, { name = 'fence', texturePaths = {}, materialKd = {}, bumpScale = 1.0 } = {}) {
  const lines = [];
  const mtl = [];
  const materials = new Map();
  let vOffset = 0, vtOffset = 0, vnOffset = 0;

  lines.push(`# ${name} - экспорт из fence-demo (three.js)`);
  lines.push(`mtllib ${name}.mtl`);
  lines.push(`o ${name}`);

  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.visible) return;
    const geo = obj.geometry.clone();
    geo.applyMatrix4(obj.matrixWorld);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) {
      const count = geo.attributes.position.count;
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    const mat = obj.material;
    const matName = (mat && mat.name) || 'Default';
    if (!materials.has(matName)) {
      materials.set(matName, mat);
      mtl.push(`newmtl ${matName}`);
      mtl.push('Ka 0 0 0');
      mtl.push('Kd ' + (materialKd[matName] || '1 1 1'));
      mtl.push('Ks 0.5 0.5 0.5');
      mtl.push('Ns 90');
      mtl.push('d 1');
      mtl.push('illum 2');
      const tex = texturePaths[matName] || {};
      if (tex.albedo) mtl.push(`map_Kd ${tex.albedo}`);
      if (tex.normal) {
        mtl.push(`map_Bump ${tex.normal}`);
        mtl.push(`bump ${bumpScale.toFixed(3)}`);
      }
      if (tex.opacity) mtl.push(`map_d ${tex.opacity}`);
      mtl.push('');
    }

    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const nor = geo.attributes.normal;
    const n = pos.count;

    for (let i = 0; i < n; i++) {
      lines.push(`v ${pos.getX(i).toFixed(5)} ${pos.getY(i).toFixed(5)} ${pos.getZ(i).toFixed(5)}`);
    }
    for (let i = 0; i < n; i++) {
      lines.push(`vt ${uv.getX(i).toFixed(5)} ${uv.getY(i).toFixed(5)}`);
    }
    for (let i = 0; i < n; i++) {
      lines.push(`vn ${nor.getX(i).toFixed(5)} ${nor.getY(i).toFixed(5)} ${nor.getZ(i).toFixed(5)}`);
    }

    lines.push(`g ${obj.name || 'mesh'}`);
    lines.push(`usemtl ${matName}`);

    const idx = geo.index;
    const tri = (a, b, c) => {
      const f = (i) => `${i + 1 + vOffset}/${i + 1 + vtOffset}/${i + 1 + vnOffset}`;
      lines.push(`f ${f(a)} ${f(b)} ${f(c)}`);
    };
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) tri(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
    } else {
      for (let i = 0; i < n; i += 3) tri(i, i + 1, i + 2);
    }

    vOffset += n; vtOffset += n; vnOffset += n;
    geo.dispose();
  });

  lines.push('');
  return { obj: lines.join('\n'), mtl: mtl.join('\n') };
}
