// КОНСТРУКТОР СЦЕНЫ: расстановка модулей мышью с привязкой.
//
// • каталог партий → «кисть»: призрак модуля следует за курсором;
// • ЛКМ — поставить модуль, Esc — закончить;
// • без кисти ЛКМ — выбрать модуль (клик) и тащить его мышью;
// • привязка: сетка 0.5 м + края AABB соседних модулей (стык в стык, только
//   для модулей одного уровня), по высоте — к верхним плоскостям соседей;
// • Q/E — поворот на 90°, Delete — удалить, Ctrl+D — дублировать выбранный
//   модуль (сдвиг на его ширину — ряд модулей одним нажатием);
// • параметры поставленного модуля редактируются на месте (rebuildEntry);
// • Ctrl+Z / Ctrl+Shift+Z (или Ctrl+Y) — отмена/возврат: снапшоты serialize()
//   до каждого действия (постановка, перетаскивание, поворот, удаление, очистка);
// • параметры партии фиксируются при установке (варианты однотипных модулей);
// • сохранение/загрузка сцены в JSON, перекраска при смене общих текстур.
//
// Модуль не знает про UI: строит геометрию через переданный build(id, opts),
// сообщает об изменениях через onChange(this).

import * as THREE from 'three';

/** Площадь полигона (shoelace, точки [x,y]). */
function polygonArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a / 2);
}

/** Точка внутри полигона (even-odd луч), pts: [{x,z}]. */
function pointInPolygon(pts, x, z) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, zi = pts[i].z;
    const xj = pts[j].x, zj = pts[j].z;
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

const GRID = 0.5;          // шаг сетки по X/Z, м
const LEVEL_STEP = 0.25;   // шаг по высоте, м
const SNAP_DIST = 1.1;     // дистанция притяжения к краю соседа, м
const SNAP_Y = 0.35;       // притяжение к верхней плоскости, м
const HOOK_DIST = 0.7;     // дистанция притяжения штекера к розетке (проёму), м
const DRAG_PX = 3;         // порог начала перетаскивания, px

