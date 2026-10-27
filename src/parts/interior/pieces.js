// ОТДЕЛЬНЫЕ МОДУЛИ МЕБЕЛИ — та же мебель, что и в квартирах (apt-*), но как
// самостоятельные партии каталога: ставятся в пустые модули, на палубы и в
// ховер-паркинг. Origin: кровать/стол/диван — центр на полу; стеллаж и
// серверная — левый передний угол; панель — центр на стойке.

import * as THREE from 'three';

import { partStats, add, chamferGeometry } from '../shared.js';
import {
  bed, desk, kitchen, sofa, shelving, serverRack, crates, screen,
} from './furniture.js';

/** Кровать-койка. Origin — центр на полу, изголовье в −Z. */
export const FURN_BED_DEFAULTS = { w: 0.95, l: 2.0 };

export function createFurnBed(options = {}, materials) {
  const o = { ...FURN_BED_DEFAULTS, ...options };
  const g = bed(materials, { w: Math.max(0.7, o.w), l: Math.max(1.2, o.l) });
  g.name = 'Furn_Bed';
  g.userData = { part: 'furn-bed', options: o, stats: partStats(g) };
  return g;
}

/** Стол с креслом. Origin — центр столешницы на полу, кресло в +Z. */
export const FURN_DESK_DEFAULTS = { w: 1.2, d: 0.6, h: 0.75, chair: true };

export function createFurnDesk(options = {}, materials) {
  const o = { ...FURN_DESK_DEFAULTS, ...options };
  const g = desk(materials, { w: o.w, d: o.d, h: o.h, chair: o.chair });
  g.name = 'Furn_Desk';
  g.userData = { part: 'furn-desk', options: o, stats: partStats(g) };
  return g;
}

/** Кухонный блок: тумбы, мойка, плита, холодильник. Origin — левый конец. */
export const FURN_KITCHEN_DEFAULTS = { len: 2.0, sink: true, hob: true, fridge: true };

export function createFurnKitchen(options = {}, materials) {
  const o = { ...FURN_KITCHEN_DEFAULTS, ...options };
  const g = kitchen(materials, { len: Math.max(0.6, o.len), sink: o.sink, hob: o.hob, fridge: o.fridge });
  g.name = 'Furn_Kitchen';
  g.userData = { part: 'furn-kitchen', options: o, stats: partStats(g) };
  return g;
}

/** Диван с подушками. Origin — центр на полу, посадка в +Z. */
export const FURN_SOFA_DEFAULTS = { w: 1.8 };

export function createFurnSofa(options = {}, materials) {
  const o = { ...FURN_SOFA_DEFAULTS, ...options };
  const g = sofa(materials, { w: Math.max(1.0, o.w) });
  g.name = 'Furn_Sofa';
  g.userData = { part: 'furn-sofa', options: o, stats: partStats(g) };
  return g;
}

/** Стеллаж с коробками. Origin — левый передний угол, глубина в +Z. */
export const FURN_SHELVING_DEFAULTS = { w: 1.2, h: 1.8, d: 0.45, levels: 3, boxes: true };

export function createFurnShelving(options = {}, materials) {
  const o = { ...FURN_SHELVING_DEFAULTS, ...options };
  const g = shelving(materials, {
    w: Math.max(0.4, o.w), h: Math.max(0.8, o.h), d: Math.max(0.25, o.d),
    levels: Math.max(2, Math.round(o.levels)), boxes: o.boxes, seed: 4,
  });
  g.name = 'Furn_Shelving';
  g.userData = { part: 'furn-shelving', options: o, stats: partStats(g) };
  return g;
}

/** Серверная стойка с неоновыми индикаторами. Origin — левый передний угол. */
export const FURN_SERVER_DEFAULTS = { h: 2.0, w: 0.6, d: 0.9, twin: false };

export function createFurnServer(options = {}, materials) {
  const o = { ...FURN_SERVER_DEFAULTS, ...options };
  const twin = !!o.twin && o.w > 0.7;
  const g = serverRack(materials, { h: Math.max(1.0, o.h), w: twin ? o.w / 2 : o.w, d: Math.max(0.4, o.d) });
  g.name = 'Furn_Server';
  if (twin) {
    const g2 = serverRack(materials, { h: o.h, w: o.w / 2, d: o.d });
    g2.name = 'Furn_Server_B';
    g2.position.set(o.w / 2, 0, 0);
    g.add(g2);
  }
  g.userData = { part: 'furn-server', options: o, stats: partStats(g) };
  return g;
}

/** Ящики и бочки. Origin — левый передний угол рассыпки. */
export const FURN_CRATES_DEFAULTS = { count: 4, scatter: 1.2 };

export function createFurnCrates(options = {}, materials) {
  const o = { ...FURN_CRATES_DEFAULTS, ...options };
  const g = crates(materials, { count: Math.max(1, Math.round(o.count)), seed: 2 });
  g.name = 'Furn_Crates';
  g.scale.set(Math.max(0.5, o.scatter), 1, Math.max(0.5, o.scatter));
  g.userData = { part: 'furn-crates', options: o, stats: partStats(g) };
  return g;
}

/** Плазменная панель на тумбе. Origin — низ тумбы, экран смотрит в −Z. */
export const FURN_SCREEN_DEFAULTS = { w: 1.2, h: 0.7, standH: 1.0 };

export function createFurnScreen(options = {}, materials) {
  const o = { ...FURN_SCREEN_DEFAULTS, ...options };
  const g = new THREE.Group();
  g.name = 'Furn_Screen';
  const metal = materials.metal || materials.frame;

  add(g, new THREE.Mesh(chamferGeometry(Math.max(0.4, o.w) * 0.6, Math.max(0.3, o.standH), 0.4, 0.012), metal),
    'Stand', 0, o.standH / 2, 0.04);
  add(g, new THREE.Mesh(chamferGeometry(Math.max(0.4, o.w) * 0.7, 0.05, 0.45, 0.01), metal),
    'StandFoot', 0, 0.025, 0.06);

  const tv = screen(materials, { w: Math.max(0.5, o.w), h: Math.max(0.3, o.h), glow: true });
  tv.position.set(0, o.standH + Math.max(0.3, o.h) / 2 + 0.04, 0);
  tv.name = 'Screen';
  g.add(tv);

  g.userData = { part: 'furn-screen', options: o, stats: partStats(g) };
  return g;
}
