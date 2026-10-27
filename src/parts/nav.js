// НАВИГАЦИОННЫЕ ПОДСКАЗКИ: какие поверхности партии проходимы для NPC/игрока.
//
// walkable — префиксы имён мешей, по которым строится навмеш (полы, настилы,
//           ступени, площадки);
// cover    — префиксы имён укрытий (парапеты, ограждения), за ними NPC прячутся.
//
// Попадают в catalog.json и в Unity-скрипт настройки навмеша
// (unity/MetalPartsNavSetup.cs). При слиянии мешей по материалу роль меша
// сохраняется в префиксе имени: Walkable_*, Cover_*, Detail_*.

export const NAV = {
  'bld-skyscraper': { walkable: ['Floor', 'Deck', 'Landing', 'LandingPad', 'BalconySlab', 'Balcony'], cover: ['Parapet', 'Rail'], keep: ['Wall', 'Partition'] },
  'bld-tower': { walkable: ['Floor', 'Deck', 'BalconySlab', 'Balcony'], cover: ['Parapet', 'Rail'], keep: ['Wall', 'Partition'] },
  'bld-scifi-tower': {
    walkable: ['Deck', 'Step', 'Landing', 'Balcony', 'PadDeck'],
    cover: ['Parapet', 'Rail', 'HoleRail', 'Handrail', 'BalconyRail', 'RoofParapet', 'Core'],
    keep: ['Wall', 'Partition'],
  },
  'bld-hover-parking': {
    walkable: ['Deck', 'Pad_', 'RoofPadDeck', 'RoofDeck'],
    cover: ['Rail', 'Pylon', 'RoofParapet'],
  },
  'bld-skybridge': { walkable: ['Floor'], cover: ['PortalPost', 'RibPost'] },
  'bld-district': { walkable: ['Road', 'Sidewalk', 'Deck', 'Floor'], cover: ['Rail', 'Parapet', 'Curb'] },
  'bld-parking': { walkable: ['Deck', 'Landing', 'Ramp'], cover: ['Rail', 'Parapet'] },
  'bld-ramp': { walkable: ['Ramp', 'Step'], cover: ['Rail'] },
  'bld-floor': { walkable: ['Deck'], cover: ['Parapet'] },
  'bld-roof': { walkable: ['Deck'], cover: ['Parapet'] },
  'bld-catwalk': { walkable: ['Deck'], cover: ['Rail', 'ToeBoard'] },
  'bld-balcony': { walkable: ['Deck'], cover: ['Rail', 'Handrail'] },
  'bld-street': { walkable: ['Road', 'Sidewalk'], cover: ['Curb'] },
  'bld-poly-shelter': { walkable: [], cover: [] },
  'bld-neon': { walkable: [], cover: [] },
  'bld-vending': { walkable: [], cover: [] },
};

/** Роль меша по его имени: проходимая поверхность, укрытие или деталь. */
export function navRole(name, nav) {
  if (!nav) return 'Detail';
  for (const p of nav.walkable || []) if (name.startsWith(p)) return 'Walkable';
  for (const p of nav.cover || []) if (name.startsWith(p)) return 'Cover';
  return 'Detail';
}
