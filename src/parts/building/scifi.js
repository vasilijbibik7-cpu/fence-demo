// SCI-FI МОДУЛИ: высотка с балконами и жилым нутром, парковка для ховеркаров
// и закрытый переход между зданиями.
//
// Высотка: фасадные пояса со стеклом и неоном, угловые колонны, балконы
// через N этажей, лестница с проёмом в перекрытии, ядро лифта с дверями,
// перегородки комнат, потолочные светильники, крыша с посадочной площадкой.
//
// Парковка: два ряда перфорированных площадок вдоль открытой шахты-коридора,
// куда ховеркары залетают вертикально; зарядные пилоны, разметка, машины.
//
// Переход: стеклянная труба с рёбрами, полом, неоном и порталами по концам.

import * as THREE from 'three';

import { partStats, add, place, chamferGeometry } from '../shared.js';
import { slab, pipe, rng } from './common.js';
import { createResidentialFloor } from './apartments.js';
import { createVending } from './props.js';
import { desk, crates, shelving } from '../interior/furniture.js';

/** Труба-подкос между двумя точками (для балконов и каркасов). */
function strut(parent, name, from, to, radius, mat) {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  if (len < 0.02) return null;
  const m = pipe(len, radius, 'z', mat, 1);
  add(parent, m, name);
  place(m, from, to);
  return m;
}

/** Стеклянная панель: не отбрасывает плотную тень и не затемняет нутро. */
function glassPanel(w, h, d, x, y, z, rot, mat) {
  const m = slab(w, h, d, mat, 1);
  m.castShadow = false;
  if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
  m.position.set(x, y, z);
  return m;
}

/* ============================================================ ВЫСОТКА -- */

export const SCIFI_TOWER_DEFAULTS = {
  floors: 8,            // этажей
  floorHeight: 3.2,     // высота этажа, м
  width: 10,            // ширина, м
  depth: 10,            // глубина, м
  balconyEvery: 2,      // балкон каждые N этажей (0 — без балконов)
  balconyRoof: false,   // навес над балконами (крытые балконы)
  windows: 'uniform',   // окна: uniform — одинаковые тёмные, lit — все горят, mixed — часть горит
  merge: true,          // слить меши по материалу (меньше объектов и draw call)
  interior: true,       // перегородки, лифтовые двери, свет, лестница
  hall: true,           // фасадный холл: стойка ресепшн, автоматы, столы, трубы
  apartments: true,     // жилые площади: квартиры и служебные помещения на этажах
  roofPad: true,        // посадочная площадка на крыше
  spire: true,          // шпиль с маяком
  cutaway: false,       // убрать передний фасад (осмотр нутра)
  seed: 7,
};

/**
 * @param {{surface?, metal?, glass?, neon?}} materials
 */
