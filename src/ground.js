// Процедурная бетонная площадка: альбедо + карта нормалей из карты высот.
// Нуна, чтобы забор стоял на нормальной поверхности, а не в пустоте.

import * as THREE from 'three';

function clamp255(v) { return v < 0 ? 0 : v > 255 ? 255 : v | 0; }

/** Карта нормалей из карты высот (Sobel). */
function heightToNormal(heightCanvas, strength = 2.2) {
  const size = heightCanvas.width;
  const h = heightCanvas.getContext('2d', { willReadFrequently: true })
    .getImageData(0, 0, size, size).data;
  const out = document.createElement('canvas');
  out.width = out.height = size;
  const g = out.getContext('2d');
  const img = g.createImageData(size, size);
  const at = (x, y) => h[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1))
        - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1))
        - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      let nx = -dx * strength, ny = -dy * strength, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      const i = (y * size + x) * 4;
      img.data[i] = clamp255((nx * 0.5 + 0.5) * 255);
      img.data[i + 1] = clamp255((ny * 0.5 + 0.5) * 255);
      img.data[i + 2] = clamp255((nz * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return out;
}

function canvasTexture(canvas, srgb, repeat) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

/** Создаёт площадку 60x60 м с плитами 1.5 м. */
export function createGround({ size = 60, repeat = 20 } = {}) {
  const res = 1024;
  const alb = document.createElement('canvas');
  alb.width = alb.height = res;
  const g = alb.getContext('2d', { willReadFrequently: true });

  g.fillStyle = '#767c82';
  g.fillRect(0, 0, res, res);

  // крапинки и потёртости
  const img = g.getImageData(0, 0, res, res);
  const d = img.data;
  for (let i = 0; i < res * res; i++) {
    const n = (Math.random() - 0.5) * 26;
    d[i * 4] = clamp255(d[i * 4] + n);
    d[i * 4 + 1] = clamp255(d[i * 4 + 1] + n);
    d[i * 4 + 2] = clamp255(d[i * 4 + 2] + n);
  }
  g.putImageData(img, 0, 0);

  // масляные пятна
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * res, y = Math.random() * res, r = 18 + Math.random() * 70;
    const grd = g.createRadialGradient(x, y, 2, x, y, r);
    grd.addColorStop(0, 'rgba(35,33,31,.32)');
    grd.addColorStop(1, 'rgba(35,33,31,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }

  // швы плит
  const slabs = 4;
  const s = res / slabs;
  g.strokeStyle = 'rgba(46,50,54,.9)';
  g.lineWidth = 4;
  for (let i = 0; i <= slabs; i++) {
    g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, res); g.stroke();
    g.beginPath(); g.moveTo(0, i * s); g.lineTo(res, i * s); g.stroke();
  }
  g.strokeStyle = 'rgba(190,196,200,.25)';
  g.lineWidth = 1.5;
  for (let i = 0; i <= slabs; i++) {
    g.beginPath(); g.moveTo(i * s + 3, 0); g.lineTo(i * s + 3, res); g.stroke();
    g.beginPath(); g.moveTo(0, i * s + 3); g.lineTo(res, i * s + 3); g.stroke();
  }

  // карта высот: швы — канавки
  const hgt = document.createElement('canvas');
  hgt.width = hgt.height = res;
  const hg = hgt.getContext('2d', { willReadFrequently: true });
  hg.fillStyle = '#b4b4b4';
  hg.fillRect(0, 0, res, res);
  const himg = hg.getImageData(0, 0, res, res);
  const hd = himg.data;
  for (let i = 0; i < res * res; i++) {
    const n = (Math.random() - 0.5) * 16;
    hd[i * 4] = clamp255(hd[i * 4] + n);
    hd[i * 4 + 1] = hd[i * 4];
    hd[i * 4 + 2] = hd[i * 4];
  }
  hg.putImageData(himg, 0, 0);
  hg.strokeStyle = 'rgba(40,40,40,.95)';
  hg.lineWidth = 5;
  for (let i = 0; i <= slabs; i++) {
    hg.beginPath(); hg.moveTo(i * s, 0); hg.lineTo(i * s, res); hg.stroke();
    hg.beginPath(); hg.moveTo(0, i * s); hg.lineTo(res, i * s); hg.stroke();
  }

  const normal = heightToNormal(hgt, 2.6);
  const geo = new THREE.PlaneGeometry(size, size);
  const mat = new THREE.MeshStandardMaterial({
    map: canvasTexture(alb, true, repeat),
    normalMap: canvasTexture(normal, false, repeat),
    roughness: 0.92,
    metalness: 0.0,
    normalScale: new THREE.Vector2(0.8, 0.8),
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  mesh.name = 'Ground';
  return mesh;
}