export class Constructor {
  /**
   * @param {object} o
   * @param {THREE.Scene} o.scene
   * @param {THREE.PerspectiveCamera} o.camera
   * @param {OrbitControls} o.controls
   * @param {HTMLCanvasElement} o.canvas
   * @param {(id:string, opts?:object)=>Promise<THREE.Group>} o.build
   * @param {(id:string)=>object} [o.captureOpts]  снимок параметров партии
   * @param {(id:string, opts?:object)=>object} [o.hooks] точки стыковки партии
   * @param {(self:Constructor)=>void} [o.onChange]
   */
  constructor({ scene, camera, controls, canvas, build, captureOpts, hooks, onChange, onRectPreview, onPolyPreview }) {
    this.scene = scene;
    this.camera = camera;
    this.controls = controls;
    this.canvas = canvas;
    this.build = build;
    this.captureOpts = captureOpts || null;
    this.hooks = hooks || null;
    this.onChange = onChange || (() => {});
    this.onRectPreview = onRectPreview || null;
    this.onPolyPreview = onPolyPreview || null;

    this.enabled = false;
    this.entries = [];
    this.brushId = null;
    this.brushOpts = null;
    this.brushToken = 0;
    this.ghost = null;
    this.ghostLocalBox = null;
    this.selected = null;
    this.level = 0;          // базовая высота кисти (м) = levelIndex * storeyHeight
    this.storeyHeight = 3;   // высота этажа, м
    this.levelIndex = 0;     // текущий этаж (0 — земля)
    this.busy = false;
    this.drag = null;
    this.pending = null;
    this.lastPointer = null;
    this.ghostMatCache = new Map();
    this.undoStack = [];   // снапшоты serialize() «до действия»
    this.redoStack = [];

    this.group = new THREE.Group();
    this.group.name = 'Assembly';
    scene.add(this.group);

    this.raycaster = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._v = new THREE.Vector3();

    // рамка выделения
    this.box = new THREE.Box3();
    this.helper = new THREE.Box3Helper(this.box, 0x5ad2ff);
    this.helper.material.depthTest = false;
    this.helper.material.transparent = true;
    this.helper.material.opacity = 0.95;
    this.helper.renderOrder = 998;
    this.helper.visible = false;
    scene.add(this.helper);

    // маркер точки установки
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.36, 28),
      new THREE.MeshBasicMaterial({
        color: 0x5ad2ff, side: THREE.DoubleSide, transparent: true,
        opacity: 0.9, depthWrite: false,
      }),
    );
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.visible = false;
    this.marker.raycast = () => {};
    scene.add(this.marker);

    // точки фиксации (plug/socket): пул маленьких сфер, видимых сквозь всё
    this.snapDots = new THREE.Group();
    this.snapDotPool = [];
    const dotGeo = new THREE.SphereGeometry(0.07, 10, 8);
    for (let i = 0; i < 16; i++) {
      const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({
        color: 0xffd08a, depthTest: false, transparent: true, opacity: 0.95,
      }));
      dot.renderOrder = 999;
      dot.visible = false;
      dot.raycast = () => {};
      this.snapDots.add(dot);
      this.snapDotPool.push(dot);
    }
    scene.add(this.snapDots);

    // орбиты захвата торцов: плоские кольца радиусом 0.9м у концов стен/столбов забора
    this.orbitPool = [];
    const orbitGeo = new THREE.RingGeometry(0.78, 0.9, 40).rotateX(-Math.PI / 2);
    for (let i = 0; i < 24; i++) {
      const ring = new THREE.Mesh(orbitGeo, new THREE.MeshBasicMaterial({
        color: 0x5ad2ff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide,
      }));
      ring.renderOrder = 996;
      ring.visible = false;
      ring.raycast = () => {};
      scene.add(ring);
      this.orbitPool.push(ring);
    }
    this.endpointSnap = null;    // точка, в которую сейчас притянут призрак (для подсветки орбиты)
    this.chainPre = null;        // снапшот перед цепочкой протяжки (один undo на всю цепочку)
    this.chainPlaced = false;
    this.chainActive = false;    // цепочка живёт только внутри одного canvas-pointerdown…pointerup
    this.spanRun = null;         // линия пролёта (забор/стена): {partId,points,held,moved,...}
    this.pendingSpanCommit = null;
    this.rectDrag = null;        // заливка прямоугольника (пол/кровля)
    this.pendingRectFill = null;
    this.fillToken = 0;          // поколение заливок: отмена по сбросу сцены/кисти
    this.rectPreview = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x5ad2ff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.rectPreview.renderOrder = 997;
    this.rectPreview.visible = false;
    this.rectPreview.raycast = () => {};
    scene.add(this.rectPreview);
    this.polyDrag = null;        // полигон пола: {points:[{x,y,z}],startY,tileW,tileD,held,cursor,ry}
    this.pendingPolyFill = null;
    this.polyPreview = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color: 0x5ad2ff, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.polyPreview.renderOrder = 997;
    this.polyPreview.visible = false;
    this.polyPreview.raycast = () => {};
    scene.add(this.polyPreview);
    this.roomFacesCache = null;  // замкнутые области из графа стен
    this.roomsDirty = true;
    this.hoverFace = null;       // комната под курсором в режиме пола
    this.slideTarget = null;     // окно/дверь едет по глухой стене: {entry,offsetX,ry,socket:{x,y,z}}
    this.lastSnapKind = 'grid';  // тип фиксации последнего снапа призрака
    this.rightDown = null;       // ПКМ-нажатие (для отмены по клику без перетаскивания)

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onKeyDown = this.onKeyDown.bind(this);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());  // ПКМ — отмена, без меню браузера
    addEventListener('pointerup', this.onPointerUp);
    addEventListener('keydown', this.onKeyDown);
  }

  /**
   * Отмена текущего действия (как Esc): активный контур/линия/прямоугольник закрываются,
   * иначе снимается кисть/выделение. Правая кнопка мыши вызывает её по клику.
   */
  cancelAction() {
    this.chainActive = false;
    if (this.polyDrag) { this.finishPolyRun(); return true; }
    if (this.rectDrag) { this.finishRectRun(); return true; }
    if (this.spanRun) { this.finishSpanRun(); return true; }
    this.chainPre = null;
    this.chainPlaced = false;
    if (this.brushId) { this.setBrush(null); return true; }
    if (this.selected) { this.select(null); return true; }
    return false;
  }

  /** Куда падает крыша: верх ближайших стен/колонн под курсором (уровень кровли, а не пола). */
  roofBaseY(x, z) {
    const face = this.roomAtPoint(x, z);
    let best = null;
    const use = (e) => { best = best === null ? e.box.max.y : Math.max(best, e.box.max.y); };
    if (face) {
      let cx = 0;
      let cz = 0;
      for (const pt of face.pts) { cx += pt.x; cz += pt.z; }
      cx /= face.pts.length;
      cz /= face.pts.length;
      let r = 0;
      for (const pt of face.pts) r = Math.max(r, Math.hypot(pt.x - cx, pt.z - cz));
      for (const e of this.entries) {
        if (e.part !== 'bld-wall' && e.part !== 'bld-column') continue;
        const b = e.box;
        if (Math.hypot((b.min.x + b.max.x) / 2 - cx, (b.min.z + b.max.z) / 2 - cz) <= r + 1.5) use(e);
      }
    } else {
      for (const e of this.entries) {
        if (e.part !== 'bld-wall' && e.part !== 'bld-column') continue;
        const b = e.box;
        const dx = Math.max(b.min.x - x, 0, x - b.max.x);
        const dz = Math.max(b.min.z - z, 0, z - b.max.z);
        if (Math.hypot(dx, dz) <= 2.0) use(e);
      }
    }
    return best;
  }

  /* ---------------------------------------------------------- режим -- */

  /** Установить этаж: база кисти = index * storeyHeight, граф комнат пересобирается под уровень. */
  setLevel(index) {
    this.levelIndex = Math.max(0, Math.round(index));
    this.level = this.levelIndex * this.storeyHeight;
    this.roomsDirty = true;
    this.hoverFace = null;
    if (this.ghost) this.ghost.position.y = this.level;
    this.notify();
  }

  levelStep(delta) {
    this.setLevel(this.levelIndex + delta);
  }

  setStoreyHeight(h) {
    this.storeyHeight = Math.max(2, Math.min(6, h));
    this.level = this.levelIndex * this.storeyHeight;
    this.roomsDirty = true;
    if (this.ghost) this.ghost.position.y = this.level;
    this.notify();
  }

  setEnabled(on) {
    this.enabled = !!on;
    this.controls.mouseButtons = on
      ? { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }
      : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.touches = on
      ? { ONE: null, TWO: THREE.TOUCH.DOLLY_PAN }
      : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    if (!on) {
      this.setBrush(null);
      this.select(null);
      this.marker.visible = false;
    }
  }

  /* ------------------------------------------------------- геометрия -- */

  /** AABB модуля при повороте ry и позиции (x,y,z) — без обхода мешей. */
  boxAt(localBox, x, y, z, ry) {
    const m = new THREE.Matrix4().makeRotationY(ry);
    m.setPosition(x, y, z);
    return localBox.clone().applyMatrix4(m);
  }

  localBoxOf(group) {
    return new THREE.Box3().setFromObject(group);
  }

  async addModule(partId, x = 0, y = 0, z = 0, ry = 0, opts = null) {
    const group = await this.build(partId, opts);
    // локальный AABB — до применения трансформаций
    const localBox = this.localBoxOf(group);
    group.position.set(x, y, z);
    group.rotation.y = ry;
    if (group.userData && group.userData.stats == null) {
      group.userData.stats = { meshes: 0, tris: 0 };
    }
    // интерьеры: прячем потолок, как в режиме просмотра
    group.traverse((o) => { if (o.isMesh && o.name === 'Ceiling') o.visible = false; });

    this.group.add(group);
    const entry = {
      part: partId, group, localBox,
      x, y, z, ry, opts: opts ? { ...opts } : null,
      box: this.boxAt(localBox, x, y, z, ry),
      label: group.name || partId,
    };
    this.entries.push(entry);
    this.notify();
    return entry;
  }

  /* ------------------------------------------------------- история -- */

  snapshot() {
    return JSON.stringify(this.serialize());
  }

  /** Запоминает состояние «до действия» (снимок уже снят вызывающим кодом). */
  _commit(preState) {
    this.undoStack.push(preState);
    if (this.undoStack.length > 50) this.undoStack.shift();
    this.redoStack = [];
  }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }

  /** Пересобирает сцену из снапшота (без fit — камера не прыгает). */
  async restore(json) {
    const modules = (JSON.parse(json).modules) || [];
    this.clear(false);
    for (const m of modules) {
      if (!m || !m.part) continue;
      await this.addModule(m.part, m.x ?? 0, m.y ?? 0, m.z ?? 0, m.ry ?? 0, m.opts || null);
    }
    // сохранённые сцены могли быть построены до авто-проёмов — прорезаем задним числом
    await this.syncAllSlabOpenings();
  }

  async undo() {
    if (!this.undoStack.length || this.busy) return;
    this.busy = true;
    this.redoStack.push(this.snapshot());
    try {
      await this.restore(this.undoStack.pop());
    } finally {
      this.busy = false;
    }
    this.select(null);
    this.notify();
  }

  async redo() {
    if (!this.redoStack.length || this.busy) return;
    this.busy = true;
    this.undoStack.push(this.snapshot());
    try {
      await this.restore(this.redoStack.pop());
    } finally {
      this.busy = false;
    }
    this.select(null);
    this.notify();
  }

  /* ---------------------------------------------------------- кисть -- */

  makeGhostReal(group) {
    group.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.receiveShadow = false;
      o.raycast = () => {};
      const src = o.material;
      if (!src) return;
      let mat = this.ghostMatCache.get(src.uuid);
      if (!mat) {
        mat = src.clone();
        mat.transparent = true;
        mat.opacity = 0.42;
        mat.depthWrite = false;
        this.ghostMatCache.set(src.uuid, mat);
      }
      o.material = mat;
    });
    return group;
  }

  clearGhost() {
    this.slideTarget = null;
    this.endpointSnap = null;
    if (this.orbitPool) for (const m of this.orbitPool) m.visible = false;
    this.clearSnapDots();
    if (!this.ghost) return;
    this.scene.remove(this.ghost);
    this.ghost.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    this.ghost = null;
    this.ghostLocalBox = null;
    this.marker.visible = false;
  }

  async setBrush(partId, optsOverride = null) {
    this.brushToken += 1;
    const token = this.brushToken;
    this.cancelPreviews();
    this.chainActive = false;
    this.clearGhost();
    this.brushId = partId || null;
    if (!partId) { this.notify(); return; }

    const captured = this.captureOpts ? this.captureOpts(partId) : null;
    this.brushOpts = optsOverride ? { ...(captured || {}), ...optsOverride } : captured;
    // лестница/лифт всегда ровно в этаж — высота берётся из сетки этажей
    if (this.isVerticalPart(partId)) this.brushOpts = { ...this.brushOpts, storey: this.storeyHeight };
    const g = await this.build(partId, this.brushOpts);
    if (token !== this.brushToken) {
      g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      return;
    }
    this.ghostLocalBox = this.localBoxOf(g);
    this.ghost = this.makeGhostReal(g);
    this.scene.add(this.ghost);
    this.ghost.position.set(0, this.level, 0);
    this.notify();
  }

  updateGhost() {
    if (!this.ghost || !this.lastPointer) return;
    const p = this.groundPoint(this.lastPointer);
    if (!p) return;
    // крыша/кровля сами поднимаются на верх стен под курсором (уровень кровли, не пола)
    let rawY = this.level;
    if (this.isRoofPart(this.brushId)) {
      const top = this.roofBaseY(p.x, p.z);
      if (top !== null) rawY = top;
    }
    const s = this.snap(this.ghost, this.ghostLocalBox, p.x, p.z, rawY, this.ghost.rotation.y, {
      snapY: true, partId: this.brushId, partOpts: this.brushOpts, free: this.lastPointer.altKey,
    });
    this.marker.position.set(s.x, s.y + 0.012, s.z);
    this.marker.visible = true;
    if (this.ghost) this.ghost.visible = true;
    this.lastSnapKind = s.kind;
    // окно/дверь на глухой стене: едет по её плоскости (проём появится при постановке)
    this.slideTarget = null;
    if (s.kind !== 'opening') {
      const slide = this.slideTargetFromPointer();
      if (slide) {
        this.slideTarget = slide;
        this.ghost.position.set(slide.x, slide.y, slide.z);
        this.ghost.rotation.y = slide.ry;
        this.marker.position.set(slide.socket.x, slide.entry.y + 0.012, slide.socket.z);
        this.lastSnapKind = 'opening';
      }
    }
    // цвет кольца = тип фиксации: проём — зелёный, сосед/верх — синий/янтарь, сетка — приглушён
    this.marker.material.color.setHex(this.lastSnapKind === 'opening' ? 0x7dff8a
      : this.lastSnapKind === 'endpoint' ? 0xff9f43
        : this.lastSnapKind === 'neighbor' ? 0x5ad2ff
          : this.lastSnapKind === 'top' ? 0xffd08a : 0x6f8fa8);
    this.updateSnapDots(this.ghost, this.ghost.rotation.y, this.brushId, this.brushOpts, null);
    this.updateOrbitRings(this.ghost.position, this.brushId);
  }

  /* ---------------------------------------------------------- привязка -- */

  /**
   * Возвращает ближайшую «прилипшую» позицию.
   * Края: двигаемый AABB стыкуется с AABB соседей по X и Z.
   * Высота: к верхней плоскости соседа, если рядом.
   */
  /**
   * Магнетизм торцов: ближайшая точка захвата (торец стены/столб) в радиусе 0.9 м
   * от старта призрака или от его дальнего конца — позиция origin под эту точку.
   */
  findEndpointSnap(localBox, rawX, rawZ, ry, partId, exclude) {
    if (partId !== 'fence' && partId !== 'bld-wall') return null;
    const size = localBox.getSize(new THREE.Vector3());
    const ax = Math.cos(ry);
    const az = -Math.sin(ry);
    let best = null;
    let bestD = 0.9;
    for (const p of this.snapPointsAll()) {
      if (exclude && p.entry === exclude) continue;
      const dOrigin = Math.hypot(rawX - p.x, rawZ - p.z);
      if (dOrigin < bestD) { bestD = dOrigin; best = { x: p.x, z: p.z, px: p.x, pz: p.z }; }
      const cx = p.x - ax * size.x;
      const cz = p.z - az * size.x;
      const dEnd = Math.hypot(rawX - cx, rawZ - cz);
      if (dEnd < bestD) { bestD = dEnd; best = { x: cx, z: cz, px: p.x, pz: p.z }; }
    }
    return best;
  }

  snap(obj, localBox, rawX, rawZ, rawY, ry, { exclude = null, snapY = false, partId = null, partOpts = null, free = false } = {}) {
    // Alt — свободное размещение без сетки и стыков
    if (free) {
      const y = Math.max(0, rawY);
      this.endpointSnap = null;
      obj.position.set(rawX, y, rawZ);
      return { x: rawX, y, z: rawZ, kind: 'free' };
    }
    const box = this.boxAt(localBox, rawX, rawY, rawZ, ry);
    const offMinX = box.min.x - rawX;
    const offMaxX = box.max.x - rawX;
    const offMinZ = box.min.z - rawZ;
    const offMaxZ = box.max.z - rawZ;

    let bx = null;
    let bxd = SNAP_DIST;
    let bz = null;
    let bzd = SNAP_DIST;
    let by = null;
    let byd = SNAP_Y;

    const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);

    for (const e of this.entries) {
      if (e === exclude) continue;
      const b = e.box;

      // стыкуем только модули одного уровня — иначе этаж «прыгал» бы вбок
      // над нижним этажом вместо того, чтобы встать ровно
      const yOverlap = overlap(b.min.y, b.max.y, box.min.y, box.max.y);
      const minH = Math.min(b.max.y - b.min.y, box.max.y - box.min.y);
      const sameLevel = yOverlap > Math.min(0.5, minH * 0.35);

      // стык по X — если модули стоят на одной линии (Z рядом или перекрываются)
      if (sameLevel && b.max.z > box.min.z - 0.6 && b.min.z < box.max.z + 0.6) {
        for (const c of [b.min.x - offMaxX, b.max.x - offMinX]) {
          const d = Math.abs(c - rawX);
          if (d < bxd) { bxd = d; bx = c; }
        }
      }
      // стык по Z — только при реальном перекрытии по X:
      // иначе у торца соседа модуль «дёргался» бы вбок
      if (sameLevel && overlap(b.min.x, b.max.x, box.min.x, box.max.x) > 0.05) {
        for (const c of [b.min.z - offMaxZ, b.max.z - offMinZ]) {
          const d = Math.abs(c - rawZ);
          if (d < bzd) { bzd = d; bz = c; }
        }
      }
      // выравнивание по внешним граням (угол безщели): грань к грани разрешаем,
      // когда модуль не длиннее соседа по этой оси — иначе совпадение граней
      // означало бы наложение, а не стык
      if (sameLevel && box.max.x - box.min.x <= b.max.x - b.min.x + 0.01) {
        for (const c of [b.min.x - offMinX, b.max.x - offMaxX]) {
          const d = Math.abs(c - rawX);
          if (d < bxd) { bxd = d; bx = c; }
        }
      }
      if (sameLevel && box.max.z - box.min.z <= b.max.z - b.min.z + 0.01) {
        for (const c of [b.min.z - offMinZ, b.max.z - offMaxZ]) {
          const d = Math.abs(c - rawZ);
          if (d < bzd) { bzd = d; bz = c; }
        }
      }
      // постановка на верхнюю плоскость — только рядом по XZ
      if (snapY
        && b.max.x > box.min.x - 1.0 && b.min.x < box.max.x + 1.0
        && b.max.z > box.min.z - 1.0 && b.min.z < box.max.z + 1.0) {
        const d = Math.abs(b.max.y - rawY);
        if (d < byd) { byd = d; by = b.max.y; }
      }
    }

    let x = bx !== null ? bx : Math.round(rawX / GRID) * GRID;
    let z = bz !== null ? bz : Math.round(rawZ / GRID) * GRID;
    let y = by !== null ? by : Math.round(rawY / LEVEL_STEP) * LEVEL_STEP;
    if (y < 0) y = 0;

    obj.position.set(x, y, z);

    // окно/дверь притягиваются точно в проём (имеет приоритет над сеткой)
    let kind = by !== null ? 'top' : (bx !== null || bz !== null ? 'neighbor' : 'grid');
    this.endpointSnap = null;
    if (partId && this.snapToOpening(obj, x, y, z, ry, partId, partOpts, exclude)) {
      x = obj.position.x; y = obj.position.y; z = obj.position.z;
      kind = 'opening';
    } else if (partId) {
      // магнетизм торцов: старт или дальний конец призрака садится точно в точку захвата
      const ep = this.findEndpointSnap(localBox, rawX, rawZ, ry, partId, exclude);
      if (ep) {
        x = ep.x; z = ep.z;
        obj.position.set(x, y, z);
        kind = 'endpoint';
        this.endpointSnap = { x: ep.px, z: ep.pz };
      }
    }

    return { x, y, z, kind };
  }

  /**
   * Привязывает объект (или призрак) к проёму стены, если он рядом.
   * Окно/дверь «встают» ровно в проём по центру и по высоте.
   * @returns {boolean} true — если притянуло
   */
  snapToOpening(obj, x, y, z, ry, id, opts, exclude) {
    if (!this.hooks || !id) return false;
    const mine = this.hooks(id, opts);
    if (!mine || !mine.plugs.length) return false;

    const m = new THREE.Matrix4().makeRotationY(ry);
    m.setPosition(x, y, z);

    let best = null;
    let bestD = HOOK_DIST;
    for (const plug of mine.plugs) {
      const plugWorld = new THREE.Vector3(plug.x, plug.y, plug.z).applyMatrix4(m);
      for (const e of this.entries) {
        if (e === exclude) continue;
        const theirs = this.hooks(e.part, e.opts);
        if (!theirs || !theirs.sockets.length) continue;
        const em = new THREE.Matrix4().makeRotationY(e.ry);
        em.setPosition(e.x, e.y, e.z);
        for (const s of theirs.sockets) {
          if (s.kind !== plug.kind) continue;
          if (plug.w > s.w + 0.01 || plug.h > s.h + 0.01) continue;
          const sw = new THREE.Vector3(s.x, s.y, s.z).applyMatrix4(em);
          const d = plugWorld.distanceTo(sw);
          if (d < bestD) { bestD = d; best = { sw, s, e, plugWorld }; }
        }
      }
    }
    if (!best) return false;
    // вставка встаёт ровно в розетку: центр в центр, по высоте на место
    const dx = best.sw.x - best.plugWorld.x;
    const dy = best.sw.y - best.plugWorld.y;
    const dz = best.sw.z - best.plugWorld.z;
    obj.position.set(x + dx, y + dy, z + dz);
    return true;
  }

  /* ------------------------------------------- точки фиксации -- */

  clearSnapDots() {
    for (const dot of this.snapDotPool) dot.visible = false;
  }

  /** Сбросить все активные drag-линии и превью (очистка сцены, смена кисти): заливки в полёте отмирают по fillToken. */
  cancelPreviews() {
    this.rectDrag = null;
    this.pendingRectFill = null;
    this.polyDrag = null;
    this.pendingPolyFill = null;
    this.spanRun = null;
    this.pendingSpanCommit = null;
    this.fillToken++;
    this.hideRectPreview();
    this.hidePolyPreview();
    this.clearSnapDots();
    if (this.orbitPool) for (const m of this.orbitPool) m.visible = false;
    this.endpointSnap = null;
    this.marker.visible = false;
    this.resetGhostScale();
    if (this.onRectPreview) this.onRectPreview(null);
    if (this.onPolyPreview) this.onPolyPreview(null);
  }

  /**
   * Показать штекеры призрака/модуля и близкие розетки соседей.
   * Пара plug↔socket в пределах HOOK_DIST подсвечена зелёным крупно.
   */
  updateSnapDots(obj, ry, partId, partOpts, exclude = null) {
    this.clearSnapDots();
    if (!this.hooks || !partId || !obj) return;
    const mine = this.hooks(partId, partOpts);
    if (!mine || !mine.plugs || !mine.plugs.length) return;
    const m = new THREE.Matrix4().makeRotationY(ry);
    m.setPosition(obj.position.x, obj.position.y, obj.position.z);
    const plugs = mine.plugs.map((p) => ({
      p, w: new THREE.Vector3(p.x, p.y, p.z).applyMatrix4(m),
    }));

    let best = null;
    let bestD = HOOK_DIST;
    const sockets = [];
    for (const e of this.entries) {
      if (e === exclude) continue;
      const theirs = this.hooks(e.part, e.opts);
      if (!theirs || !theirs.sockets || !theirs.sockets.length) continue;
      const em = new THREE.Matrix4().makeRotationY(e.ry);
      em.setPosition(e.x, e.y, e.z);
      for (const s of theirs.sockets) {
        const w = new THREE.Vector3(s.x, s.y, s.z).applyMatrix4(em);
        let nd = Infinity;
        for (const plug of plugs) {
          const d = w.distanceTo(plug.w);
          if (d < nd) nd = d;
          if (s.kind === plug.p.kind && plug.p.w <= s.w + 0.01 && plug.p.h <= s.h + 0.01 && d < bestD) {
            bestD = d;
            best = { plug, socketW: w };
          }
        }
        sockets.push({ w, nd });
      }
    }

    let i = 0;
    const put = (pos, color, scale) => {
      if (i >= this.snapDotPool.length) return;
      const dot = this.snapDotPool[i++];
      dot.position.copy(pos);
      dot.material.color.setHex(color);
      dot.scale.setScalar(scale);
      dot.visible = true;
    };
    for (const plug of plugs) {
      const hot = best && best.plug === plug;
      put(plug.w, hot ? 0x7dff8a : 0xffd08a, hot ? 1.7 : 1);
    }
    const near = sockets.filter((s) => s.nd < 2.0).sort((a, b) => a.nd - b.nd);
    for (const s of near) {
      const hot = best && best.socketW === s.w;
      put(s.w, hot ? 0x7dff8a : 0x5ad2ff, hot ? 1.7 : 0.85);
    }
  }

  /**
   * Слайд вставки (окно/дверь/рольставни) по глухой стене: луч через курсор бьёт
   * в стену без проёма — позиция вставки скользит вдоль неё с клампом по краям.
   * На постановке стена перестраивается с проёмом в этой точке (см. place()).
   */
  slideTargetFromPointer() {
    const inserts = ['bld-window', 'bld-door', 'bld-shutter'];
    if (!inserts.includes(this.brushId) || !this.lastPointer) return null;
    const io = this.brushOpts || {};
    const insW = io.width || 1;
    const insH = io.height || 1.5;
    this.raycaster.setFromCamera(this.ndc(this.lastPointer), this.camera);
    const hits = this.raycaster.intersectObjects(this.group.children, true);
    for (const h of hits) {
      let o = h.object;
      while (o.parent && o.parent !== this.group) o = o.parent;
      if (o.parent !== this.group) continue;
      const entry = this.entries.find((en) => en.group === o);
      if (!entry || entry.part !== 'bld-wall') return null;
      const variant = entry.opts && entry.opts.variant;
      if (variant === 'window' || variant === 'door') return null;   // там уже проём — работает обычный снап
      const size = entry.localBox.getSize(new THREE.Vector3());
      const W = (entry.opts && entry.opts.width) || size.x;
      if (insW > W - 0.24) return null;
      const ow = Math.min(insW, W - 0.24);
      const dirv = new THREE.Vector3(Math.cos(entry.ry), 0, -Math.sin(entry.ry));
      const norm = new THREE.Vector3(Math.sin(entry.ry), 0, Math.cos(entry.ry));
      const rel = h.point.clone().sub(new THREE.Vector3(entry.x, entry.y, entry.z));
      const along = rel.dot(dirv);
      const center = Math.max(ow / 2 + 0.12, Math.min(W - ow / 2 - 0.12, along));
      // сторону определяем по положению камеры относительно плоскости стены (не переворачивается при попадании в торец/цоколь)
      const camRel = this.camera.position.clone().sub(new THREE.Vector3(entry.x, entry.y, entry.z));
      const front = camRel.dot(norm) >= 0;
      const sill = this.brushId === 'bld-window' ? ((entry.opts && entry.opts.openSill) ?? 0.9) : 0;
      const socket = new THREE.Vector3(entry.x, entry.y, entry.z)
        .addScaledVector(dirv, center).add(new THREE.Vector3(0, sill + insH / 2, 0));
      const plugY = this.brushId === 'bld-window' ? 0 : insH / 2;
      return {
        entry,
        offsetX: center,
        ry: front ? entry.ry : entry.ry + Math.PI,
        x: socket.x, y: socket.y - plugY, z: socket.z,
        socket: { x: socket.x, y: socket.y, z: socket.z },
      };
    }
    return null;
  }

  /** Мировая точка розетки-проёма стены (после перестройки под вставку). */
  socketWorldFor(entry) {
    if (!this.hooks) return null;
    const h = this.hooks(entry.part, entry.opts);
    if (!h || !h.sockets || !h.sockets.length) return null;
    const s = h.sockets[0];
    const m = new THREE.Matrix4().makeRotationY(entry.ry);
    m.setPosition(entry.x, entry.y, entry.z);
    return new THREE.Vector3(s.x, s.y, s.z).applyMatrix4(m);
  }

  /** Перестроить глухую стену с проёмом под вставку точно в точке offsetX (от левого торца). */
  async rebuildWallWithOpening(entry, offsetX) {
    const io = this.brushOpts || {};
    const W = (entry.opts && entry.opts.width) || entry.localBox.getSize(new THREE.Vector3()).x;
    entry.opts = { ...(entry.opts || {}) };
    if (this.brushId === 'bld-window') {
      entry.opts.variant = 'window';
      entry.opts.openW = io.width || 1.6;
      entry.opts.openH = io.height || 1.5;
    } else {
      entry.opts.variant = 'door';
      entry.opts.doorW = io.width || (this.brushId === 'bld-shutter' ? 2.4 : 1);
      entry.opts.doorH = io.height || (this.brushId === 'bld-shutter' ? 2.4 : 2.2);
    }
    entry.opts.openX = offsetX - W / 2;
    await this.rebuildEntry(entry, { force: true });
  }

  /**
   * Перекрывает ли footprint (AABB) уже поставленные модули (касание граней — не перекрытие).
   * filter: какие записи учитывать — для заливок пола стены не мешают (их AABB у диагоналей
   * раздут и ошибочно «съедал» плиты у наклонных стен), блокируют только полы/кровли.
   */
  footprintOverlaps(box, filter = null, { planar = false } = {}) {
    for (const e of this.entries) {
      if (filter && !filter(e)) continue;
      const b = e.box;
      const ox = Math.min(box.max.x, b.max.x) - Math.max(box.min.x, b.min.x);
      const oz = Math.min(box.max.z, b.max.z) - Math.max(box.min.z, b.min.z);
      // planar: у полов/кровель плиты лежат на одном уровне, по Y сравнивать нельзя
      const oy = planar ? 1 : Math.min(box.max.y, b.max.y) - Math.max(box.min.y, b.min.y);
      if (ox > 0.02 && oy > 0.02 && oz > 0.02) return true;
    }
    return false;
  }

  /** Записи, которые блокируют заливку пола/потолка/кровли: такие же горизонтальные плиты. */
  isSlabEntry(e) {
    return e.part === 'bld-floor' || e.part === 'bld-roof' || e.part === 'bld-gable-roof' || e.part === 'bld-ceiling';
  }

  /** Горизонтальные плиты с поддержкой авто-проёмов под лестницу/лифт и полигональной заливки. */
  isHorizontalSlabPart(id) {
    return id === 'bld-floor' || id === 'bld-roof' || id === 'bld-ceiling';
  }

  /** Мировая высота плоскости плиты: у bld-ceiling origin на полу, а сама плита на высоте height. */
  slabLevelY(e) {
    return e.part === 'bld-ceiling' ? e.y + ((e.opts && e.opts.height) ?? 3.0) : e.y;
  }

  /**
   * Пересечение двух повёрнутых прямоугольников на плане (SAT). Нужен для заливок:
   * клетки повёрнуты вместе с сеткой, и их оси-выровненные AABB у диагональных стен
   * перекрываются, хотя сами клетки лишь касаются рёбрами (из-за этого плиты «съедались»).
   */
  obbOverlap2D(ax, az, aw, ad, ary, bx, bz, bw, bd, bry) {
    const EPS = 0.02;
    // локальные оси поворота вокруг Y: X → (cos r, −sin r), Z → (sin r, cos r)
    const axesOf = (r) => [[Math.cos(r), -Math.sin(r)], [Math.sin(r), Math.cos(r)]];
    const rectOf = (cx, cz, w, d, r) => ({ c: [cx, cz], axes: axesOf(r), hw: w / 2, hd: d / 2 });
    const A = rectOf(ax, az, aw, ad, ary);
    const B = rectOf(bx, bz, bw, bd, bry);
    const dirs = [...A.axes, ...B.axes];
    for (const dir of dirs) {
      const proj = (R) => {
        const center = R.c[0] * dir[0] + R.c[1] * dir[1];
        const radius = R.hw * Math.abs(R.axes[0][0] * dir[0] + R.axes[0][1] * dir[1])
          + R.hd * Math.abs(R.axes[1][0] * dir[0] + R.axes[1][1] * dir[1]);
        return { min: center - radius, max: center + radius };
      };
      const pa = proj(A);
      const pb = proj(B);
      if (Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min) <= EPS) return false;
    }
    return true;
  }

  /**
   * Перекрывает ли номинальный прямоугольник клетки (центр cx,cz; размер w×d; поворот ry)
   * уже поставленные плиты. У плит origin — угол, поэтому берём номинальные width/depth
   * (обрезанная геометрия имела бы меньший AABB и смещённый угол → ложные перекрытия).
   */
  slabFootprintOverlaps(cx, cz, w, d, ry, levelY = null) {
    for (const e of this.entries) {
      if (!this.isSlabEntry(e)) continue;
      // блокируют только плиты того же уровня (пол на 0 и потолок на 3м друг другу не мешают)
      if (levelY !== null && Math.abs(this.slabLevelY(e) - levelY) > 0.3) continue;
      const ew = (e.opts && e.opts.width) || 3;
      const ed = (e.opts && e.opts.depth) || 3;
      const c = Math.cos(e.ry);
      const s = Math.sin(e.ry);
      const ex = e.x + (ew / 2) * c + (ed / 2) * s;
      const ez = e.z - (ew / 2) * s + (ed / 2) * c;
      if (this.obbOverlap2D(cx, cz, w, d, ry, ex, ez, ew, ed, e.ry)) return true;
    }
    return false;
  }

  /** Протяжка: пока зажата ЛКМ и призрак ушёл на свободное место — ставим следующий модуль цепочки. */
  tryChainPlace() {
    // только после canvas-pointerdown (не при drag из трея) и никогда для пролётных партий:
    // забор/стена растягиваются линией, а не клонируются цепочкой
    if (!this.chainActive || this.brushId === 'fence' || this.brushId === 'bld-wall') return;
    if (!this.ghost || !this.brushId || this.busy) return;
    const box = this.boxAt(this.ghostLocalBox,
      this.ghost.position.x, this.ghost.position.y, this.ghost.position.z, this.ghost.rotation.y);
    if (this.footprintOverlaps(box)) return;
    this.place(false);
  }

  /** Крыша/кровля садится на уровень стен автоматически, а не на пол. */
  isRoofPart(id) {
    return id === 'bld-roof' || id === 'bld-gable-roof';
  }

  /** Лестница/лифт: при постановке прорезают проём в перекрытии над собой. */
  isVerticalPart(id) {
    return id === 'bld-stair' || id === 'bld-elevator';
  }

  /** Локальная точка модуля (lx,lz) → мир с учётом поворота origin-угла. */
  localToWorld(entry, lx, lz) {
    const c = Math.cos(entry.ry);
    const s = Math.sin(entry.ry);
    return { x: entry.x + lx * c + lz * s, z: entry.z - lx * s + lz * c };
  }

  /** Точные 4 мировых угла «прохода» лестницы/шахты (с учётом её поворота и габарита по голове). */
  passCornersForVertical(entry) {
    const o = entry.opts || {};
    let pass;
    if (entry.part === 'bld-elevator') {
      // небольшой зазор 0.02м вокруг шахты, чтобы плита не дралась со стенками (без z-fighting)
      const pad = 0.02;
      pass = { x0: -pad, z0: -pad, x1: (o.width || 1.6) + pad, z1: (o.depth || 1.6) + pad };
    } else {
      const H = o.storey || 3;
      const steps = Math.max(2, Math.round(o.steps || 16));
      const run = steps * (o.treadDepth || 0.27);
      const ld = o.landing ? Math.max(0.6, o.landingDepth ?? 1.1) : 0;
      const len = Math.max(0.8, o.holeD || 2.4);
      // гарантируем проход по высоте минимум ~2.15 м от ступени до низа плиты перекрытия
      const headroomX = run * Math.max(0, 1 - 2.15 / Math.max(2.2, H));
      const x1 = o.landing ? run + ld : run;
      const x0 = Math.max(0, Math.min(run - len, headroomX));
      const wid = Math.max((o.width || 1.0) + 0.08, o.holeW || 1.2);
      pass = { x0, x1, z0: -wid / 2, z1: wid / 2 };
    }
    return [
      this.localToWorld(entry, pass.x0, pass.z0),
      this.localToWorld(entry, pass.x1, pass.z0),
      this.localToWorld(entry, pass.x1, pass.z1),
      this.localToWorld(entry, pass.x0, pass.z1),
    ];
  }

  /** Мировой AABB «прохода» лестницы/шахты (для быстрой отсечки по границам плиты). */
  passRectForVertical(entry) {
    const corners = this.passCornersForVertical(entry);
    return {
      minX: Math.min(...corners.map((c) => c.x)),
      maxX: Math.max(...corners.map((c) => c.x)),
      minZ: Math.min(...corners.map((c) => c.z)),
      maxZ: Math.max(...corners.map((c) => c.z)),
    };
  }

  /**
   * Авто-проёмы одной плиты (пол, потолок, кровля): ПРОХОДЫ всех лестниц/шахт, чей верх
   * совпадает с плоскостью плиты (slabLevelY ≈ верх вертикали) и пересекает её.
   * Поддерживает произвольный угол поворота лестницы/шахты (полигональные отверстия).
   */
  autoHolesForSlab(e) {
    const o = e.opts || {};
    const w = o.width || 3;
    const d = o.depth || 3;
    const slabY = this.slabLevelY(e);
    const clipped = Array.isArray(o.clip) && o.clip.length >= 3
      ? o.clip.map(([x, z]) => ({ x, z })) : null;
    const rects = [];
    const seen = new Set();
    for (const v of this.entries) {
      if (!this.isVerticalPart(v.part)) continue;
      const topY = v.y + ((v.opts && v.opts.storey) || 3);
      if (Math.abs(slabY - topY) > 0.45) continue;                  // только плита этого уровня
      const corners = this.passCornersForVertical(v);
      const pr = {
        minX: Math.min(...corners.map((c) => c.x)),
        maxX: Math.max(...corners.map((c) => c.x)),
        minZ: Math.min(...corners.map((c) => c.z)),
        maxZ: Math.max(...corners.map((c) => c.z)),
      };
      const b = e.box;
      const ox = Math.min(pr.maxX, b.max.x) - Math.max(pr.minX, b.min.x);
      const oz = Math.min(pr.maxZ, b.max.z) - Math.max(pr.minZ, b.min.z);
      if (ox < 0.15 || oz < 0.15) continue;                         // вертикаль не под этой плитой
      // мир → локальные оси плиты
      const rc = Math.cos(e.ry);
      const rs = Math.sin(e.ry);
      const toLocal = (wx, wz) => {
        const dx = wx - e.x;
        const dz = wz - e.z;
        return { x: dx * rc - dz * rs, z: dx * rs + dz * rc };
      };
      const lc = corners.map((c) => toLocal(c.x, c.z));
      const hx0 = Math.max(0, Math.min(...lc.map((c) => c.x)));
      const hx1 = Math.min(w, Math.max(...lc.map((c) => c.x)));
      const hz0 = Math.max(0, Math.min(...lc.map((c) => c.z)));
      const hz1 = Math.min(d, Math.max(...lc.map((c) => c.z)));
      if (hx1 - hx0 < 0.15 || hz1 - hz0 < 0.15) continue;           // касание краем — не проём
      // Если вертикаль повёрнута не кратно 90° относительно плиты — передаём точный полигон
      const relAngle = Math.abs(Math.sin(2 * (v.ry - e.ry)));
      const rotated = relAngle > 0.03;
      const poly = rotated ? lc.map((c) => [+c.x.toFixed(3), +c.z.toFixed(3)]) : null;
      const rect = {
        x: +hx0.toFixed(3), z: +hz0.toFixed(3),
        w: +((hx1 - hx0)).toFixed(3), d: +((hz1 - hz0)).toFixed(3),
        kind: v.part === 'bld-elevator' ? 'elevator' : 'stair',
      };
      if (poly) rect.poly = poly;
      // у клипованной плиты отверстие должно лежать внутри её контура (проверяем углы и центр)
      if (clipped) {
        const checkPts = poly
          ? poly.map(([px, pz]) => ({ x: px, z: pz }))
          : [{ x: rect.x + rect.w / 2, z: rect.z + rect.d / 2 }];
        const anyIn = checkPts.some((pt) => pointInPolygon(clipped, pt.x, pt.z));
        if (!anyIn) continue;
        // если углы проёма вышли за наклонную стену, слегка сдвигаем их внутрь контура к центру
        if (!poly) {
          const cx = rect.x + rect.w / 2;
          const cz = rect.z + rect.d / 2;
          const rPts = [
            [rect.x, rect.z], [rect.x + rect.w, rect.z],
            [rect.x + rect.w, rect.z + rect.d], [rect.x, rect.z + rect.d],
          ];
          if (!rPts.every(([px, pz]) => pointInPolygon(clipped, px, pz))) {
            rect.poly = rPts.map(([px, pz]) => {
              let ax = px, az = pz;
              for (let s = 0; s < 6 && !pointInPolygon(clipped, ax, az); s++) {
                ax = ax * 0.75 + cx * 0.25;
                az = az * 0.75 + cz * 0.25;
              }
              return [+ax.toFixed(3), +az.toFixed(3)];
            });
          }
        }
      }
      const key = [rect.x, rect.z, rect.w, rect.d].map((n) => Math.round(n * 50)).join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      rects.push(rect);
    }
    rects.sort((a, b2) => (a.x - b2.x) || (a.z - b2.z));
    return rects;
  }

  /**
   * Привести проёмы плиты в соответствие с вертикалями под ней: пересчитать holesAuto,
   * обновить легаси-поля (hole/holeX… и clipHoles для инспекторов/сохранения) и перестроить
   * геометрию, если что-то изменилось. Ручной проём (holeAuto=false) без вертикалей не трогаем.
   * @returns {Promise<boolean>} true — плита была перестроена
   */
  async syncSlabOpenings(e) {
    if (!this.isHorizontalSlabPart(e.part)) return false;
    const desired = this.autoHolesForSlab(e);
    const cur = (e.opts && Array.isArray(e.opts.holesAuto)) ? e.opts.holesAuto : [];
    const prevAuto = !!(e.opts && e.opts.holeAuto);
    const same = desired.length === cur.length && desired.every((r, i) => {
      const c = cur[i];
      return c && Math.abs(c.x - r.x) < 0.01 && Math.abs(c.z - r.z) < 0.01
        && Math.abs(c.w - r.w) < 0.01 && Math.abs(c.d - r.d) < 0.01 && c.kind === r.kind
        && Boolean(c.poly) === Boolean(r.poly);
    });
    if (same && prevAuto === !!desired.length) return false;
    const manual = !!(e.opts && e.opts.hole && e.opts.hole !== 'none' && !prevAuto);
    const pathOf = (r) => (r.poly || [[r.x, r.z], [r.x + r.w, r.z], [r.x + r.w, r.z + r.d], [r.x, r.z + r.d]]);
    const nextOpts = {
      ...e.opts,
      holesAuto: desired.length ? desired : null,
      holeAuto: !!desired.length,
      clipHoles: desired.length ? desired.map(pathOf) : null,
    };
    if (!manual) {
      // легаси-поля = первый авто-проём (розетки hooks, старые сохранённые сцены)
      nextOpts.hole = desired.length ? desired[0].kind : 'none';
      if (desired.length) {
        nextOpts.holeX = desired[0].x;
        nextOpts.holeZ = desired[0].z;
        nextOpts.holeW = desired[0].w;
        nextOpts.holeD = desired[0].d;
      }
    }
    e.opts = nextOpts;
    await this.rebuildEntry(e, { force: true });
    return true;
  }

  /** Пересчитать проёмы на всех плитах перекрытия/потолка/кровли. */
  async syncAllSlabOpenings() {
    for (const e of [...this.entries]) {
      if (this.isHorizontalSlabPart(e.part)) await this.syncSlabOpenings(e);
    }
  }

  /**
   * Обновить проёмы после постановки/перемещения модуля: лестница/шахта или плита —
   * пересчитываем проёмы всех плит от всех вертикалей (порядок постановки не важен,
   * несколько вертикалей над одной плитой не затирают друг друга).
   */
  async refreshOpeningsFor(entry) {
    if (!entry) return;
    if (this.isVerticalPart(entry.part) || this.isHorizontalSlabPart(entry.part)) {
      await this.syncAllSlabOpenings();
    }
  }

  /** Снять авто-проёмы с перекрытий, над которыми больше нет лестницы/шахты (оставлены ручные). */
  async clearStaleOpenings() {
    await this.syncAllSlabOpenings();
  }

  /** Совместимость: прорезать проём(ы) под вертикалью = пересчёт всех плит. */
  async cutCeilingOpening(entry) {
    if (this.isVerticalPart(entry.part)) await this.syncAllSlabOpenings();
  }

  /** Отложенный пересчёт проёмов (после перестройки лестницы/шахты правкой параметров). */
  scheduleOpeningsRefresh() {
    if (this._openingsTimer) return;
    this._openingsTimer = setTimeout(() => {
      this._openingsTimer = 0;
      this.refreshOpeningsFor({ part: 'bld-stair' }).catch((err) => console.error('openings', err));
    }, 80);
  }

  resetGhostScale() {
    if (this.ghost) this.ghost.scale.set(1, 1, 1);
  }

  hideRectPreview() {
    if (this.rectPreview) this.rectPreview.visible = false;
  }

  /** Превью прямоугольника заливки: плоскость + растянутый призрак + маркер в дальнем углу. */
  updateRectPreview(e) {
    const run = this.rectDrag;
    if (!run || !this.ghost) return;
    const p = this.groundPoint(e);
    if (!p) return;
    let ex = Math.round(p.x / GRID) * GRID;
    let ez = Math.round(p.z / GRID) * GRID;
    for (const en of this.entries) {   // конец садится на существующие грани в радиусе 0.7 м
      for (const cand of [en.box.min.x, en.box.max.x]) if (Math.abs(cand - ex) < 0.7) ex = cand;
      for (const cand of [en.box.min.z, en.box.max.z]) if (Math.abs(cand - ez) < 0.7) ez = cand;
    }
    run.endX = ex;
    run.endZ = ez;
    run.x0 = Math.min(run.startX, ex);
    run.x1 = Math.max(run.startX, ex);
    run.z0 = Math.min(run.startZ, ez);
    run.z1 = Math.max(run.startZ, ez);
    run.w = run.x1 - run.x0;
    run.d = run.z1 - run.z0;
    run.nx = Math.max(1, Math.round(run.w / run.tileW));
    run.nz = Math.max(1, Math.round(run.d / run.tileD));
    run.pieceW = run.w / run.nx;
    run.pieceD = run.d / run.nz;
    if (run.partId === 'bld-gable-roof') {
      // один модуль на весь прямоугольник; конёк — вдоль длинной стороны
      run.nx = 1;
      run.nz = 1;
      if (run.d > run.w) { run.cellRy = Math.PI / 2; run.pieceW = run.d; run.pieceD = run.w; }
      else { run.cellRy = 0; run.pieceW = run.w; run.pieceD = run.d; }
    }
    run.moved = run.w >= 1.0 && run.d >= 1.0;
    this.rectPreview.position.set((run.x0 + run.x1) / 2, run.startY + 0.03, (run.z0 + run.z1) / 2);
    this.rectPreview.scale.set(Math.max(run.w, 0.1), 1, Math.max(run.d, 0.1));
    this.rectPreview.visible = true;
    this.ghost.position.set(run.startX, run.startY, run.startZ);
    this.ghost.rotation.y = 0;
    this.ghost.scale.set(Math.max(run.w, GRID) / run.tileW, 1, Math.max(run.d, GRID) / run.tileD);
    this.marker.position.set(ex, run.startY + 0.012, ez);
    this.marker.material.color.setHex(run.moved ? 0x7dff8a : 0x6f8fa8);
    this.marker.visible = true;
    if (this.onRectPreview) {
      this.onRectPreview({ partId: run.partId, w: run.w, d: run.d, nx: run.nx, nz: run.nz, placed: 0, skipped: 0, done: false });
    }
  }

  /** Залить прямоугольник одной цельной плоской плитой (без нарезки в «шахматку» и швов). */
  async fillRect(run) {
    if (this.busy) { this.pendingRectFill = run; return; }
    this.busy = true;
    const token = this.fillToken;
    let placed = 0;
    let skipped = 0;
    try {
      const isGable = run.partId === 'bld-gable-roof';
      const isSingle = isGable || this.isHorizontalSlabPart(run.partId);
      const nx = isSingle ? 1 : run.nx;
      const nz = isSingle ? 1 : run.nz;
      const pieceW = isGable ? run.pieceW : (isSingle ? run.w : run.pieceW);
      const pieceD = isGable ? run.pieceD : (isSingle ? run.d : run.pieceD);
      const bw = isGable ? run.w : pieceW;
      const bd = isGable ? run.d : pieceD;
      const baseOpts = run.slabOpts || this.brushOpts || {};
      const checkY = run.partId === 'bld-ceiling'
        ? run.startY + (baseOpts.height ?? this.storeyHeight ?? 3.0)
        : run.startY;
      for (let ix = 0; ix < nx; ix++) {
        for (let iz = 0; iz < nz; iz++) {
          if (token !== this.fillToken) break;   // сцену очистили/сменили кисть посреди заливки
          const px = run.x0 + pieceW * ix;
          const pz = run.z0 + pieceD * iz;
          const cellRy = run.cellRy || 0;
          const ccx = px + (bw / 2) * Math.cos(cellRy) + (bd / 2) * Math.sin(cellRy);
          const ccz = pz - (bw / 2) * Math.sin(cellRy) + (bd / 2) * Math.cos(cellRy);
          if (this.slabFootprintOverlaps(ccx, ccz, bw, bd, cellRy, checkY)) { skipped++; continue; }
          const opts = { ...baseOpts, width: pieceW, depth: pieceD };
          const entry = await this.addModule(run.partId, px, run.startY, pz, cellRy, opts);
          if (entry) { placed++; this.chainPlaced = true; }
        }
      }
    } catch (err) {
      console.error('rect fill', err);
    } finally {
      this.busy = false;
      if (this.onRectPreview) {
        this.onRectPreview({ partId: run.partId, w: run.w, d: run.d, nx: 1, nz: 1, placed, skipped, done: true });
      }
      const pf = this.pendingRectFill;
      this.pendingRectFill = null;
      if (pf) {
        this.fillRect(pf);
      } else {
        // заливка перекрытия/потолка/кровли тоже режет проёмы под стоящими лестницами/шахтами
        if (placed && this.isHorizontalSlabPart(run.partId)) {
          await this.refreshOpeningsFor({ part: run.partId });
        }
        if (this.chainPre !== null) {
          if (this.chainPlaced) this._commit(this.chainPre);
          this.chainPre = null;
          this.chainPlaced = false;
        }
      }
    }
  }

  /** Завершить/отменить прямоугольник без заливки (коммит уже поставленных сегментов — если были). */
  async finishRectRun() {
    if (!this.rectDrag) return;
    this.rectDrag = null;
    this.hideRectPreview();
    this.resetGhostScale();
    const t0 = Date.now();
    while (this.busy && Date.now() - t0 < 3000) {
      await new Promise((r) => setTimeout(r, 10));
    }
    if (this.pendingRectFill) {
      const pf = this.pendingRectFill;
      this.pendingRectFill = null;
      await this.fillRect(pf);
    }
    if (this.onRectPreview) this.onRectPreview(null);
    this.updateGhost();
  }

  hidePolyPreview() {
    if (this.polyPreview) this.polyPreview.visible = false;
  }

  /** Точка полигона: садится на углы/линии стен (0.7м/0.35м), иначе — сетка 0.5м. */
  snapPolygonPoint(p) {
    let best = null;
    let bestD = 0.7;
    const consider = (x, z) => {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < bestD) { bestD = d; best = { x, z }; }
    };
    for (const e of this.entries) {
      if (e.part === 'bld-wall') {
        const size = e.localBox.getSize(new THREE.Vector3());
        const ax = Math.cos(e.ry);
        const az = -Math.sin(e.ry);
        consider(e.x, e.z);
        consider(e.x + ax * size.x, e.z + az * size.x);
        const relx = p.x - e.x;
        const relz = p.z - e.z;
        const t = Math.max(0, Math.min(size.x, relx * ax + relz * az));
        const px = e.x + ax * t;
        const pz = e.z + az * t;
        if (Math.hypot(px - p.x, pz - p.z) < 0.35) consider(px, pz);
      } else {
        for (const cx of [e.box.min.x, e.box.max.x]) {
          for (const cz of [e.box.min.z, e.box.max.z]) consider(cx, cz);
        }
      }
    }
    if (best) return best;
    return { x: Math.round(p.x / GRID) * GRID, z: Math.round(p.z / GRID) * GRID };
  }

  updatePolyPreview(e) {
    const run = this.polyDrag;
    if (!run) return;
    const p = this.groundPoint(e);
    if (!p) return;
    const sp = this.snapPolygonPointFromEvent(e, p);
    run.cursor = sp;
    const last = run.points[run.points.length - 1];
    const previewPts = Math.hypot(sp.x - last.x, sp.z - last.z) > 0.01
      ? [...run.points, { x: sp.x, y: run.startY, z: sp.z }] : run.points;
    if (previewPts.length >= 2) {
      const a = previewPts[0];
      const b = previewPts[1];
      if (Math.hypot(b.x - a.x, b.z - a.z) > 1e-6) run.ry = Math.atan2(-(b.z - a.z), b.x - a.x);
    }
    if (this.ghost) {
      this.ghost.position.set(sp.x, run.startY, sp.z);
      this.ghost.rotation.y = run.ry || 0;
    }
    const previewY = run.partId === 'bld-ceiling'
      ? run.startY + ((this.brushOpts && this.brushOpts.height) ?? this.storeyHeight)
      : run.startY;
    const first = run.points[0];
    const closing = run.points.length >= 3 && Math.hypot(sp.x - first.x, sp.z - first.z) < 0.9;
    this.marker.position.set(sp.x, previewY + 0.012, sp.z);
    this.marker.material.color.setHex(closing ? 0x7dff8a : 0x5ad2ff);
    this.marker.visible = true;
    if (previewPts.length >= 3) {
      const shape = new THREE.Shape(previewPts.map((pt) => new THREE.Vector2(pt.x, pt.z)));
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(Math.PI / 2);
      this.polyPreview.geometry.dispose();
      this.polyPreview.geometry = geo;
      this.polyPreview.position.y = previewY + 0.03;
      this.polyPreview.visible = true;
    } else {
      this.polyPreview.visible = false;
    }
    if (this.onPolyPreview) this.onPolyPreview({ count: run.points.length, closing });
  }

  /** Залить полигон одной цельной плоской плитой точно по контуру (без сетки швов и перемычек). */
  async fillPolygon(run) {
    if (this.busy) { this.pendingPolyFill = run; return; }
    this.busy = true;
    const token = this.fillToken;
    let placed = 0;
    let skipped = 0;
    let fw = 0;
    let fd = 0;
    try {
      const pts = run.points;
      const p0 = pts[0];
      let ry = run.ry || 0;
      if (pts.length >= 2) {
        const dx = pts[1].x - p0.x;
        const dz = pts[1].z - p0.z;
        if (Math.hypot(dx, dz) > 1e-6) ry = Math.atan2(-dz, dx);
      }
      const ax = Math.cos(ry);
      const az = -Math.sin(ry);
      const vx = Math.sin(ry);
      const vz = Math.cos(ry);
      const uv = pts.map((pt) => {
        const rx = pt.x - p0.x;
        const rz = pt.z - p0.z;
        return [rx * ax + rz * az, rx * vx + rz * vz];
      });
      let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
      for (const [u, v] of uv) {
        umin = Math.min(umin, u); umax = Math.max(umax, u);
        vmin = Math.min(vmin, v); vmax = Math.max(vmax, v);
      }
      fw = umax - umin;
      fd = vmax - vmin;
      const area = polygonArea(uv);
      if (token === this.fillToken && fw >= 0.1 && fd >= 0.1 && area >= 0.05) {
        const partId = run.partId || 'bld-floor';
        const baseOpts = run.slabOpts || this.brushOpts || {};
        const wx0 = p0.x + ax * umin + vx * vmin;
        const wz0 = p0.z + az * umin + vz * vmin;
        const cc = Math.cos(ry);
        const cs = Math.sin(ry);
        const cxm = wx0 + (fw / 2) * cc + (fd / 2) * cs;
        const czm = wz0 - (fw / 2) * cs + (fd / 2) * cc;
        const checkY = partId === 'bld-ceiling'
          ? run.startY + (baseOpts.height ?? this.storeyHeight ?? 3.0)
          : run.startY;
        if (this.slabFootprintOverlaps(cxm, czm, fw, fd, ry, checkY)) {
          skipped++;
        } else {
          const opts = { ...baseOpts, width: +fw.toFixed(4), depth: +fd.toFixed(4) };
          if (partId === 'bld-ceiling' && opts.height == null) opts.height = this.storeyHeight;
          // если контур не равен полному прямоугольнику — сохраняем точный полигон clip
          if (uv.length !== 4 || area < fw * fd * 0.995) {
            opts.clip = uv.map(([u, v]) => [+(u - umin).toFixed(4), +(v - vmin).toFixed(4)]);
          } else {
            opts.clip = null;
          }
          if (run.roomMeta) opts._roomFill = { ...run.roomMeta, partId };
          const entry = await this.addModule(partId, wx0, run.startY, wz0, ry, opts);
          if (entry) { placed++; this.chainPlaced = true; }
        }
      }
    } catch (err) {
      console.error('polygon fill', err);
    } finally {
      this.busy = false;
      if (this.onPolyPreview) this.onPolyPreview({ done: true, placed, skipped, w: fw, d: fd });
      const pf = this.pendingPolyFill;
      this.pendingPolyFill = null;
      if (pf) {
        this.fillPolygon(pf);
      } else {
        if (placed && this.isHorizontalSlabPart(run.partId || 'bld-floor')) {
          await this.refreshOpeningsFor({ part: run.partId || 'bld-floor' });
        }
        if (this.chainPre !== null) {
          if (this.chainPlaced) this._commit(this.chainPre);
          this.chainPre = null;
          this.chainPlaced = false;
        }
      }
    }
  }

  /** Отменить текущий полигон (без заливки); если заливка уже идёт — дождаться и закоммитить её. */
  async finishPolyRun() {
    if (!this.polyDrag) return;
    this.polyDrag = null;
    this.hidePolyPreview();
    this.resetGhostScale();
    const t0 = Date.now();
    while (this.busy && Date.now() - t0 < 3000) {
      await new Promise((r) => setTimeout(r, 10));
    }
    if (this.pendingPolyFill) {
      const pf = this.pendingPolyFill;
      this.pendingPolyFill = null;
      await this.fillPolygon(pf);   // коммит цепочки — в finally fillPolygon
    }
    if (this.chainPre !== null) {
      if (this.chainPlaced) this._commit(this.chainPre);
      this.chainPre = null;
      this.chainPlaced = false;
    }
    if (this.onPolyPreview) this.onPolyPreview(null);
    this.updateGhost();
  }

  /* ------------------------------------------- комнаты (граф стен) -- */

  /** Замкнутые области из отрезков стен ОДНОГО этажа: разрезание, планарный граф, обход граней. */
  buildRoomFaces(levelIndex = this.levelIndex) {
    const baseY = levelIndex * this.storeyHeight;
    const segs = [];
    for (const e of this.entries) {
      if (e.part !== 'bld-wall') continue;
      if (Math.abs(e.y - baseY) > 0.3) continue;   // стены только своего этажа
      const size = e.localBox.getSize(new THREE.Vector3());
      const ax = Math.cos(e.ry);
      const az = -Math.sin(e.ry);
      segs.push({ x1: e.x, z1: e.z, x2: e.x + ax * size.x, z2: e.z + az * size.x });
    }
    if (segs.length < 3) return [];
    // приварить концы сегментов к соседним стенам (стык с зазором до 0.35 м замыкаем)
    for (let i = 0; i < segs.length; i++) {
      const ends = [['x1', 'z1'], ['x2', 'z2']];
      for (const [kx, kz] of ends) {
        let best = null;
        let bestD = 0.35;
        for (let j = 0; j < segs.length; j++) {
          if (j === i) continue;
          const o = segs[j];
          const dx = o.x2 - o.x1;
          const dz = o.z2 - o.z1;
          const len2 = dx * dx + dz * dz;
          if (len2 < 1e-12) continue;
          const t = Math.max(0, Math.min(1, ((segs[i][kx] - o.x1) * dx + (segs[i][kz] - o.z1) * dz) / len2));
          const px = o.x1 + dx * t;
          const pz = o.z1 + dz * t;
          const d = Math.hypot(px - segs[i][kx], pz - segs[i][kz]);
          if (d < bestD) { bestD = d; best = { x: px, z: pz }; }
        }
        if (best) { segs[i][kx] = best.x; segs[i][kz] = best.z; }
      }
    }
    const cross = (ax_, az_, bx_, bz_) => ax_ * bz_ - az_ * bx_;
    const splits = segs.map(() => [0, 1]);
    for (let i = 0; i < segs.length; i++) {
      for (let j = i + 1; j < segs.length; j++) {
        const a = segs[i];
        const b = segs[j];
        const rx = a.x2 - a.x1, rz = a.z2 - a.z1;
        const sx = b.x2 - b.x1, sz = b.z2 - b.z1;
        const denom = cross(rx, rz, sx, sz);
        const qpx = b.x1 - a.x1, qpz = b.z1 - a.z1;
        if (Math.abs(denom) > 1e-9) {
          const t = cross(qpx, qpz, sx, sz) / denom;
          const u = cross(qpx, qpz, rx, rz) / denom;
          if (t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) {
            splits[i].push(Math.max(0, Math.min(1, t)));
            splits[j].push(Math.max(0, Math.min(1, u)));
          }
        } else if (Math.abs(cross(qpx, qpz, rx, rz)) < 1e-9) {
          const addProj = (seg, px, pz, arr) => {
            const dx = seg.x2 - seg.x1, dz = seg.z2 - seg.z1;
            const len2 = dx * dx + dz * dz;
            if (len2 < 1e-12) return;
            const t = ((px - seg.x1) * dx + (pz - seg.z1) * dz) / len2;
            if (t > 1e-9 && t < 1 - 1e-9) arr.push(t);
          };
          addProj(a, b.x1, b.z1, splits[i]); addProj(a, b.x2, b.z2, splits[i]);
          addProj(b, a.x1, a.z1, splits[j]); addProj(b, a.x2, a.z2, splits[j]);
        }
      }
    }
    const nodes = new Map();
    const getNode = (x, z) => {
      const k = Math.round(x * 50) + ',' + Math.round(z * 50);
      if (!nodes.has(k)) nodes.set(k, { id: k, x: Math.round(x * 50) / 50, z: Math.round(z * 50) / 50 });
      return nodes.get(k);
    };
    const edgeSet = new Set();
    const adj = new Map();
    const addEdge = (n1, n2) => {
      if (n1.id === n2.id) return;
      const key = n1.id < n2.id ? n1.id + '|' + n2.id : n2.id + '|' + n1.id;
      if (edgeSet.has(key)) return;
      edgeSet.add(key);
      if (!adj.has(n1.id)) adj.set(n1.id, []);
      if (!adj.has(n2.id)) adj.set(n2.id, []);
      adj.get(n1.id).push(n2.id);
      adj.get(n2.id).push(n1.id);
    };
    segs.forEach((s, i) => {
      const ts = [...new Set(splits[i].map((t) => Math.round(t * 1e6) / 1e6))].sort((x, y) => x - y);
      for (let k = 0; k + 1 < ts.length; k++) {
        if (ts[k + 1] - ts[k] < 1e-9) continue;
        addEdge(
          getNode(s.x1 + (s.x2 - s.x1) * ts[k], s.z1 + (s.z2 - s.z1) * ts[k]),
          getNode(s.x1 + (s.x2 - s.x1) * ts[k + 1], s.z1 + (s.z2 - s.z1) * ts[k + 1]),
        );
      }
    });
    for (const [id, nbrs] of adj) {
      const n = nodes.get(id);
      nbrs.sort((a, b) => {
        const na = nodes.get(a);
        const nb = nodes.get(b);
        return Math.atan2(na.z - n.z, na.x - n.x) - Math.atan2(nb.z - n.z, nb.x - n.x);
      });
    }
    const visited = new Set();
    const faces = [];
    for (const [a0, nbrs] of adj) {
      for (const b0 of nbrs) {
        if (visited.has(a0 + '>' + b0)) continue;
        const verts = [];
        let a = a0;
        let b = b0;
        let guard = 0;
        do {
          visited.add(a + '>' + b);
          verts.push(a);
          const outs = adj.get(b) || [];
          const idx = outs.indexOf(a);
          const nb = outs[(idx - 1 + outs.length) % outs.length];
          a = b; b = nb;
        } while (!(a === a0 && b === b0) && ++guard < 10000);
        verts.push(a);
        // убрать шпоры (висячие сегменты: туда-обратно по одному ребру)
        const stack = [];
        for (const id of verts.slice(0, -1)) {
          if (stack.length >= 2 && stack[stack.length - 2] === id) stack.pop();
          else stack.push(id);
        }
        // убрать коллинеарные вершины на прямых сторонах (лишние узлы от почти-схлопнутых стыков):
        // иначе клиппинг плит пола по такой грани режется неверно
        for (let i = stack.length - 1; i >= 0 && stack.length > 3; i--) {
          const a = nodes.get(stack[(i - 1 + stack.length) % stack.length]);
          const b = nodes.get(stack[i]);
          const c = nodes.get(stack[(i + 1) % stack.length]);
          const crossP = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
          if (Math.abs(crossP) < 1.5e-3) stack.splice(i, 1);
        }
        let area2 = 0;
        for (let i = 0; i < stack.length; i++) {
          const p = nodes.get(stack[i]);
          const q = nodes.get(stack[(i + 1) % stack.length]);
          area2 += p.x * q.z - q.x * p.z;
        }
        const area = area2 / 2;
        if (area > 0.5) {
          faces.push({
            area,
            pts: stack.map((id) => { const n = nodes.get(id); return { x: n.x, z: n.z }; }),
          });
        }
      }
    }
    return faces;
  }

  getRoomFaces() {
    if (this.roomsDirty || !this.roomFacesCache || this.roomFacesLevel !== this.levelIndex) {
      this.roomFacesCache = this.buildRoomFaces(this.levelIndex);
      this.roomFacesLevel = this.levelIndex;
      this.roomsDirty = false;
    }
    return this.roomFacesCache;
  }

  roomAtPoint(x, z) {
    for (const face of this.getRoomFaces()) {
      if (pointInPolygon(face.pts, x, z)) return face;
    }
    return null;
  }

  nextRoomGid() {
    let max = 0;
    for (const e of this.entries) {
      const g = e.opts && e.opts._roomFill && e.opts._roomFill.gid;
      if (typeof g === 'number' && g > max) max = g;
    }
    return max + 1;
  }

  scheduleRoomReconcile() {
    clearTimeout(this._roomTimer);
    this._roomTimer = setTimeout(() => {
      this.reconcileRoomFills().catch((e) => console.error('room reconcile', e));
    }, 500);
  }

  /**
   * Автообновление полов комнат: если геометрия комнаты изменилась (стену сдвинули,
   * добавили перегородку) — её плиты перестраиваются под новый контур.
   * Если комната исчезла (контур разомкнулся) — плиты не трогаем (не деструктивно).
   */
  async reconcileRoomFills() {
    if (this.busy || this.drag) { this.scheduleRoomReconcile(); return; }
    this.roomFacesCache = this.buildRoomFaces(this.levelIndex);
    this.roomFacesLevel = this.levelIndex;
    this.roomsDirty = false;
    const groups = new Map();
    for (const e of this.entries) {
      const m = e.opts && e.opts._roomFill;
      if (!m || !m.face) continue;
      if (!groups.has(m.gid)) groups.set(m.gid, { meta: m, entries: [] });
      groups.get(m.gid).entries.push(e);
    }
    if (!groups.size) return;
    const sameFace = (a, b) => {
      if (a.length !== b.length) return false;
      const setA = new Set(a.map((p) => Math.round(p.x * 50) + ',' + Math.round(p.z * 50)));
      return b.every((p) => setA.has(Math.round(p.x * 50) + ',' + Math.round(p.z * 50)));
    };
    for (const grp of groups.values()) {
      const meta = grp.meta;
      // грани строим под уровень этой комнаты (этаж = levelY / высота этажа)
      const faces = this.buildRoomFaces(Math.round((meta.levelY || 0) / this.storeyHeight));
      const oldPts = meta.face;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const p of oldPts) {
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
        z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
      }
      const samples = [];
      for (let x = x0 + 0.2; x < x1; x += 0.4) {
        for (let z = z0 + 0.2; z < z1; z += 0.4) {
          if (pointInPolygon(oldPts, x, z)) samples.push([x, z]);
        }
      }
      let best = null;
      let bestScore = 0;
      for (const face of faces) {
        let hit = 0;
        for (const [x, z] of samples) if (pointInPolygon(face.pts, x, z)) hit++;
        const score = samples.length ? hit / samples.length : 0;
        if (score > bestScore) { bestScore = score; best = face; }
      }
      if (!best || bestScore < 0.25) continue;
      if (sameFace(best.pts, oldPts)) continue;
      for (const e of [...grp.entries]) {
        if (this.selected === e) this.select(null);
        this.group.remove(e.group);
        e.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
        const idx = this.entries.indexOf(e);
        if (idx >= 0) this.entries.splice(idx, 1);
      }
      const partId = meta.partId || (grp.entries[0] && grp.entries[0].part) || 'bld-floor';
      const newMeta = { ...meta, partId, face: best.pts.map((pt) => ({ x: pt.x, z: pt.z })) };
      const run = {
        partId,
        points: best.pts.map((pt) => ({ x: pt.x, y: meta.levelY, z: pt.z })),
        startY: meta.levelY,
        tileW: meta.tileW,
        tileD: meta.tileD,
        slabOpts: meta.opts,
        roomMeta: newMeta,
        ry: 0,
        cursor: { x: best.pts[0].x, z: best.pts[0].z },
      };
      await this.fillPolygon(run);
    }
  }

  /**
   * Точка полигона по событию: сначала рейкаст по стенам — попадание в стену
   * проецируется на её базовый отрезок (работает в изометрии, где наземная
   * точка уезжает за стену); иначе наземный снап как раньше.
   */
  snapPolygonPointFromEvent(e, p) {
    this.raycaster.setFromCamera(this.ndc(e), this.camera);
    const hits = this.raycaster.intersectObjects(this.group.children, true);
    for (const h of hits) {
      let o = h.object;
      while (o.parent && o.parent !== this.group) o = o.parent;
      if (o.parent !== this.group) continue;
      const entry = this.entries.find((en) => en.group === o);
      if (!entry || entry.part !== 'bld-wall') break;
      const size = entry.localBox.getSize(new THREE.Vector3());
      const ax = Math.cos(entry.ry);
      const az = -Math.sin(entry.ry);
      let along = (h.point.x - entry.x) * ax + (h.point.z - entry.z) * az;
      if (Math.abs(along) < 0.7) along = 0;
      else if (Math.abs(along - size.x) < 0.7) along = size.x;
      along = Math.max(0, Math.min(size.x, along));
      return { x: entry.x + ax * along, z: entry.z + az * along };
    }
    return this.snapPolygonPoint(p);
  }

  /** Ховер комнаты под курсором (кисти пола/потолка/крыши без активного полигона): превью грани + текст в трее. */
  updateRoomHover(e) {
    const p = this.groundPoint(e);
    const face = p ? this.roomAtPoint(p.x, p.z) : null;
    // крыша показывается на верху стен, потолок — на высоте height, пол — на уровне этажа
    const baseY = this.ghost ? this.ghost.position.y : this.level;
    const hoverY = this.isRoofPart(this.brushId)
      ? (p ? (this.roofBaseY(p.x, p.z) ?? this.level) : this.level)
      : (this.brushId === 'bld-ceiling'
        ? baseY + ((this.brushOpts && this.brushOpts.height) ?? this.storeyHeight)
        : baseY);
    if (face !== this.hoverFace) {
      this.hoverFace = face;
      if (face) {
        const shape = new THREE.Shape(face.pts.map((pt) => new THREE.Vector2(pt.x, pt.z)));
        const geo = new THREE.ShapeGeometry(shape);
        geo.rotateX(Math.PI / 2);
        this.polyPreview.geometry.dispose();
        this.polyPreview.geometry = geo;
        this.polyPreview.position.y = hoverY + 0.03;
        this.polyPreview.visible = true;
        if (this.ghost) this.ghost.visible = false;
        if (this.onPolyPreview) this.onPolyPreview({ room: true, area: face.area, count: face.pts.length });
      } else {
        this.hidePolyPreview();
        this.marker.visible = false;
        if (this.onPolyPreview) this.onPolyPreview(null);
      }
    }
    if (face) {
      this.polyPreview.position.y = hoverY + 0.03;
      this.marker.position.set(p.x, hoverY + 0.012, p.z);
      this.marker.material.color.setHex(0x7dff8a);
      this.marker.visible = true;
    } else if (this.ghost) {
      this.ghost.visible = true;
      this.updateGhost();
    }
  }

  /**
   * Конец сегмента пролёта: направление по драгу, но в пределах 20° от оси —
   * прилипает к ортогонали; длина квантуется по сетке 0.5 м; конец в радиусе
   * 0.7 м от существующей точки фиксации (столб/торец стены) садится точно в неё.
   */
  snapSpanEnd(p, from, partId) {
    const dx = p.x - from.x;
    const dz = p.z - from.z;
    const dist = Math.hypot(dx, dz);
    this.endpointSnap = null;
    if (dist < 1e-6) return { x: from.x, z: from.z, ry: 0, len: 0 };
    let ry = Math.atan2(-dz, dx);
    const orthoAxes = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    const diagAxes = [Math.PI / 4, 3 * Math.PI / 4, -Math.PI / 4, -3 * Math.PI / 4];
    const nearestAxis = (list) => {
      let best = null, diff = Infinity;
      for (const a of list) {
        let d = Math.abs(ry - a);
        if (d > Math.PI) d = 2 * Math.PI - d;
        if (d < diff) { diff = d; best = a; }
      }
      return { axis: best, diff };
    };
    const o = nearestAxis(orthoAxes);
    const dg = nearestAxis(diagAxes);
    if (o.diff <= 0.28) ry = o.axis;         // ~16°: ортогональный снап
    else if (dg.diff <= 0.18) ry = dg.axis;  // ~10°: диагональный снап 45° для эркеров и скосов
    const ax = Math.cos(ry);
    const az = -Math.sin(ry);
    const proj = Math.round((dx * ax + dz * az) / GRID) * GRID;
    let len = Math.max(0, proj);
    let x = from.x + ax * len;
    let z = from.z + az * len;
    // точная посадка в существующую точку фиксации (столб забора / торец стены), радиус захвата 0.9 м
    for (const sp of this.spanSnapPoints(partId)) {
      if (Math.hypot(sp.x - x, sp.z - z) < 0.9) {
        x = sp.x; z = sp.z;
        len = Math.hypot(x - from.x, z - from.z);
        if (len > 1e-6) ry = Math.atan2(-(z - from.z), x - from.x);
        this.endpointSnap = { x, z };
        break;
      }
    }
    return { x, z, ry, len };
  }

  /** Все точки захвата: торцы стен и столбы заборов (с привязкой к записи). */
  snapPointsAll() {
    const pts = [];
    for (const e of this.entries) {
      if (e.part === 'bld-wall') {
        const size = e.localBox.getSize(new THREE.Vector3());
        const ax = Math.cos(e.ry);
        const az = -Math.sin(e.ry);
        pts.push({ x: e.x, y: e.y, z: e.z, entry: e }, { x: e.x + ax * size.x, y: e.y, z: e.z + az * size.x, entry: e });
      } else if (e.part === 'fence' && this.hooks) {
        const theirs = this.hooks(e.part, e.opts);
        if (!theirs) continue;
        const em = new THREE.Matrix4().makeRotationY(e.ry);
        em.setPosition(e.x, e.y, e.z);
        for (const s of theirs.sockets) {
          if (s.kind !== 'post') continue;
          const w = new THREE.Vector3(s.x, s.y, s.z).applyMatrix4(em);
          pts.push({ x: w.x, y: w.y, z: w.z, entry: e });
        }
      }
    }
    return pts;
  }

  spanSnapPoints(partId) {
    return this.snapPointsAll();
  }

  /** Орбиты захвата вокруг ближайших точек: зелёная там, куда сейчас притянут призрак. */
  updateOrbitRings(focusPos, partId) {
    let idx = 0;
    const hideRest = () => { for (; idx < this.orbitPool.length; idx++) this.orbitPool[idx].visible = false; };
    if (!focusPos || (partId !== 'fence' && partId !== 'bld-wall')) { hideRest(); return; }
    const near = this.snapPointsAll()
      .filter((p) => Math.hypot(p.x - focusPos.x, p.z - focusPos.z) < 6)
      .sort((a, b) => (Math.hypot(a.x - focusPos.x, a.z - focusPos.z) - Math.hypot(b.x - focusPos.x, b.z - focusPos.z)));
    for (const p of near.slice(0, this.orbitPool.length)) {
      const hot = this.endpointSnap && Math.hypot(p.x - this.endpointSnap.x, p.z - this.endpointSnap.z) < 0.01;
      const ring = this.orbitPool[idx++];
      ring.position.set(p.x, (p.y || 0) + 0.02, p.z);
      ring.material.color.setHex(hot ? 0x7dff8a : 0x5ad2ff);
      ring.material.opacity = hot ? 0.9 : 0.28;
      ring.scale.setScalar(hot ? 1.25 : 1);
      ring.visible = true;
    }
    hideRest();
  }

  /**
   * Превью текущего сегмента линии: призрак растягивается от последней точки к курсору.
   */
  updateSpanPreview(e) {
    const run = this.spanRun;
    if (!run || !this.ghost) return;
    const p = this.groundPoint(e);
    if (!p) return;
    const from = run.points[run.points.length - 1];
    const s = this.snapSpanEnd(p, from, run.partId);
    run.len = s.len;
    run.ry = s.ry;
    run.endX = s.x;
    run.endZ = s.z;
    run.moved = s.len >= 1.0;
    this.ghost.rotation.y = s.ry;
    this.ghost.position.set(from.x, from.y, from.z);
    this.ghost.scale.x = Math.max(s.len, GRID) / run.baseSpan;
    this.marker.position.set(s.x, from.y + 0.012, s.z);
    this.marker.material.color.setHex(this.endpointSnap ? 0xff9f43 : (run.moved ? 0x7dff8a : 0x6f8fa8));
    this.marker.visible = true;
    this.updateOrbitRings(this.ghost.position, run.partId);
  }

  /**
   * Зафиксировать сегмент линии: забор — одним модулем на всю длину,
   * стена — кусками (глухая ~3 м, с проёмом ≤6 м), каждый со своей шириной.
   */
  async commitSpanSegment(from, to, ry, len, run) {
    if (this.busy) { this.pendingSpanCommit = { from, to, ry, len, run }; return; }
    this.busy = true;
    try {
      if (run.partId === 'fence') {
        const sw = run.sectionWidth || 2;
        const sections = Math.max(1, Math.round(len / sw));
        const opts = {
          ...(this.brushOpts || {}),
          sections,
          sectionWidth: len / sections,
          startPost: (from.kind === 'neighbor' || from.kind === 'opening' || from.kind === 'corner')
            ? false : (this.brushOpts && this.brushOpts.startPost),
        };
        const entry = await this.addModule('fence', from.x, from.y, from.z, ry, opts);
        if (entry) this.chainPlaced = true;
      } else if (run.partId === 'bld-wall') {
        // один модуль на сегмент до 6 м (максимум контрола width), длиннее — равными кусками ≤6 м
        const n = Math.max(1, Math.ceil(len / 6));
        const piece = len / n;
        const ax = Math.cos(ry);
        const az = -Math.sin(ry);
        for (let i = 0; i < n; i++) {
          const opts = { ...(this.brushOpts || {}), width: piece };
          const entry = await this.addModule('bld-wall',
            from.x + ax * piece * i, from.y, from.z + az * piece * i, ry, opts);
          if (entry) this.chainPlaced = true;
        }
      }
    } catch (err) {
      console.error('span segment', err);
    } finally {
      this.busy = false;
      const pc = this.pendingSpanCommit;
      this.pendingSpanCommit = null;
      if (pc) this.commitSpanSegment(pc.from, pc.to, pc.ry, pc.len, pc.run);
    }
  }

  /** Завершить линию: дождаться достройки сегментов и закоммитить всю линию одним undo. */
  async finishSpanRun() {
    const run = this.spanRun;
    if (!run) return;
    this.spanRun = null;
    this.resetGhostScale();
    const t0 = Date.now();
    while (this.busy && Date.now() - t0 < 3000) {
      await new Promise((r) => setTimeout(r, 10));
    }
    if (this.pendingSpanCommit) {
      const pc = this.pendingSpanCommit;
      this.pendingSpanCommit = null;
      await this.commitSpanSegment(pc.from, pc.to, pc.ry, pc.len, pc.run);
    }
    if (this.chainPre !== null) {
      if (this.chainPlaced) this._commit(this.chainPre);
      this.chainPre = null;
      this.chainPlaced = false;
    }
    this.updateGhost();
  }

  /* ---------------------------------------------------------- мышь -- */

  ndc(e) {
    const r = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1,
    );
  }

  groundPoint(e) {
    this.raycaster.setFromCamera(this.ndc(e), this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.plane, this._v);
    return hit ? { x: this._v.x, z: this._v.z } : null;
  }

  pickEntry(e) {
    this.raycaster.setFromCamera(this.ndc(e), this.camera);
    const hits = this.raycaster.intersectObjects(this.group.children, true);
    for (const h of hits) {
      let o = h.object;
      while (o.parent && o.parent !== this.group) o = o.parent;
      if (o.parent === this.group) {
        const entry = this.entries.find((en) => en.group === o);
        if (entry) return entry;
      }
    }
    return null;
  }

  onPointerDown(e) {
    if (!this.enabled) return;
    if (e.button === 2) {
      // ПКМ: отмена текущего действия; перетаскивание ПКМ оставляем камере
      this.rightDown = { x: e.clientX, y: e.clientY, cancelled: false };
      return;
    }
    if (e.button !== 0) return;
    this.lastPointer = { clientX: e.clientX, clientY: e.clientY, altKey: e.altKey };

    if (this.brushId) {
      this.chainActive = true;
      this.updateGhost();
      const isSpan = this.brushId === 'fence' || this.brushId === 'bld-wall';
      const isRect = this.brushId === 'bld-gable-roof';
      const isPoly = this.isHorizontalSlabPart(this.brushId);
      if (isPoly && this.polyDrag) {
        // клик по точке контура: замыкание при клике по первой точке, иначе — новая вершина
        this.updatePolyPreview(e);
        const run = this.polyDrag;
        const sp = run.cursor;
        const first = run.points[0];
        const closing = sp && run.points.length >= 3 && Math.hypot(sp.x - first.x, sp.z - first.z) < 0.9;
        if (closing) {
          this.polyDrag = null;
          this.hidePolyPreview();
          this.resetGhostScale();
          this.fillPolygon(run);
        } else if (sp) {
          const last = run.points[run.points.length - 1];
          if (Math.hypot(sp.x - last.x, sp.z - last.z) >= 0.3) {
            run.points.push({ x: sp.x, y: run.startY, z: sp.z });
          }
          run.held = true;
        }
        return;
      }
      if (isRect && this.rectDrag) {
        // второй клик по углу: заливаем прямоугольник; клик по старту — отмена
        this.updateRectPreview(e);
        const run = this.rectDrag;
        if (run.moved) {
          this.rectDrag = null;
          this.hideRectPreview();
          this.resetGhostScale();
          this.fillRect(run);
        } else {
          this.finishRectRun();
        }
        return;
      }
      if (isSpan && this.spanRun) {
        // клик по углу: фиксируем текущий сегмент и начинаем следующий;
        // клик по текущей точке (сегмент не вытянут) — конец линии
        this.updateSpanPreview(e);
        const run = this.spanRun;
        if (run.moved) {
          const from = run.points[run.points.length - 1];
          const to = { x: run.endX, y: from.y, z: run.endZ, kind: 'corner' };
          run.points.push(to);
          run.segIndex++;
          const len = run.len;
          const ry = run.ry;
          run.moved = false;
          run.len = 0;
          run.held = true;
          this.commitSpanSegment(from, to, ry, len, run);
        } else {
          this.finishSpanRun();
        }
        return;
      }
      // начало возможной цепочки: снимок один, коммит — на отпускании кнопки
      this.chainPre = this.snapshot();
      this.chainPlaced = false;
      if (isRect) {
        // не ставим сразу, а начинаем прямоугольник от этой точки
        let startPt;
        if (this.ghost) {
          startPt = { x: this.ghost.position.x, y: this.ghost.position.y, z: this.ghost.position.z };
        } else {
          const p = this.groundPoint(e);
          if (!p) { this.chainPre = null; return; }
          const y = this.isRoofPart(this.brushId) ? (this.roofBaseY(p.x, p.z) ?? this.level) : this.level;
          startPt = { x: Math.round(p.x / GRID) * GRID, y, z: Math.round(p.z / GRID) * GRID };
        }
        this.rectDrag = {
          partId: this.brushId,
          startX: startPt.x, startY: startPt.y, startZ: startPt.z,
          endX: startPt.x, endZ: startPt.z,
          x0: startPt.x, x1: startPt.x, z0: startPt.z, z1: startPt.z,
          w: 0, d: 0, nx: 1, nz: 1, pieceW: 1, pieceD: 1,
          tileW: (this.brushOpts && this.brushOpts.width) || 3,
          tileD: (this.brushOpts && this.brushOpts.depth) || 3,
          held: true, moved: false,
        };
        this.clearSnapDots();
        return;
      }
      if (isPoly) {
        // клик внутри замкнутой комнаты — заливаем её целиком (Room Fill) для пола, потолка или плоской крыши
        const gp = this.groundPoint(e);
        const face = gp ? this.roomAtPoint(gp.x, gp.z) : null;
        if (face) {
          this.hidePolyPreview();
          this.hoverFace = null;
          // пол и потолок привязаны к уровню этажа, крыша — к верху стен комнаты
          const startY = this.isRoofPart(this.brushId)
            ? (this.roofBaseY(gp.x, gp.z) ?? this.level)
            : (this.ghost ? this.ghost.position.y : this.level);
          const tileW = (this.brushOpts && this.brushOpts.width) || 3;
          const tileD = (this.brushOpts && this.brushOpts.depth) || 3;
          const slabOpts = { ...(this.brushOpts || {}) };
          const run = {
            partId: this.brushId,
            points: face.pts.map((pt) => ({ x: pt.x, y: startY, z: pt.z })),
            startY,
            tileW,
            tileD,
            slabOpts,
            roomMeta: {
              gid: this.nextRoomGid(),
              partId: this.brushId,
              face: face.pts.map((pt) => ({ x: pt.x, z: pt.z })),
              levelY: startY,
              tileW,
              tileD,
              opts: slabOpts,
            },
            ry: 0,
            cursor: { x: gp.x, z: gp.z },
          };
          this.fillPolygon(run);
          return;
        }
        // пол / потолок / плоская крыша: начинаем произвольный контур полигона (или drag-прямоугольник)
        let startPt;
        if (this.ghost) {
          startPt = { x: this.ghost.position.x, y: this.ghost.position.y, z: this.ghost.position.z };
        } else {
          const p = this.groundPoint(e);
          if (!p) { this.chainPre = null; return; }
          const y = this.isRoofPart(this.brushId) ? (this.roofBaseY(p.x, p.z) ?? this.level) : this.level;
          startPt = { x: Math.round(p.x / GRID) * GRID, y, z: Math.round(p.z / GRID) * GRID };
        }
        this.polyDrag = {
          partId: this.brushId,
          points: [startPt],
          startY: startPt.y,
          tileW: (this.brushOpts && this.brushOpts.width) || 3,
          tileD: (this.brushOpts && this.brushOpts.depth) || 3,
          held: true, ry: 0,
          cursor: { x: startPt.x, z: startPt.z },
        };
        this.clearSnapDots();
        return;
      }
      if (isSpan) {
        // забор / стена: не ставим сразу, а начинаем линию от этой точки.
        // Призрак мог ещё строиться (первая загрузка) — тогда стартуем от точки под курсором.
        const bw = (this.brushOpts && this.brushOpts.sectionWidth) || 2;
        let startPt;
        if (this.ghost) {
          startPt = {
            x: this.ghost.position.x, y: this.ghost.position.y, z: this.ghost.position.z,
            kind: this.lastSnapKind,
          };
        } else {
          const p = this.groundPoint(e);
          if (!p) { this.chainPre = null; return; }
          startPt = {
            x: Math.round(p.x / GRID) * GRID, y: 0, z: Math.round(p.z / GRID) * GRID, kind: 'grid',
          };
        }
        this.spanRun = {
          partId: this.brushId,
          points: [startPt],
          held: true, moved: false, len: 0, ry: this.ghost.rotation.y,
          endX: startPt.x, endZ: startPt.z,
          segIndex: 0,
          baseSpan: this.brushId === 'fence'
            ? ((this.brushOpts && this.brushOpts.sections) || 1) * bw
            : ((this.brushOpts && this.brushOpts.width) || 3),
          sectionWidth: bw,
        };
        this.clearSnapDots();
        return;
      }
      this.place(false);
      return;
    }

    const entry = this.pickEntry(e);
    if (entry) {
      this.select(entry);
      const p = this.groundPoint(e);
      if (p) {
        this.pending = {
          entry, sx: e.clientX, sy: e.clientY,
          offX: entry.x - p.x, offZ: entry.z - p.z,
          pre: this.snapshot(),   // для undo, если дотащится до перетаскивания
        };
      }
    } else {
      this.select(null);
    }
  }

  onPointerMove(e) {
    if (!this.enabled) return;
    this.lastPointer = { clientX: e.clientX, clientY: e.clientY, altKey: e.altKey };

    if (this.pending && !this.drag) {
      if (Math.hypot(e.clientX - this.pending.sx, e.clientY - this.pending.sy) > DRAG_PX) {
        this.drag = this.pending;
        this.canvas.style.cursor = 'grabbing';
      }
    }

    if (this.drag) {
      const p = this.groundPoint(e);
      if (!p) return;
      const { entry } = this.drag;
      const s = this.snap(entry.group, entry.localBox,
        p.x + this.drag.offX, p.z + this.drag.offZ, entry.y, entry.ry,
        { exclude: entry, snapY: false, partId: entry.part, partOpts: entry.opts, free: e.altKey });
      entry.x = s.x; entry.z = s.z;
      entry.y = s.y;
      entry.group.position.y = entry.y;
      entry.box = this.boxAt(entry.localBox, entry.x, entry.y, entry.z, entry.ry);
      this.box.copy(entry.box);
      this.helper.updateMatrixWorld(true);
      this.updateSnapDots(entry.group, entry.ry, entry.part, entry.opts, entry);
      this.updateOrbitRings(entry.group.position, entry.part);
      this.notify();
      return;
    }

    if (this.polyDrag) {
      this.updatePolyPreview(e);
      return;
    }

    // показ комнаты под курсором: пол, потолок и плоская крыша заливаются кликом внутрь
    if (this.isHorizontalSlabPart(this.brushId) && !this.polyDrag && !this.rectDrag) {
      this.updateRoomHover(e);
      return;
    }

    if (this.rectDrag) {
      this.updateRectPreview(e);
      return;
    }

    if (this.spanRun) {
      this.updateSpanPreview(e);
      return;
    }

    if (this.ghost) {
      this.updateGhost();
      // протяжка: кнопка ещё зажата — ставим следующие модули цепочки по мере освобождения места
      if ((e.buttons & 1) === 1) this.tryChainPlace();
    }
  }

  async onPointerUp(e) {
    // ПКМ без перетаскивания (движение < 4px) — отмена действия; с движением — оставляем камере
    if (this.rightDown) {
      const moved = e ? Math.hypot(e.clientX - this.rightDown.x, e.clientY - this.rightDown.y) : 0;
      const wasClick = moved < 4;
      this.rightDown = null;
      if (wasClick) { this.cancelAction(); return; }
    }
    this.chainActive = false;
    if (this.polyDrag && this.polyDrag.held) {
      const run = this.polyDrag;
      const first = run.points[0];
      const sp = run.cursor;
      const distStart = sp ? Math.hypot(sp.x - first.x, sp.z - first.z) : 0;
      if (run.points.length === 1 && distStart >= 1.0) {
        // зажатый drag от первой точки: диагональ = прямоугольник (как раньше)
        const rectRun = {
          partId: run.partId || 'bld-floor',
          startX: first.x, startY: first.y, startZ: first.z,
          x0: Math.min(first.x, sp.x), x1: Math.max(first.x, sp.x),
          z0: Math.min(first.z, sp.z), z1: Math.max(first.z, sp.z),
          tileW: run.tileW, tileD: run.tileD,
        };
        rectRun.w = rectRun.x1 - rectRun.x0;
        rectRun.d = rectRun.z1 - rectRun.z0;
        rectRun.nx = Math.max(1, Math.round(rectRun.w / rectRun.tileW));
        rectRun.nz = Math.max(1, Math.round(rectRun.d / rectRun.tileD));
        rectRun.pieceW = rectRun.w / rectRun.nx;
        rectRun.pieceD = rectRun.d / rectRun.nz;
        this.polyDrag = null;
        this.hidePolyPreview();
        this.resetGhostScale();
        await this.fillRect(rectRun);
      } else {
        run.held = false;   // клик по точке — ждём следующую
      }
    }
    if (this.rectDrag && this.rectDrag.held) {
      const run = this.rectDrag;
      if (run.moved) {
        this.rectDrag = null;
        this.hideRectPreview();
        this.resetGhostScale();
        await this.fillRect(run);
      } else {
        run.held = false;   // клик без движения — ждём второй клик по углу
      }
    }
    if (this.spanRun && this.spanRun.held) {
      const run = this.spanRun;
      if (run.moved) {
        // drag-завершение: последний сегмент — и линию закрываем (коммит цепочки — ниже)
        const from = run.points[run.points.length - 1];
        const to = { x: run.endX, y: from.y, z: run.endZ, kind: 'corner' };
        const len = run.len;
        const ry = run.ry;
        this.spanRun = null;
        this.resetGhostScale();
        await this.commitSpanSegment(from, to, ry, len, run);
      } else {
        // простой клик без движения: линия остаётся активной в ожидании следующего клика
        run.held = false;
      }
    }
    if (this.drag || this.pending) {
      this.canvas.style.cursor = '';
      // реальное перетаскивание — один шаг истории; лестница/шахта перерезают проём на новом месте
      const moved = this.drag && this.drag.entry;
      if (this.drag && this.drag.pre) this._commit(this.drag.pre);
      if (moved) await this.refreshOpeningsFor(moved);
      this.drag = null;
      this.pending = null;
      this.notify();
    }
    // активная линия/полигон/прямоугольник ещё держит chainPre до своего завершения (Esc/финал)
    if (this.chainPre !== null && !this.spanRun && !this.polyDrag && !this.rectDrag) {
      // последняя постановка цепочки могла ещё строиться — дождаться её перед коммитом
      const t0 = Date.now();
      while (this.busy && Date.now() - t0 < 3000) {
        await new Promise((r) => setTimeout(r, 10));
      }
      if (this.chainPlaced) this._commit(this.chainPre);
      this.chainPre = null;
      this.chainPlaced = false;
    }
  }

  onKeyDown(e) {
    if (!this.enabled) return;
    const tag = (e.target && e.target.tagName) || '';
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag)) return;

    // e.code — раскладко-независимый: работает и на ЙЦУКЕН
    if (e.ctrlKey || e.metaKey) {
      if (e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
      if (e.code === 'KeyY') { e.preventDefault(); this.redo(); return; }
      if (e.code === 'KeyD') { e.preventDefault(); this.duplicateSelected(); return; }
      return; // прочие Ctrl-комбинации не наши
    }

    if (e.key === 'Enter' && this.polyDrag && this.polyDrag.points.length >= 3) {
      e.preventDefault();
      const run = this.polyDrag;
      this.polyDrag = null;
      this.hidePolyPreview();
      this.resetGhostScale();
      this.fillPolygon(run);
      return;
    }
    if (e.key === 'Escape') {
      this.chainActive = false;
      if (this.polyDrag) { this.finishPolyRun(); return; }
      if (this.rectDrag) { this.finishRectRun(); return; }
      if (this.spanRun) { this.finishSpanRun(); return; }   // закрыть линию, кисть не снимать
      this.chainPre = null;
      this.chainPlaced = false;
      if (this.brushId) this.setBrush(null);
      else this.select(null);
      return;
    }
    if (e.key === 'q' || e.key === 'Q' || e.key === 'й' || e.key === 'Й') { this.rotate(-1, e.shiftKey ? Math.PI / 12 : Math.PI / 2); return; }
    if (e.key === 'e' || e.key === 'E' || e.key === 'у' || e.key === 'У') { this.rotate(1, e.shiftKey ? Math.PI / 12 : Math.PI / 2); return; }
    if (e.code === 'KeyF') { this.focusSelected(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { this.deleteSelected(); e.preventDefault(); }
  }

  /** Наводит камеру на выбранный модуль (без выделения — вся сцена, как fit). */
  focusSelected() {
    if (!this.selected) return this.fit();
    const sphere = this.selected.box.getBoundingSphere(new THREE.Sphere());
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const dist = Math.max(sphere.radius / Math.sin(fov / 2) * 1.5, 2.2);
    this.controls.target.copy(sphere.center);
    const dir = new THREE.Vector3(0.62, 0.48, 0.78).normalize();
    this.camera.position.copy(sphere.center).addScaledVector(dir, dist);
    this.camera.lookAt(sphere.center);
    this.controls.update();
  }

  /* ------------------------------------------------------- действия -- */

  async place(commit = true) {
    if (!this.ghost || !this.brushId || this.busy) return null;
    // слайд по глухой стене: перестраиваем стену с проёмом в этой точке и ставим в него вставку
    if (this.slideTarget) {
      const slide = this.slideTarget;
      this.busy = true;
      const pre = commit ? this.snapshot() : null;
      try {
        await this.rebuildWallWithOpening(slide.entry, slide.offsetX);
        const socket = this.socketWorldFor(slide.entry);
        if (!socket) return null;
        const plugY = this.brushId === 'bld-window' ? 0 : ((this.brushOpts && this.brushOpts.height) || 2.2) / 2;
        const entry = await this.addModule(this.brushId, socket.x, socket.y - plugY, socket.z, slide.ry, this.brushOpts);
        if (entry && commit) this._commit(pre);
        if (entry && !commit) this.chainPlaced = true;
        return entry;
      } catch (err) {
        console.error('slide place', err);
        return null;
      } finally {
        this.busy = false;
        this.notify();
      }
    }
    this.busy = true;
    const pre = commit ? this.snapshot() : null;
    try {
      const entry = await this.addModule(this.brushId, this.ghost.position.x, this.ghost.position.y, this.ghost.position.z, this.ghost.rotation.y, this.brushOpts);
      if (entry) await this.refreshOpeningsFor(entry);   // лестница/шахта прорезают проём в перекрытии
      if (entry && commit) this._commit(pre);
      if (entry && !commit) this.chainPlaced = true;
      return entry;
    } catch (err) {
      console.error('Не удалось поставить модуль', err);
      return null;
    } finally {
      this.busy = false;
      this.notify();
    }
  }

  select(entry) {
    this.selected = entry || null;
    if (this.selected) {
      this.box.copy(this.selected.box);
      this.helper.visible = true;
      this.helper.updateMatrixWorld(true);
    } else {
      this.helper.visible = false;
    }
    this.notify();
  }

  rotate(dir, step = Math.PI / 2) {
    const d = dir * step;
    if (this.selected) {
      const pre = this.snapshot();
      const e = this.selected;
      e.ry += d;
      e.group.rotation.y = e.ry;
      e.box = this.boxAt(e.localBox, e.x, e.y, e.z, e.ry);
      this.box.copy(e.box);
      this.helper.updateMatrixWorld(true);
      this._commit(pre);
      this.notify();
      // поворот лестницы/шахты/плиты сдвигает проём на плите
      if (this.isVerticalPart(e.part) || this.isHorizontalSlabPart(e.part)) {
        this.refreshOpeningsFor(e).catch((err) => console.error('openings', err));
      }
    } else if (this.ghost) {
      this.ghost.rotation.y += d;
      this.updateGhost();
    }
  }

  lift(dy) {
    if (this.selected) {
      const pre = this.snapshot();
      const e = this.selected;
      e.y = Math.max(0, e.y + dy);
      e.group.position.y = e.y;
      e.box = this.boxAt(e.localBox, e.x, e.y, e.z, e.ry);
      this.box.copy(e.box);
      this.helper.updateMatrixWorld(true);
      this._commit(pre);
      this.notify();
      if (this.isVerticalPart(e.part) || this.isHorizontalSlabPart(e.part)) {
        this.refreshOpeningsFor(e).catch((err) => console.error('openings', err));
      }
    } else {
      this.level = Math.max(0, this.level + dy);
      if (this.ghost) {
        this.ghost.position.y = this.level;
        this.updateGhost();
      }
      this.notify();
    }
  }

  deleteSelected() {
    if (!this.selected) return;
    const pre = this.snapshot();
    const e = this.selected;
    this.group.remove(e.group);
    e.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    this.entries = this.entries.filter((x) => x !== e);
    this.select(null);
    // убрали лестницу/шахту — закрываем осиротевший авто-проём в перекрытии
    this.clearStaleOpenings().catch((err) => console.error('openings', err));
    this._commit(pre);
  }

  /**
   * Пересобирает модуль на месте с новыми параметрами: позиция, поворот
   * и выбор сохраняются, геометрия и AABB строятся заново.
   */
  async rebuildEntry(entry, { force = false } = {}) {
    if (this.busy && !force) { this.requestRebuild(entry); return; }
    const outerBusy = this.busy;
    this.clearSnapDots();
    this.busy = true;
    try {
      const g = await this.build(entry.part, entry.opts);
      const localBox = this.localBoxOf(g);
      g.position.set(entry.x, entry.y, entry.z);
      g.rotation.y = entry.ry;
      g.traverse((o) => { if (o.isMesh && o.name === 'Ceiling') o.visible = false; });
      this.group.remove(entry.group);
      entry.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      this.group.add(g);
      entry.group = g;
      entry.localBox = localBox;
      entry.box = this.boxAt(entry.localBox, entry.x, entry.y, entry.z, entry.ry);
      entry.label = g.name || entry.part;
      if (this.selected === entry) {
        this.box.copy(entry.box);
        this.helper.visible = true;
        this.helper.updateMatrixWorld(true);
      }
    } finally {
      // force-вызов из-под busy (place/sync проёмов) не должен снимать чужой флаг
      this.busy = force ? outerBusy : false;
    }
    this.notify();
    // правка параметров лестницы/шахты/плиты меняет проёмы — пересчитать (с дебаунсом)
    if (this.isVerticalPart(entry.part) || this.isHorizontalSlabPart(entry.part)) {
      this.scheduleOpeningsRefresh();
    }
  }

  /** Пересборка по следу за изменением слайдера: отложено, все записи очереди перестраиваются. */
  requestRebuild(entry) {
    if (!this._rbQueue) this._rbQueue = new Set();
    if (entry) this._rbQueue.add(entry);
    if (this._rbTimer) return;
    this._rbTimer = setTimeout(() => {
      this._rbTimer = 0;
      if (this.busy) { this.requestRebuild(null); return; }
      const queue = [...(this._rbQueue || [])];
      if (this._rbQueue) this._rbQueue.clear();
      for (const e of queue) this.rebuildEntry(e);
    }, 60);
  }

  /**
   * Копия выбранного модуля со сдвигом на его ширину вдоль локальной оси X:
   * повторные Ctrl+D выстраивают ряд (секции забора, окна, столбы).
   */
  async duplicateSelected() {
    const e = this.selected;
    if (!e || this.busy) return null;
    this.busy = true;
    const pre = this.snapshot();
    try {
      const size = e.localBox.getSize(new THREE.Vector3());
      const dx = Math.cos(e.ry) * size.x;
      const dz = -Math.sin(e.ry) * size.x;
      const entry = await this.addModule(e.part, e.x + dx, e.y, e.z + dz, e.ry, e.opts ? { ...e.opts } : null);
      if (entry) {
        await this.refreshOpeningsFor(entry);
        this._commit(pre);
        this.select(entry);
      }
      return entry;
    } catch (err) {
      console.error('Не удалось дублировать модуль', err);
      return null;
    } finally {
      this.busy = false;
    }
  }

  /** Очистка сцены. commit=false — из внутренних перестроений (историю не трогаем). */
  clear(commit = true) {
    this.cancelPreviews();
    const pre = this.snapshot();
    for (const e of this.entries) {
      this.group.remove(e.group);
      e.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    }
    const had = this.entries.length > 0;
    this.entries = [];
    this.select(null);
    if (had && commit) this._commit(pre);
    this.notify();
  }

  /**
   * Пересобирает расставленные модули с текущими материалами
   * (после смены общих текстур), сохраняя позиции и выбор.
   */
  async restyle() {
    if (!this.entries.length && !this.brushId) return;
    if (this.busy) return;
    this.busy = true;
    const sel = this.selected;
    const ghostPos = this.ghost ? this.ghost.position.clone() : null;
    const ghostRy = this.ghost ? this.ghost.rotation.y : 0;
    try {
      for (const e of this.entries) {
        const g = await this.build(e.part, e.opts);
        const localBox = this.localBoxOf(g);
        g.position.set(e.x, e.y, e.z);
        g.rotation.y = e.ry;
        g.traverse((o) => { if (o.isMesh && o.name === 'Ceiling') o.visible = false; });
        this.group.remove(e.group);
        e.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
        this.group.add(g);
        e.group = g;
        e.localBox = localBox;
        e.box = this.boxAt(e.localBox, e.x, e.y, e.z, e.ry);
      }
      if (sel) {
        this.box.copy(sel.box);
        this.helper.visible = true;
        this.helper.updateMatrixWorld(true);
      }
    } finally {
      this.busy = false;
    }

    // призрак тоже перекрашиваем
    if (this.brushId) {
      await this.setBrush(this.brushId);
      if (this.ghost && ghostPos) {
        this.ghost.position.copy(ghostPos);
        this.ghost.rotation.y = ghostRy;
      }
    }
    this.notify();
  }

  /* -------------------------------------------------------- сцена -- */

  serialize() {
    return {
      version: 1,
      grid: GRID,
      modules: this.entries.map((e) => ({
        part: e.part, x: +e.x.toFixed(3), y: +e.y.toFixed(3), z: +e.z.toFixed(3),
        ry: +e.ry.toFixed(4),
        ...(e.opts ? { opts: e.opts } : {}),
      })),
    };
  }

  async load(data) {
    const modules = Array.isArray(data) ? data : (data && data.modules) || [];
    const pre = this.snapshot();
    this.clear(false);
    for (const m of modules) {
      if (!m || !m.part) continue;
      await this.addModule(m.part, m.x ?? 0, m.y ?? 0, m.z ?? 0, m.ry ?? 0, m.opts || null);
    }
    // сохранённые сцены могли быть построены до авто-проёмов — прорезаем задним числом
    await this.syncAllSlabOpenings();
    this._commit(pre);
    this.fit();
    this.notify();
  }

  get count() { return this.entries.length; }

  fit() {
    const b = this.bounds();
    const sphere = b.getBoundingSphere(new THREE.Sphere());
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const dist = Math.max(sphere.radius / Math.sin(fov / 2) * 1.35, 4.5);
    this.controls.target.set(sphere.center.x, b.min.y + (b.max.y - b.min.y) * 0.45, sphere.center.z);
    const dir = new THREE.Vector3(0.62, 0.48, 0.78).normalize();
    this.camera.position.copy(this.controls.target).addScaledVector(dir, dist);
    this.camera.lookAt(this.controls.target);
    this.controls.maxDistance = Math.max(90, dist * 2.4);
    this.controls.minDistance = Math.max(1.2, dist * 0.04);
    this.controls.update();
  }

  /** Габариты всей сборки (или площадка по умолчанию). */
  bounds() {
    const b = new THREE.Box3();
    if (this.entries.length) {
      for (const e of this.entries) b.union(e.box);
    } else {
      b.set(new THREE.Vector3(-4, 0, -4), new THREE.Vector3(4, 3, 4));
    }
    return b;
  }

  notify() {
    this.roomsDirty = true;
    this.scheduleRoomReconcile();
    this.onChange(this);
  }
}