export function createScifiTower(options = {}, materials) {
  const o = { ...SCIFI_TOWER_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'ScifiTower';

  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;
  const glass = materials.glass;
  const neon = materials.neon;
  const W = Math.max(9, o.width);
  const D = Math.max(9, o.depth);
  const FH = o.floorHeight;
  const floors = Math.max(1, Math.round(o.floors));
  const H = floors * FH;
  const rand = rng(o.seed);

  /* ------------------------------------------------------------- фасад -- */
  // локально: x от 0 до w, наружу -Z
  const facade = (w, idx) => {
    const g = new THREE.Group();
    g.name = `Facade_${idx}`;
    add(g, slab(w, 0.9, 0.22, surf, 2), 'Spandrel', w / 2, 0.45, 0);
    // стеклянная лента разбита на панели; режим окон — одинаковые / часть горит
    const bays = Math.max(2, Math.round(w / 2.0));
    const bw = (w - 0.26) / bays;
    for (let i = 0; i < bays; i++) {
      const lit = o.windows === 'lit' ? true
        : o.windows === 'mixed' ? rand() < 0.28
          : false;
      const pane = slab(bw - 0.08, 1.78, 0.05, lit ? neon : glass, 1);
      pane.castShadow = false;
      add(g, pane, `Pane_${i}`, 0.13 + bw * (i + 0.5), 1.77, -0.03);
    }
    add(g, slab(w, 0.55, 0.22, surf, 2), 'Lintel', w / 2, FH - 0.275, 0);
    add(g, slab(w - 0.34, 0.035, 0.04, neon, 1), 'NeonBand', w / 2, 0.9, -0.135);
    for (let i = 1; i < bays; i++) {
      add(g, slab(0.08, 1.78, 0.26, metal, 1), `Mullion_${i}`, (w * i) / bays, 1.77, -0.12);
    }
    // солнцезащитная полка над стеклом
    add(g, slab(w, 0.14, 0.9, metal, 1), 'Sunshade', w / 2, FH - 0.52, -0.4);
    return g;
  };

  for (let f = 0; f < floors; f++) {
    const y = f * FH;
    const faces = [
      { w: W, pos: [0, y, 0], rot: 0 },
      { w: D, pos: [W, y, 0], rot: -Math.PI / 2 },
      { w: W, pos: [W, y, D], rot: Math.PI, skip: o.cutaway },
      { w: D, pos: [0, y, D], rot: Math.PI / 2 },
    ];
    faces.forEach((fc, i) => {
      if (fc.skip) return;
      const g = facade(fc.w, `${f}_${i}`);
      g.position.set(fc.pos[0], fc.pos[1], fc.pos[2]);
      g.rotation.y = fc.rot;
      group.add(g);
    });
  }

  // угловые колонны и вертикальный неон на всю высоту
  for (const [cx, cz] of [[0, 0], [W, 0], [0, D], [W, D]]) {
    add(group, slab(0.34, H, 0.34, metal, 1), `Corner_${cx > 0 ? 'R' : 'L'}${cz > 0 ? 'B' : 'F'}`,
      cx, H / 2, cz);
  }
  add(group, slab(0.05, H, 0.05, neon, 1), 'NeonCorner_FL', 0.16, H / 2, -0.2);
  add(group, slab(0.05, H, 0.05, neon, 1), 'NeonCorner_FR', W - 0.16, H / 2, -0.2);
  add(group, slab(0.05, H, 0.05, neon, 1), 'NeonCorner_BL', 0.16, H / 2, D + 0.2);
  add(group, slab(0.05, H, 0.05, neon, 1), 'NeonCorner_BR', W - 0.16, H / 2, D + 0.2);
  add(group, slab(0.05, H, 0.05, neon, 1), 'NeonCorner_LF', -0.2, H / 2, 0.16);
  add(group, slab(0.05, H, 0.05, neon, 1), 'NeonCorner_LB', -0.2, H / 2, D - 0.16);
  add(group, slab(0.05, H, 0.05, neon, 1), 'NeonCorner_RF', W + 0.2, H / 2, 0.16);
  add(group, slab(0.05, H, 0.05, neon, 1), 'NeonCorner_RB', W + 0.2, H / 2, D - 0.16);

  /* ------------------------------------------------- перекрытия и нутро -- */
  const hole = { x0: 0.3, x1: 2.95, z0: D - 3.0, z1: D - 0.2 };

  const deck = (y, f, withHole) => {
    const th = 0.3;
    if (!withHole) {
      add(group, slab(W, th, D, surf, 2), `Deck_${f}`, W / 2, y - th / 2, D / 2);
      return;
    }
    add(group, slab(hole.x0, th, D, surf, 2), `Deck_${f}_L`, hole.x0 / 2, y - th / 2, D / 2);
    add(group, slab(W - hole.x1, th, D, surf, 2), `Deck_${f}_R`, hole.x1 + (W - hole.x1) / 2, y - th / 2, D / 2);
    add(group, slab(hole.x1 - hole.x0, th, hole.z0, surf, 2), `Deck_${f}_F`,
      (hole.x0 + hole.x1) / 2, y - th / 2, hole.z0 / 2);
    add(group, slab(hole.x1 - hole.x0, th, D - hole.z1, surf, 2), `Deck_${f}_B`,
      (hole.x0 + hole.x1) / 2, y - th / 2, hole.z1 + (D - hole.z1) / 2);
  };

  const stairs = (f) => {
    const y = f * FH;
    const n = 7;
    const rise = FH / (n * 2);
    const zLand = hole.z0 + 0.8;
    const run = (hole.z1 - zLand) / n;
    const ax = (hole.x0 + hole.x1) / 2 - 0.66;
    const bx = (hole.x0 + hole.x1) / 2 + 0.66;

    // разворот на 180° относительно центра проёма: вход и выход — со стороны
    // комнаты, площадка — у наружной стены. Иначе первая ступень упиралась
    // в задний фасад, и на лестницу нельзя было попасть.
    const zm = (z) => hole.z0 + hole.z1 - z;

    // марш A: снизу вверх к площадке у стены
    for (let k = 0; k < n; k++) {
      const zc = zm(hole.z1 - run * (k + 0.5));
      const yc = y + rise * (k + 0.5);
      add(group, slab(1.24, 0.07, run * 1.04, metal, 1), `StepA_${f}_${k}`, ax, yc, zc);
    }
    // марш B: с площадки вверх к следующему этажу
    for (let k = 0; k < n; k++) {
      const zc = zm(zLand + run * (k + 0.5));
      const yc = y + FH / 2 + rise * (k + 0.5);
      add(group, slab(1.24, 0.07, run * 1.04, metal, 1), `StepB_${f}_${k}`, bx, yc, zc);
    }
    // площадка
    add(group, slab(2.54, 0.1, 0.8, metal, 1), `Landing_${f}`,
      (hole.x0 + hole.x1) / 2, y + FH / 2 - 0.05, zm(zLand - 0.4));

    // косоуры
    strut(group, `StringerA_${f}_L`, [ax - 0.56, y - 0.14, zm(hole.z1)], [ax - 0.56, y + FH / 2 - 0.14, zm(zLand)], 0.035, metal);
    strut(group, `StringerA_${f}_R`, [ax + 0.56, y - 0.14, zm(hole.z1)], [ax + 0.56, y + FH / 2 - 0.14, zm(zLand)], 0.035, metal);
    strut(group, `StringerB_${f}_L`, [bx - 0.56, y + FH / 2 - 0.14, zm(zLand)], [bx - 0.56, y + FH - 0.14, zm(hole.z1)], 0.035, metal);
    strut(group, `StringerB_${f}_R`, [bx + 0.56, y + FH / 2 - 0.14, zm(zLand)], [bx + 0.56, y + FH - 0.14, zm(hole.z1)], 0.035, metal);

    // поручни вдоль маршей
    strut(group, `HandrailA_${f}`, [ax + 0.63, y + 0.95, zm(hole.z1)], [ax + 0.63, y + FH / 2 + 0.95, zm(zLand)], 0.022, metal);
    strut(group, `HandrailB_${f}`, [bx + 0.63, y + FH / 2 + 0.95, zm(zLand)], [bx + 0.63, y + FH - 0.05, zm(hole.z1)], 0.022, metal);
    add(group, pipe(0.95, 0.022, 'y', metal, 1), `RailPostA_${f}`, ax + 0.63, y + 0.47, zm(hole.z1));
    add(group, pipe(0.95, 0.022, 'y', metal, 1), `RailPostB_${f}`, bx + 0.63, y + FH / 2 + 0.47, zm(zLand));

    // ограждение проёма сбоку; со стороны комнаты — открытый вход на лестницу
    const g1 = glassPanel(0.04, 1.0, hole.z1 - hole.z0, hole.x1, y + 0.5, (hole.z0 + hole.z1) / 2, null, glass);
    g1.name = `HoleGlass_${f}`;
    group.add(g1);
    add(group, pipe(hole.z1 - hole.z0, 0.025, 'z', metal, 1), `HoleRail_${f}`, hole.x1, y + 1.02, (hole.z0 + hole.z1) / 2);
  };

  const fitout = (f) => {
    const y = f * FH;
    const coreX = W / 2;
    const coreZ = D / 2;
    const coreS = 3.0;
    const lightY = y + FH - 0.16;

    // лифтовое ядро
    add(group, slab(coreS, FH - 0.15, coreS, metal, 1), `Core_${f}`, coreX, y + (FH - 0.15) / 2, coreZ);
    for (const dir of [-1, 1]) {
      const z = coreZ + dir * (coreS / 2 + 0.03);
      add(group, slab(1.4, 2.3, 0.07, surf, 1), `CoreFrame_${f}_${dir > 0 ? 'B' : 'F'}`, coreX, y + 1.15, z);
      add(group, slab(1.1, 2.05, 0.05, metal, 1), `CoreDoor_${f}_${dir > 0 ? 'B' : 'F'}`, coreX, y + 1.02, z + dir * 0.05);
      add(group, slab(1.2, 0.05, 0.05, neon, 1), `CoreNeon_${f}_${dir > 0 ? 'B' : 'F'}`, coreX, y + 2.42, z + dir * 0.06);
    }

    // ---- жилой этаж: квартиры у заднего фасада (их видно в «Срез») ----
    if (o.apartments) {
      const band = 3.2;
      const ax = hole.x1 + 0.25;          // правее лестничного проёма
      const az = D - band - 0.15;        // у заднего фасада
      const rf = createResidentialFloor({
        width: W - ax - 0.25, depth: band, height: FH - 0.5,
        seed: o.seed * 17 + f * 5 + 1,
        mix: f % 3 === 2 ? 'service' : 'living',
        maxRooms: f % 3 === 2 ? 2 : 3,
        doorSide: 'front',
      }, materials);
      rf.name = `Residential_${f}`;
      rf.position.set(ax, y, az);
      group.add(rf);
    } else {
      // перегородки комнат справа
      const px = W * 0.63;
      const pz = D * 0.52;
      add(group, slab(0.1, 2.55, pz * 0.5 - 0.5, surf, 2), `PartA_${f}`, px, y + 1.275, 0.3 + (pz * 0.5 - 0.5) / 2);
      add(group, slab(0.1, 2.55, pz - (pz * 0.5 + 0.45), surf, 2), `PartA2_${f}`, px, y + 1.275, (pz * 0.5 + 0.45) + (pz - (pz * 0.5 + 0.45)) / 2);
      add(group, slab(W - px - 0.3, 2.55, 0.1, surf, 2), `PartB_${f}`, px + (W - px - 0.3) / 2, y + 1.275, pz);

      // дверная рама в проёме перегородки
      const gz0 = pz * 0.5 - 0.5;
      const gz1 = pz * 0.5 + 0.45;
      add(group, slab(0.14, 2.25, 0.1, metal, 1), `DoorPost_${f}_A`, px, y + 1.125, gz0);
      add(group, slab(0.14, 2.25, 0.1, metal, 1), `DoorPost_${f}_B`, px, y + 1.125, gz1);
      add(group, slab(0.14, 0.14, gz1 - gz0, metal, 1), `DoorTop_${f}`, px, y + 2.18, (gz0 + gz1) / 2);
    }

    const px = W * 0.63;
    const pz = D * 0.52;

    // навигационная разметка пола
    add(group, slab(2.6, 0.02, 0.08, neon, 1), `FloorGuide_${f}_A`, W * 0.33, y + 0.02, D - 1.3);
    add(group, slab(0.08, 0.02, 3.2, neon, 1), `FloorGuide_${f}_B`, coreX - 2.1, y + 0.02, coreZ);

    // скамья в комнате
    add(group, slab(1.5, 0.12, 0.5, metal, 1), `Bench_${f}`, px + 1.6, y + 0.42, pz - 0.5);
    for (const sx of [-1, 1]) {
      add(group, slab(0.08, 0.36, 0.42, metal, 1), `BenchLeg_${f}_${sx}`, px + 1.6 + sx * 0.6, y + 0.18, pz - 0.5);
    }
    // панель-экран над скамьёй и неоновая линия стены
    add(group, slab(0.9, 0.5, 0.03, neon, 1), `Screen_${f}`, px + 1.6, y + 1.45, pz - 0.09);
    add(group, slab(W - px - 0.5, 0.03, 0.03, neon, 1), `NeonLine_${f}`,
      px + (W - px) / 2, y + 1.2, pz - 0.08);
    // неоновая кромка площадки лестницы
    add(group, slab(2.5, 0.03, 0.05, neon, 1), `LandingNeon_${f}`,
      (hole.x0 + hole.x1) / 2, y + FH / 2 + 0.02, hole.z0 + 0.78);

    // потолочные светильники
    add(group, slab(0.14, 0.04, 2.4, neon, 1), `Light_${f}_L`, coreX - 2.4, lightY, coreZ);
    add(group, slab(0.14, 0.04, 2.4, neon, 1), `Light_${f}_R`, coreX + 2.4, lightY, coreZ);
    add(group, slab(2.4, 0.04, 0.14, neon, 1), `Light_${f}_Room`,
      (px + W - 0.3) / 2, lightY, o.apartments ? pz - 0.9 : pz / 2);

    // консоль на ядре
    add(group, slab(0.06, 0.9, 0.9, metal, 1), `Console_${f}`, coreX + coreS / 2 + 0.06, y + 1.3, coreZ);
    add(group, slab(0.02, 0.5, 0.68, neon, 1), `ConsoleScreen_${f}`, coreX + coreS / 2 + 0.1, y + 1.35, coreZ);

    /* ---------------- детализация фасадного холла ---------------- */
    // рабочая зона перед лифтовым ядром: стойка ресепшн, автоматы,
    // рабочие места со стульями, световые ленты, кабельный лоток, трубы.
    if (o.hall) {
      const zCore = coreZ - coreS / 2;                 // лицевая грань ядра
      const service = o.apartments && f % 3 === 2;     // служебный этаж

      // стойка ресепшн справа от лифтовых дверей
      const cLen = Math.min(2.6, W - coreX - 1.3);
      if (cLen > 0.9) {
        const cx0 = coreX + 1.0;
        add(group, slab(cLen, 1.02, 0.55, metal, 1), `Counter_${f}`, cx0 + cLen / 2, y + 0.51, zCore - 0.3);
        add(group, slab(cLen - 0.3, 0.035, 0.44, neon, 1), `CounterNeon_${f}`, cx0 + cLen / 2, y + 1.06, zCore - 0.29);
        add(group, slab(0.85, 0.5, 0.04, neon, 1), `CounterScreen_${f}`, cx0 + cLen / 2, y + 1.62, zCore - 0.03);
      }

      if (service) {
        // служебный этаж: стеллаж с коробками и ящики/бочки
        const sh = shelving(materials, { w: 1.5, h: 1.9, d: 0.45, levels: 3, boxes: true, seed: o.seed + f });
        sh.name = `HallShelf_${f}`;
        sh.position.set(W - 1.95, y, 0.95);
        group.add(sh);
        const cr = crates(materials, { count: 3, seed: o.seed * 3 + f });
        cr.name = `HallCrates_${f}`;
        cr.position.set(0.7, y, 2.2);
        group.add(cr);
      } else {
        // торговый автомат у фасада
        const vend = createVending({ body: 'metal', seed: o.seed + f * 3 }, materials);
        vend.name = `HallVending_${f}`;
        vend.position.set(W - 1.15, y, 0.85);
        group.add(vend);

        // рабочие столы: со стульями, экраном и неоновой клавиатурой
        for (let i = 0; i < 2; i++) {
          const dx = 1.05 + i * 1.55;
          const dk = desk(materials, { w: 1.15, d: 0.55, chair: true });
          dk.name = `HallDesk_${f}_${i}`;
          dk.position.set(dx, y, 0.5);
          group.add(dk);
          add(group, slab(0.55, 0.34, 0.04, neon, 1), `HallMonitor_${f}_${i}`, dx, y + 0.96, 0.32);
          add(group, slab(0.7, 0.02, 0.22, neon, 1), `HallKeys_${f}_${i}`, dx, y + 0.775, 0.5);
        }
      }

      // потолок: поперечные световые ленты + кабельный лоток вдоль ядра
      for (const z of [1.35, 2.55]) {
        add(group, slab(W - 1.7, 0.04, 0.14, neon, 1), `HallLight_${f}_${z.toFixed(2)}`, W / 2, lightY, z);
      }
      add(group, slab(coreS + 2.2, 0.16, 0.2, metal, 1), `HallDuct_${f}`, coreX + 1.1, lightY, zCore - 0.12);

      // стояк труб у западной стены с отводом вдоль фасада
      add(group, pipe(FH - 0.6, 0.05, 'y', metal, 1), `HallRiser_${f}`, 0.4, y + (FH - 0.6) / 2 + 0.15, zCore - 0.2);
      add(group, pipe(zCore - 0.35, 0.035, 'z', metal, 1), `HallPipe_${f}`, 0.4, y + FH - 0.55, (0.35 + zCore) / 2);
      add(group, slab(0.18, 0.3, 0.24, metal, 1), `HallBox_${f}`, 0.4, y + FH - 0.75, zCore - 0.2);
    }
  };

  for (let f = 0; f < floors; f++) {
    const y = f * FH;
    deck(y, f, o.interior && f > 0);
    if (o.interior) {
      stairs(f);
      fitout(f);
    }
  }

  /* ------------------------------------------------------------ балконы -- */
  const balconyEvery = Math.max(0, Math.round(o.balconyEvery));
  if (balconyEvery > 0) {
    const bw = Math.min(W * 0.62, 6.2);
    const bd = 1.9;
    const bx = W / 2;
    for (const side of [-1, 1]) {
      if (o.cutaway && side > 0) continue;
      const zFace = side < 0 ? 0 : D;
      const zc = side < 0 ? -bd / 2 : D + bd / 2;
      const zOuter = side < 0 ? -bd : D + bd;
      const zRail = zOuter - side * 0.02;
      const tag = side < 0 ? 'F' : 'B';

      for (let f = balconyEvery - 1; f < floors; f += balconyEvery) {
        const by = f * FH;
        add(group, slab(bw, 0.22, bd, surf, 2), `Balcony_${f}_${tag}`, bx, by - 0.11, zc);

        const front = glassPanel(bw, 1.05, 0.04, bx, by + 0.52, zRail, null, glass);
        front.name = `BalconyGlass_${f}_${tag}`;
        group.add(front);
        for (const sx of [-1, 1]) {
          const pane = glassPanel(0.04, 1.05, bd - 0.06, bx + sx * bw / 2, by + 0.52, zc, null, glass);
          pane.name = `BalconyGlassSide_${f}_${tag}_${sx}`;
          group.add(pane);
        }
        add(group, pipe(bw, 0.03, 'x', metal, 1), `BalconyRail_${f}_${tag}`, bx, by + 1.07, zRail);
        for (const sx of [-1, 1]) {
          add(group, pipe(bd, 0.025, 'z', metal, 1), `BalconySideRail_${f}_${tag}_${sx}`,
            bx + sx * bw / 2, by + 1.07, zc);
        }
        add(group, slab(bw - 0.3, 0.04, 0.04, neon, 1), `BalconyNeon_${f}_${tag}`,
          bx, by - 0.24, zOuter - side * 0.04);

        // дверь-шлюз на фасаде
        add(group, slab(1.35, 2.3, 0.12, metal, 1), `BalconyDoorFrame_${f}_${tag}`,
          bx, by + 1.12, zFace + side * 0.07);
        add(group, slab(1.05, 2.05, 0.05, surf, 2), `BalconyDoor_${f}_${tag}`,
          bx, by + 1.02, zFace + side * 0.12);
        add(group, slab(0.95, 0.04, 0.04, neon, 1), `BalconyDoorNeon_${f}_${tag}`,
          bx, by + 2.32, zFace + side * 0.14);
        add(group, slab(0.16, 0.16, 0.16, neon, 1), `BalconyLight_${f}_${tag}`,
          bx + bw / 2 - 0.2, by + 0.12, zOuter - side * 0.15);

        // навес над балконом — крытый балкон: плита под следующим этажом + стойки
        if (o.balconyRoof) {
          const roofY = FH - 0.29;   // центр навеса над плитой балкона
          add(group, slab(bw + 0.3, 0.14, bd + 0.3, surf, 2), `BalconyRoof_${f}_${tag}`,
            bx, by + roofY, zc + side * 0.15);
          const ph = roofY - 0.07;   // стойки от плиты балкона до навеса
          for (const sx of [-1, 1]) {
            add(group, slab(0.09, ph, 0.09, metal, 1), `BalconyRoofPost_${f}_${tag}_${sx}`,
              bx + sx * (bw / 2 - 0.05), by + ph / 2, zOuter - side * 0.08);
          }
        }
      }
    }
  }

  /* -------------------------------------------------------------- вход -- */
  for (const side of [-1, 1]) {
    if (o.cutaway && side > 0) continue;
    const zFace = side < 0 ? 0 : D;
    const tag = side < 0 ? 'F' : 'B';
    add(group, slab(2.6, 0.24, 1.5, metal, 1), `EntryCanopy_${tag}`, W / 2, 2.95, zFace + side * 0.75);
    add(group, slab(2.45, 2.7, 0.12, metal, 1), `EntryFrame_${tag}`, W / 2, 1.35, zFace + side * 0.06);
    const entry = glassPanel(2.1, 2.35, 0.06, W / 2, 1.2, zFace + side * 0.13, null, glass);
    entry.name = `EntryGlass_${tag}`;
    group.add(entry);
    add(group, slab(2.2, 0.05, 0.05, neon, 1), `EntryNeon_${tag}`, W / 2, 2.74, zFace + side * 0.15);
  }

  /* -------------------------------------------------------------- крыша -- */
  deck(H, 'roof', o.interior);
  // парапет + неон
  for (const [w, d, x, z] of [[W, 0.14, W / 2, 0.07], [W, 0.14, W / 2, D - 0.07], [0.14, D, 0.07, D / 2], [0.14, D, W - 0.07, D / 2]]) {
    add(group, slab(w, 0.95, d, surf, 2), `RoofParapet_${x}_${z}`, x, H + 0.475, z);
    add(group, slab(w, 0.04, d, neon, 1), `RoofParapetNeon_${x}_${z}`, x, H + 0.97, z);
  }
  // ограждение лестничного проёма
  if (o.interior) {
    const hatch = glassPanel(0.04, 1.0, hole.z1 - hole.z0, hole.x1, H + 0.5, (hole.z0 + hole.z1) / 2, null, glass);
    hatch.name = 'RoofHatchGlass';
    group.add(hatch);
    add(group, pipe(hole.z1 - hole.z0, 0.025, 'z', metal, 1), 'RoofHatchRail', hole.x1, H + 1.02, (hole.z0 + hole.z1) / 2);
  }

  if (o.roofPad) {
    const px = W * 0.63;
    const pz = D * 0.45;
    const pr = Math.min(W, D) * 0.27;
    add(group, slab(pr * 2, 0.08, pr * 2, metal, 1), 'PadDeck', px, H + 0.05, pz);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(pr * 0.82, 0.05, 8, 32), neon);
    ring.rotation.x = -Math.PI / 2;
    add(group, ring, 'PadRing', px, H + 0.12, pz);
    add(group, slab(0.22, 0.03, 1.8, neon, 1), 'PadH_L', px - 0.85, H + 0.12, pz);
    add(group, slab(0.22, 0.03, 1.8, neon, 1), 'PadH_R', px + 0.85, H + 0.12, pz);
    add(group, slab(1.5, 0.03, 0.2, neon, 1), 'PadH_M', px, H + 0.12, pz);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      add(group, pipe(0.35, 0.03, 'y', metal, 1), `PadPost_${sx}_${sz}`, px + sx * pr * 0.8, H + 0.27, pz + sz * pr * 0.8);
      add(group, pipe(0.06, 0.05, 'y', neon, 1), `PadLight_${sx}_${sz}`, px + sx * pr * 0.8, H + 0.47, pz + sz * pr * 0.8);
    }
    // диспетчерская будка
    add(group, slab(1.3, 1.7, 1.3, metal, 1), 'PadBooth', px - pr - 0.9, H + 0.85, pz);
    const boothGlass = glassPanel(0.95, 0.7, 0.03, px - pr - 0.9, H + 1.15, pz - 0.66, null, glass);
    boothGlass.name = 'PadBoothGlass';
    group.add(boothGlass);
  }

  if (o.spire) {
    const sx = W * 0.16;
    const sz = D * 0.18;
    add(group, pipe(4.2, 0.06, 'y', metal, 1), 'Spire', sx, H + 2.1, sz);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.2, 8), metal);
    add(group, tip, 'SpireTip', sx, H + 4.6, sz);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), neon);
    add(group, beacon, 'Beacon', sx, H + 5.3, sz);
    for (let i = 0; i < 3; i++) {
      add(group, pipe(0.9, 0.02, 'x', metal, 1), `SpireArm_${i}`, sx, H + 3.4 + i * 0.4, sz);
    }
  }

  // вентиляция на крыше
  for (let i = 0; i < 2; i++) {
    add(group, pipe(0.7, 0.13, 'y', metal, 1), `RoofVent_${i}`, W * (0.2 + i * 0.15), H + 0.35, D * 0.8);
    add(group, pipe(0.2, 0.19, 'y', metal, 1), `RoofVentCap_${i}`, W * (0.2 + i * 0.15), H + 0.8, D * 0.8);
  }

  group.userData = { part: 'bld-scifi-tower', options: o, stats: partStats(group) };
  return group;
}

/* ====================================================== ПАРКОВКА ХОВЕРКАРОВ -- */

export const HOVER_PARKING_DEFAULTS = {
  levels: 3,          // число уровней
  levelHeight: 3.2,   // высота уровня, м
  width: 14,          // ширина, м
  depth: 12,          // глубина, м
  cars: 4,            // число ховеркаров
  roofPad: true,      // посадочная площадка на крыше
  rails: true,        // ограждения
  lights: true,       // разметка и маяки
  merge: true,        // слить меши по материалу (меньше объектов и draw call)
  seed: 5,
};

/** Ховеркар: корпус, кабина, четыре турбины и нижняя подсветка. */
function hoverCar(materials, name = 'HoverCar') {
  const metal = materials.metal || materials.frame;
  const glass = materials.glass;
  const neon = materials.neon;
  const g = new THREE.Group();
  g.name = name;

  add(g, new THREE.Mesh(chamferGeometry(1.7, 0.46, 2.7, 0.14), metal), 'Body', 0, 0.52, 0);
  add(g, new THREE.Mesh(chamferGeometry(1.25, 0.3, 0.7, 0.1), metal), 'Nose', 0, 0.44, 1.6);
  const canopy = glassPanel(1.0, 0.38, 1.35, 0, 0.86, -0.1, null, glass);
  canopy.name = 'Canopy';
  g.add(canopy);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const th = pipe(0.4, 0.16, 'y', neon, 1);
    th.castShadow = false;
    add(g, th, `Thruster_${sx}_${sz}`, sx * 0.62, 0.28, sz * 0.92);
    add(g, pipe(0.4, 0.2, 'y', metal, 1), `ThrusterRing_${sx}_${sz}`, sx * 0.62, 0.3, sz * 0.92);
  }
  const glow = slab(1.3, 0.04, 2.2, neon, 1);
  glow.castShadow = false;
  add(g, glow, 'Underglow', 0, 0.26, 0);
  add(g, slab(1.3, 0.06, 0.42, metal, 1), 'Spoiler', 0, 0.66, -1.32);
  add(g, slab(0.3, 0.04, 0.04, neon, 1), 'Light_L', -0.55, 0.46, 1.62);
  add(g, slab(0.3, 0.04, 0.04, neon, 1), 'Light_R', 0.55, 0.46, 1.62);
  return g;
}

/** Многоуровневая парковка: две палубы вдоль открытой шахты для залёта. */
export function createHoverParking(options = {}, materials) {
  const o = { ...HOVER_PARKING_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'HoverParking';

  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;
  const glass = materials.glass;
  const neon = materials.neon;
  const W = o.width;
  const D = o.depth;
  const LH = o.levelHeight;
  const levels = Math.max(1, Math.round(o.levels));
  const H = levels * LH;
  const rand = rng(o.seed);

  // центральная шахта-коридор (между палубами)
  const laneW = Math.min(4.2, W * 0.3);
  const laneX0 = (W - laneW) / 2;
  const laneX1 = laneX0 + laneW;
  const edge = 0.35;

  // колонны по краям шахты и внешним углам
  for (const x of [edge, laneX0, laneX1, W - edge]) {
    for (const z of [edge, D / 2, D - edge]) {
      add(group, slab(0.34, H, 0.34, metal, 1), `Column_${x.toFixed(1)}_${z.toFixed(1)}`, x, H / 2, z);
    }
  }

  // палубы
  const deck = (y, f) => {
    const th = 0.28;
    add(group, slab(laneX0, th, D, surf, 2), `Deck_L_${f}`, laneX0 / 2, y - th / 2, D / 2);
    add(group, slab(W - laneX1, th, D, surf, 2), `Deck_R_${f}`, laneX1 + (W - laneX1) / 2, y - th / 2, D / 2);
    // балки вдоль шахты
    add(group, slab(0.18, 0.35, D, metal, 1), `Beam_L_${f}`, laneX0, y - 0.3, D / 2);
    add(group, slab(0.18, 0.35, D, metal, 1), `Beam_R_${f}`, laneX1, y - 0.3, D / 2);
  };

  // площадки: по две на каждой палубе (2 палубы × 2 ряда)
  const padW = Math.min(4.0, laneX0 - edge - 0.3);
  const padD = 4.0;
  const padX = [(edge + laneX0) / 2, (laneX1 + W - edge) / 2];
  const padZ = [D * 0.3, D * 0.7];

  const pad = (x, z, y, f, i) => {
    add(group, slab(padW, 0.06, padD, metal, 1), `Pad_${f}_${i}`, x, y + 0.03, z);
    if (o.lights) {
      for (const dz of [-1, 1]) {
        add(group, slab(padW - 0.5, 0.02, 0.06, neon, 1), `PadLine_${f}_${i}_${dz}`, x, y + 0.075, z + dz * (padD / 2 - 0.3));
      }
      // зарядный пилон у внешнего края
      const px = x < W / 2 ? x - padW / 2 - 0.2 : x + padW / 2 + 0.2;
      add(group, pipe(0.9, 0.06, 'y', metal, 1), `Pylon_${f}_${i}`, px, y + 0.45, z);
      add(group, pipe(0.18, 0.09, 'y', neon, 1), `PylonLight_${f}_${i}`, px, y + 0.95, z);
    }
  };

  // ограждения
  const railing = (x, z, len, axis, f, y) => {
    if (!o.rails) return;
    const w = axis === 'x' ? len : 0.04;
    const d = axis === 'x' ? 0.04 : len;
    const g = glassPanel(w, 0.95, d, x, y + 0.48, z, null, glass);
    g.name = `RailGlass_${f}_${x.toFixed(1)}_${z.toFixed(1)}`;
    group.add(g);
    const rail = pipe(len, 0.025, axis, metal, 1);
    add(group, rail, `Rail_${f}_${x.toFixed(1)}_${z.toFixed(1)}`, x, y + 1.0, z);
  };

  for (let f = 0; f <= levels; f++) {
    const y = f * LH;
    if (f < levels) {
      deck(y, f);
      for (const x of padX) {
        for (const z of padZ) {
          pad(x, z, y, f, `${x.toFixed(1)}_${z.toFixed(1)}`);
        }
      }
      // неон по краям шахты
      for (const x of [laneX0, laneX1]) {
        add(group, slab(0.05, 0.04, D - 0.8, neon, 1), `LaneNeon_${f}_${x.toFixed(1)}`, x, y + 0.05, D / 2);
      }
      // ограждения: торцы каждой палубы, внешние борта и края шахты
      for (const [cx, half] of [[(edge + laneX0) / 2, (laneX0 - edge - 0.2) / 2],
        [(laneX1 + W - edge) / 2, (W - edge - laneX1 - 0.2) / 2]]) {
        railing(cx, edge, half * 2, 'x', f, y);
        railing(cx, D - edge, half * 2, 'x', f, y);
      }
      railing(edge, D / 2, D - 0.6, 'z', f, y);
      railing(W - edge, D / 2, D - 0.6, 'z', f, y);
      railing(laneX0, D / 2, D - 0.8, 'z', f, y);
      railing(laneX1, D / 2, D - 0.8, 'z', f, y);
    } else {
      // крыша только над палубами — шахта остаётся открытой сверху
      add(group, slab(laneX0, 0.28, D, surf, 2), 'RoofDeck_L', laneX0 / 2, y - 0.14, D / 2);
      add(group, slab(W - laneX1, 0.28, D, surf, 2), 'RoofDeck_R', laneX1 + (W - laneX1) / 2, y - 0.14, D / 2);
      for (const [w, d, x, z] of [[laneX0, 0.12, laneX0 / 2, 0.06], [laneX0, 0.12, laneX0 / 2, D - 0.06],
        [W - laneX1, 0.12, laneX1 + (W - laneX1) / 2, 0.06], [W - laneX1, 0.12, laneX1 + (W - laneX1) / 2, D - 0.06],
        [0.12, D, 0.06, D / 2], [0.12, D, W - 0.06, D / 2]]) {
        add(group, slab(w, 0.9, d, metal, 1), `RoofParapet_${x}_${z}`, x, y + 0.45, z);
        add(group, slab(w, 0.035, d, neon, 1), `RoofParapetNeon_${x}_${z}`, x, y + 0.92, z);
      }
    }
  }

  // вертикальные маяки шахты
  for (const x of [laneX0, laneX1]) {
    for (const z of [edge, D - edge]) {
      add(group, slab(0.05, H, 0.05, neon, 1), `LaneBeacon_${x.toFixed(1)}_${z.toFixed(1)}`, x, H / 2, z);
    }
  }

  // ховеркары на площадках (детерминированно)
  const cars = Math.max(0, Math.round(o.cars));
  const slots = [];
  for (let f = 0; f < levels; f++) {
    for (const x of padX) {
      for (const z of padZ) slots.push({ f, x, z });
    }
  }
  const order = slots.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let i = 0; i < Math.min(cars, slots.length); i++) {
    const s = slots[order[i]];
    const car = hoverCar(materials, `HoverCar_${i}`);
    const flip = rand() < 0.5;
    car.position.set(s.x + (rand() - 0.5) * 0.3, s.f * LH + 0.1, s.z + (rand() - 0.5) * 0.4);
    car.rotation.y = (flip ? -1 : 1) * Math.PI / 2 + (rand() - 0.5) * 0.1;
    group.add(car);
  }

  // посадочная площадка на крыше правой палубы
  if (o.roofPad) {
    const px = (laneX1 + W - edge) / 2;
    const pz = D / 2;
    const pr = Math.min(laneX0 - edge, D * 0.24);
    add(group, slab(pr * 2, 0.06, pr * 2, metal, 1), 'RoofPadDeck', px, H + 0.03, pz);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(pr * 0.78, 0.05, 8, 32), neon);
    ring.rotation.x = -Math.PI / 2;
    add(group, ring, 'RoofPadRing', px, H + 0.1, pz);
    add(group, slab(0.2, 0.03, 1.5, neon, 1), 'RoofPadH_L', px - 0.72, H + 0.1, pz);
    add(group, slab(0.2, 0.03, 1.5, neon, 1), 'RoofPadH_R', px + 0.72, H + 0.1, pz);
    add(group, slab(1.25, 0.03, 0.18, neon, 1), 'RoofPadH_M', px, H + 0.1, pz);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      add(group, pipe(0.3, 0.03, 'y', metal, 1), `RoofLightPost_${sx}_${sz}`, px + sx * pr * 0.78, H + 0.25, pz + sz * pr * 0.78);
      add(group, pipe(0.06, 0.05, 'y', neon, 1), `RoofLight_${sx}_${sz}`, px + sx * pr * 0.78, H + 0.42, pz + sz * pr * 0.78);
    }
    // диспетчерская
    add(group, slab(1.4, 1.6, 1.4, metal, 1), 'ControlBooth', W * 0.16, H + 0.8, D * 0.16);
    const bg = glassPanel(1.0, 0.65, 0.03, W * 0.16, H + 1.05, D * 0.16 - 0.71, null, glass);
    bg.name = 'ControlBoothGlass';
    group.add(bg);
  }

  group.userData = { part: 'bld-hover-parking', options: o, stats: partStats(group) };
  return group;
}

/* ============================================================ ПЕРЕХОД -- */

export const SKYBRIDGE_DEFAULTS = {
  length: 10,        // длина перехода, м
  width: 2.6,        // ширина, м
  height: 2.9,       // высота, м
  supports: 0,       // число опор (0 — мост висит между зданиями)
  neon: true,
  seed: 3,
};

/** Закрытый переход: стеклянная труба на металлическом каркасе. */
export function createSkybridge(options = {}, materials) {
  const o = { ...SKYBRIDGE_DEFAULTS, ...options };
  const group = new THREE.Group();
  group.name = 'Skybridge';

  const surf = materials.surface || materials.frame;
  const metal = materials.metal || materials.frame;
  const glass = materials.glass;
  const neon = materials.neon;
  const L = o.length;
  const Wd = o.width;
  const Ht = o.height;

  // пол на уровне origin (верх плиты = y 0), потолок сверху
  add(group, slab(L, 0.18, Wd, metal, 1), 'Floor', L / 2, -0.09, 0);
  add(group, slab(L, 0.12, Wd + 0.16, metal, 1), 'Roof', L / 2, Ht, 0);
  // разметка пола
  for (const z of [-Wd / 2 + 0.28, Wd / 2 - 0.28]) {
    add(group, slab(L - 0.4, 0.02, 0.06, neon, 1), `FloorStrip_${z > 0 ? 'R' : 'L'}`, L / 2, 0.02, z);
  }

  // стеклянные стены
  for (const z of [-Wd / 2, Wd / 2]) {
    const g = glassPanel(L - 0.1, Ht - 0.2, 0.05, L / 2, Ht / 2, z, null, glass);
    g.name = `Glass_${z > 0 ? 'R' : 'L'}`;
    group.add(g);
  }

  // рёбра
  const ribs = Math.max(2, Math.round(L / 2.4));
  for (let i = 0; i <= ribs; i++) {
    const x = (L * i) / ribs;
    for (const z of [-Wd / 2, Wd / 2]) {
      add(group, slab(0.12, Ht, 0.16, metal, 1), `RibPost_${i}_${z > 0 ? 'R' : 'L'}`, x, Ht / 2, z);
    }
    add(group, slab(0.12, 0.14, Wd + 0.2, metal, 1), `RibTop_${i}`, x, Ht - 0.02, 0);
  }

  // неон по краям крыши
  if (o.neon) {
    for (const z of [-Wd / 2 - 0.05, Wd / 2 + 0.05]) {
      add(group, slab(L - 0.2, 0.06, 0.06, neon, 1), `NeonRoof_${z > 0 ? 'R' : 'L'}`, L / 2, Ht + 0.075, z);
      // светящаяся линия по стене изнутри
      add(group, slab(L - 0.8, 0.05, 0.03, neon, 1), `NeonWall_${z > 0 ? 'R' : 'L'}`,
        L / 2, 0.45, z - Math.sign(z) * 0.09);
    }
    // непрерывная потолочная лента
    add(group, slab(L - 0.6, 0.04, 0.12, neon, 1), 'CeilingStrip', L / 2, Ht - 0.09, 0);
  }

  // порталы по концам: стойки + ригель, проход остаётся открытым
  for (const [x, side] of [[0, 'L'], [L, 'R']]) {
    for (const z of [-Wd / 2 - 0.1, Wd / 2 + 0.1]) {
      add(group, slab(0.3, Ht + 0.35, 0.24, surf, 2), `PortalPost_${side}_${z > 0 ? 'R' : 'L'}`,
        x, (Ht + 0.35) / 2, z);
    }
    add(group, slab(0.3, 0.35, Wd + 0.44, surf, 2), `PortalTop_${side}`, x, Ht + 0.17, 0);
  }

  // опоры
  const supports = Math.max(0, Math.round(o.supports));
  for (let i = 0; i < supports; i++) {
    const x = (L * (i + 1)) / (supports + 1);
    add(group, pipe(Ht, 0.16, 'y', metal, 1), `Support_${i}`, x, -Ht / 2, 0);
    add(group, slab(1.0, 0.18, 1.0, surf, 2), `SupportBase_${i}`, x, -Ht + 0.09, 0);
    add(group, slab(0.2, 0.2, Wd + 0.4, metal, 1), `SupportHead_${i}`, x, -0.05, 0);
  }

  group.userData = { part: 'bld-skybridge', options: o, stats: partStats(group) };
  return group;
}
