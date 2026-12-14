// РЕЕСТР ПАРТИЙ — каталог всех конструкций библиотеки MetalParts.
//
// Каждая партия:
//   • create(options, materials) -> THREE.Group (конвенции в parts/shared.js);
//   • defaults  — значения по умолчанию;
//   • controls  — спецификация контролов UI (range | select | checkbox);
//     из неё и демо, и Unity-каталог берут список параметров;
//   • usesPanel — нужна ли партии панель-решётка (показывать переключатель «Панель»).
//
// catalog.json в Unity-пакете строится прямо из этого массива, поэтому
// список сборных конструкций в Unity всегда совпадает с демо.

import { FENCE_DEFAULTS, createFence } from './fence.js';
import { GATE_DEFAULTS, createGate } from './gate.js';
import { SLIDING_GATE_DEFAULTS, createSlidingGate } from './sliding-gate.js';
import { WALL_DEFAULTS, createWall } from './wall.js';
import { RAILING_DEFAULTS, createRailing } from './railing.js';
import { FRAME_DEFAULTS, createFrame } from './frame.js';
import { PERGOLA_DEFAULTS, createPergola } from './pergola.js';
import { TRUSS_DEFAULTS, createTruss } from './truss.js';
import { SHELTER_DEFAULTS, createShelter } from './shelter.js';
import { POST_DEFAULTS, createPost } from './post.js';
import { BOLLARD_DEFAULTS, createBollard } from './bollard.js';
import { BARRIER_DEFAULTS, createBarrier } from './barrier.js';
import { RACK_DEFAULTS, createRack } from './rack.js';
import { STAIR_DEFAULTS, createStair } from './stair.js';
import { FIRE_LADDER_DEFAULTS, createFireLadder } from './fire-ladder.js';
import { BENCH_DEFAULTS, createBench } from './bench.js';
import {
  WALL_MODULE_DEFAULTS, WINDOW_MODULE_DEFAULTS, DOOR_MODULE_DEFAULTS,
  CORNER_DEFAULTS, TRIM_DEFAULTS, SHUTTER_MODULE_DEFAULTS,
  createWallModule, createWindowModule, createDoorModule,
  createCornerModule, createTrimModule, createShutterModule,
} from './building/wall.js';
import {
  FLOOR_MODULE_DEFAULTS, ROOF_MODULE_DEFAULTS, GABLE_ROOF_DEFAULTS, BALCONY_MODULE_DEFAULTS,
  createFloorModule, createRoofModule, createGableRoofModule, createBalconyModule,
} from './building/slabs.js';
import {
  BUILD_STAIR_DEFAULTS, ELEVATOR_DEFAULTS, createBuildStair, createElevator,
} from './building/vertical.js';
import {
  COLUMN_MODULE_DEFAULTS, CATWALK_MODULE_DEFAULTS,
  createColumnModule, createCatwalkModule,
} from './building/structure.js';
import {
  NEON_MODULE_DEFAULTS, HVAC_MODULE_DEFAULTS, PIPE_MODULE_DEFAULTS,
  createNeonModule, createHvacModule, createPipeModule,
} from './building/fixtures.js';
import {
  PIPE_CORNER_DEFAULTS, createPipeCorner,
  WIRE_RUN_DEFAULTS, createWireRun,
  POLY_WALL_DEFAULTS, createPolyWall,
  PANEL_VENTS_DEFAULTS, createPanelVents,
} from './building/cyber.js';
import { TOWER_MODULE_DEFAULTS, createTowerModule } from './building/tower.js';
import {
  SCIFI_TOWER_DEFAULTS, createScifiTower,
  HOVER_PARKING_DEFAULTS, createHoverParking,
  SKYBRIDGE_DEFAULTS, createSkybridge,
} from './building/scifi.js';
import {
  POLY_PANEL_DEFAULTS, POLY_SHELTER_DEFAULTS, VENDING_DEFAULTS, BIN_DEFAULTS,
  CABLE_DEFAULTS, LAMP_DEFAULTS, STREET_DEFAULTS,
  BOOM_BARRIER_DEFAULTS, KIOSK_DEFAULTS,
  createPolyPanel, createPolyShelter, createVending, createBin, createCable, createLamp, createStreet,
  createBoomBarrier, createKiosk,
} from './building/props.js';
import {
  TREE_DEFAULTS, BILLBOARD_DEFAULTS, BUS_STOP_DEFAULTS,
  createTree, createBillboard, createBusStop,
} from './building/street.js';
import { DISTRICT_DEFAULTS, createDistrict } from './building/district.js';
import {
  SKYSCRAPER_DEFAULTS, PARKING_DEFAULTS, RAMP_DEFAULTS,
  createSkyscraper, createParking, createRamp,
} from './building/megastructure.js';
import {
  PIPE_RACK_DEFAULTS, AC_ARRAY_DEFAULTS, CHILLER_DEFAULTS, VENT_SHAFT_DEFAULTS,
  createPipeRack, createAcArray, createChiller, createVentShaft,
} from './building/utilities.js';
import {
  STUDIO_DEFAULTS, TWOROOM_DEFAULTS, LOFT_DEFAULTS, BATHROOM_MODULE_DEFAULTS,
  KITCHEN_MODULE_DEFAULTS, SERVER_ROOM_DEFAULTS, STORAGE_MODULE_DEFAULTS,
  SHOP_MODULE_DEFAULTS, GARAGE_MODULE_DEFAULTS,
  createStudio, createTwoRoom, createLoft, createBathroomModule,
  createKitchenModule, createServerRoom, createStorageModule,
  createShopModule, createGarageModule,
} from './interior/rooms.js';
import {
  CEILING_DEFAULTS, PARTITION_DEFAULTS, BEAM_DEFAULTS,
  createCeilingModule, createPartitionModule, createBeamModule,
} from './building/kit.js';
import {
  FURN_BED_DEFAULTS, FURN_DESK_DEFAULTS, FURN_KITCHEN_DEFAULTS, FURN_SOFA_DEFAULTS,
  FURN_SHELVING_DEFAULTS, FURN_SERVER_DEFAULTS, FURN_CRATES_DEFAULTS, FURN_SCREEN_DEFAULTS,
  createFurnBed, createFurnDesk, createFurnKitchen, createFurnSofa,
  createFurnShelving, createFurnServer, createFurnCrates, createFurnScreen,
} from './interior/pieces.js';

import { mergeByMaterial, partStats, applyWear } from './shared.js';
import { NAV } from './nav.js';

export { NAV };

const r = (key, label, min, max, step, fmt = 2) => ({ key, label, type: 'range', min, max, step, fmt });
const sel = (key, label, options) => ({ key, label, type: 'select', options });
const chk = (key, label) => ({ key, label, type: 'checkbox' });

export const PARTS = [
  /* ---------------------------------------------------------- Ограждение -- */
  {
    id: 'fence', group: 'Ограждение', label: 'Забор (секции с рамами)',
    create: createFence, defaults: FENCE_DEFAULTS, usesPanel: true,
    controls: [
      r('sections', 'Секций', 1, 8, 1, 0),
      r('sectionWidth', 'Длина секции, м', 1, 4, 0.25),
      r('height', 'Высота, м', 1.2, 2.5, 0.05),
      sel('layout', 'Раскладка', [
        ['straight', 'Прямая'], ['zigzag', 'Зигзаг ±30°'],
        ['L', 'Г-образная'], ['arc', 'Дуга'],
      ]),
      chk('startPost', 'Начальный столб (угол без двойного столба)'),
    ],
  },
  {
    id: 'gate', group: 'Ограждение', label: 'Калитка / ворота (распашные)',
    create: createGate, defaults: GATE_DEFAULTS, usesPanel: true,
    controls: [
      sel('leaves', 'Створок', [[1, '1 — калитка'], [2, '2 — ворота']]),
      r('leafWidth', 'Ширина створки, м', 0.5, 2.5, 0.05),
      r('height', 'Высота, м', 1.2, 2.5, 0.05),
      r('openAngle', 'Угол открытия, °', 0, 120, 1, 0),
    ],
  },
  {
    id: 'sliding-gate', group: 'Ограждение', label: 'Ворота откатные (ролики)',
    create: createSlidingGate, defaults: SLIDING_GATE_DEFAULTS, usesPanel: true,
    controls: [
      r('width', 'Ширина проёма, м', 1.5, 6, 0.25),
      r('height', 'Высота, м', 1.5, 2.5, 0.05),
      r('overhang', 'Вылет за проём, м', 0.2, 1.5, 0.05),
      r('openOffset', 'Сдвиг полотна, м', 0, 3, 0.1),
      sel('carts', 'Тележек', [[2, '2 (одна крайняя)'], [4, '4 (две)']]),
    ],
  },
  {
    id: 'wall', group: 'Ограждение', label: 'Стена-решётка (без оправы)',
    create: createWall, defaults: WALL_DEFAULTS, usesPanel: true,
    controls: [
      r('width', 'Ширина полотна, м', 0.5, 6, 0.25),
      r('height', 'Высота полотна, м', 1, 3, 0.1),
    ],
  },
  {
    id: 'railing', group: 'Ограждение', label: 'Ограждение террасы (поручень)',
    create: createRailing, defaults: RAILING_DEFAULTS, usesPanel: true,
    controls: [
      r('width', 'Длина, м', 0.5, 6, 0.25),
      r('height', 'Высота поручня, м', 0.8, 1.4, 0.05),
      r('balusters', 'Стоек', 2, 30, 1, 0),
      sel('infill', 'Заполнение', [['grate', 'Решётка'], ['bars', 'Прутки']]),
      sel('topRail', 'Поручень', [['round', 'Круглый'], ['box', 'Профильный']]),
    ],
  },

  /* ------------------------------------------------- Каркасы и навесы -- */
  {
    id: 'frame', group: 'Каркасы и навесы', label: 'Каркас (профтруба)',
    create: createFrame, defaults: FRAME_DEFAULTS,
    controls: [
      r('width', 'Пролёт, м', 1, 6, 0.25),
      r('depth', 'Глубина, м', 0.4, 3, 0.1),
      r('height', 'Высота, м', 1, 4, 0.1),
      r('bays', 'Рам вдоль пролёта', 1, 6, 1, 0),
      r('levels', 'Поясов', 2, 6, 1, 0),
      r('tubeSize', 'Профтруба, м', 0.04, 0.12, 0.01),
      chk('braces', 'Раскосы в плоскостях'),
      chk('crossBraces', 'Раскосы в плоскости кровли'),
      chk('basePlates', 'Фланцы с анкерами'),
      chk('gussets', 'Уголки в узлах'),
    ],
  },
  {
    id: 'pergola', group: 'Каркасы и навесы', label: 'Пергола / навес',
    create: createPergola, defaults: PERGOLA_DEFAULTS, usesPanel: true,
    controls: [
      r('width', 'Ширина, м', 1, 6, 0.25),
      r('depth', 'Глубина, м', 1, 4, 0.25),
      r('height', 'Высота стенки, м', 1.8, 3, 0.05),
      r('bays', 'Пролётов', 1, 6, 1, 0),
      sel('roof', 'Крыша', [['grate', 'Решётка'], ['none', 'Без кровли']]),
      r('slope', 'Наклон крыши, °', 0, 15, 0.5, 1),
    ],
  },
  {
    id: 'truss', group: 'Каркасы и навесы', label: 'Ферма (труба)',
    create: createTruss, defaults: TRUSS_DEFAULTS,
    controls: [
      r('span', 'Пролёт, м', 1, 8, 0.25),
      r('depth', 'Высота фермы, м', 0.2, 1.5, 0.05),
      sel('type', 'Тип', [['tri', 'Треугольная'], ['portal', 'П-образная']]),
      r('bays', 'Панелей', 2, 10, 1, 0),
      r('chordSize', 'Пояс, м', 0.04, 0.12, 0.01),
      r('webSize', 'Стержень, м', 0.03, 0.09, 0.005),
      r('spacing', 'Шаг ферм, м', 0, 3, 0.1),
    ],
  },
  {
    id: 'shelter', group: 'Каркасы и навесы', label: 'Навес / мусорная площадка',
    create: createShelter, defaults: SHELTER_DEFAULTS, usesPanel: true,
    controls: [
      r('bays', 'Отсеков', 1, 4, 1, 0),
      r('bayWidth', 'Ширина отсека, м', 0.6, 1.5, 0.05),
      r('depth', 'Глубина, м', 0.8, 2, 0.1),
      r('height', 'Высота, м', 1.8, 2.6, 0.05),
      sel('roof', 'Крыша', [['grate', 'Решётка'], ['panel', 'Сплошная']]),
      chk('backWall', 'Задняя стенка'),
      chk('frontRail', 'Переднее ограждение'),
      chk('sideWalls', 'Боковые стенки'),
    ],
  },

  /* ------------------------------------------------ Стойки и опоры -- */
  {
    id: 'post', group: 'Стойки и опоры', label: 'Столб / стойка (с фланцем)',
    create: createPost, defaults: POST_DEFAULTS,
    controls: [
      sel('shape', 'Профиль', [['square', 'Квадратная труба'], ['round', 'Круглая труба'], ['rect', 'Прямоугольная']]),
      r('size', 'Размер трубы, м', 0.04, 0.2, 0.01),
      r('height', 'Высота, м', 0.5, 3.5, 0.05),
      sel('cap', 'Заглушка', [['plate', 'Пластина'], ['cone', 'Конус'], ['none', 'Нет']]),
      chk('basePlate', 'Фланец'),
      sel('anchors', 'Анкеров', [[0, 'Нет'], [2, '2 болта'], [4, '4 болта']]),
      chk('base', 'Бетонный цоколь'),
    ],
  },
  {
    id: 'bollard', group: 'Стойки и опоры', label: 'Боллард (столбик)',
    create: createBollard, defaults: BOLLARD_DEFAULTS,
    controls: [
      r('height', 'Высота, м', 0.4, 1.2, 0.05),
      r('diameter', 'Диаметр, м', 0.06, 0.2, 0.01),
      sel('shape', 'Форма', [['round', 'Круглый'], ['square', 'Квадратный']]),
      sel('cap', 'Верх', [['dome', 'Купол'], ['flat', 'Плоский']]),
      chk('basePlate', 'Фланец с анкерами'),
      chk('band', 'Светоотражающая полоса'),
    ],
  },
  {
    id: 'barrier', group: 'Стойки и опоры', label: 'Барьер (отбойник)',
    create: createBarrier, defaults: BARRIER_DEFAULTS,
    controls: [
      r('length', 'Длина, м', 1, 4, 0.1),
      r('height', 'Высота, м', 0.4, 1, 0.05),
      r('tube', 'Диаметр трубы, м', 0.04, 0.1, 0.01),
      r('legs', 'Ножек', 2, 4, 1, 0),
      chk('bar', 'Нижний брусок'),
    ],
  },
  {
    id: 'rack', group: 'Стойки и опоры', label: 'Стеллаж (gondol)',
    create: createRack, defaults: RACK_DEFAULTS,
    controls: [
      r('bays', 'Пролётов', 1, 6, 1, 0),
      r('bayWidth', 'Ширина пролёта, м', 0.6, 1.5, 0.05),
      r('depth', 'Глубина, м', 0.4, 1.2, 0.05),
      r('height', 'Высота, м', 1, 3, 0.1),
      r('levels', 'Ярусов', 2, 6, 1, 0),
      chk('braces', 'Связи жёсткости'),
    ],
  },

  /* ------------------------------------------------- Доступ и лестницы -- */
  {
    id: 'stair', group: 'Доступ и лестницы', label: 'Лестница с перилами',
    create: createStair, defaults: STAIR_DEFAULTS,
    controls: [
      r('steps', 'Ступеней', 3, 16, 1, 0),
      r('stepHeight', 'Высота ступени, м', 0.14, 0.2, 0.005, 3),
      r('stepWidth', 'Ширина марша, м', 0.6, 1.2, 0.05),
      r('treadDepth', 'Проступь, м', 0.2, 0.35, 0.01),
      chk('railings', 'Перила'),
      chk('platform', 'Площадка наверху'),
    ],
  },
  {
    id: 'fire-ladder', group: 'Доступ и лестницы', label: 'Пожарная лестница',
    create: createFireLadder, defaults: FIRE_LADDER_DEFAULTS,
    controls: [
      r('height', 'Высота, м', 2, 12, 0.1),
      r('width', 'Ширина, м', 0.4, 0.8, 0.05),
      r('rungStep', 'Шаг перекладин, м', 0.2, 0.4, 0.01),
      chk('hoop', 'Дуги ограждения'),
      r('hoopRadius', 'Радиус дуги, м', 0.2, 0.6, 0.05),
      r('hoopStep', 'Шаг дуг, м', 0.6, 2, 0.1),
    ],
  },

  /* ------------------------------------------------------------- Мебель -- */
  {
    id: 'bench', group: 'Мебель', label: 'Скамейка / лавка',
    create: createBench, defaults: BENCH_DEFAULTS,
    controls: [
      r('length', 'Длина, м', 0.8, 2.5, 0.1),
      r('seatHeight', 'Высота сиденья, м', 0.35, 0.55, 0.01),
      r('seatDepth', 'Глубина сиденья, м', 0.35, 0.6, 0.01),
      r('slats', 'Ламелей', 3, 7, 1, 0),
      sel('slatMaterial', 'Ламели', [['wood', 'Дерево'], ['metal', 'Металл']]),
      chk('backrest', 'Спинка'),
    ],
  },
  {
    id: 'furn-bed', group: 'Мебель', label: 'Кровать-койка',
    create: createFurnBed, defaults: FURN_BED_DEFAULTS,
    controls: [
      r('w', 'Ширина, м', 0.7, 1.3, 0.05),
      r('l', 'Длина, м', 1.2, 2.2, 0.05),
    ],
  },
  {
    id: 'furn-desk', group: 'Мебель', label: 'Стол с креслом',
    create: createFurnDesk, defaults: FURN_DESK_DEFAULTS,
    controls: [
      r('w', 'Ширина стола, м', 0.8, 2, 0.05),
      r('d', 'Глубина стола, м', 0.4, 0.9, 0.05),
      r('h', 'Высота стола, м', 0.6, 1, 0.01),
      chk('chair', 'Кресло'),
    ],
  },
  {
    id: 'furn-kitchen', group: 'Мебель', label: 'Кухонный блок',
    create: createFurnKitchen, defaults: FURN_KITCHEN_DEFAULTS,
    controls: [
      r('len', 'Длина блока, м', 0.6, 3.6, 0.1),
      chk('sink', 'Мойка'),
      chk('hob', 'Плита'),
      chk('fridge', 'Холодильник'),
    ],
  },
  {
    id: 'furn-sofa', group: 'Мебель', label: 'Диван',
    create: createFurnSofa, defaults: FURN_SOFA_DEFAULTS,
    controls: [
      r('w', 'Длина, м', 1, 2.6, 0.1),
    ],
  },
  {
    id: 'furn-shelving', group: 'Мебель', label: 'Стеллаж с коробками',
    create: createFurnShelving, defaults: FURN_SHELVING_DEFAULTS,
    controls: [
      r('w', 'Ширина, м', 0.4, 2.5, 0.05),
      r('h', 'Высота, м', 0.8, 2.4, 0.05),
      r('d', 'Глубина, м', 0.25, 0.8, 0.05),
      r('levels', 'Полок', 2, 6, 1, 0),
      chk('boxes', 'Коробки'),
    ],
  },
  {
    id: 'furn-server', group: 'Мебель', label: 'Серверная стойка',
    create: createFurnServer, defaults: FURN_SERVER_DEFAULTS,
    controls: [
      r('h', 'Высота, м', 1, 2.4, 0.05),
      r('w', 'Ширина, м', 0.5, 1.4, 0.05),
      r('d', 'Глубина, м', 0.4, 1.2, 0.05),
      chk('twin', 'Две стойки рядом'),
    ],
  },
  {
    id: 'furn-crates', group: 'Мебель', label: 'Ящики и бочки',
    create: createFurnCrates, defaults: FURN_CRATES_DEFAULTS,
    controls: [
      r('count', 'Штук', 1, 8, 1, 0),
      r('scatter', 'Разброс, м', 0.5, 2.5, 0.1),
    ],
  },
  {
    id: 'furn-screen', group: 'Мебель', label: 'Плазменная панель на тумбе',
    create: createFurnScreen, defaults: FURN_SCREEN_DEFAULTS,
    controls: [
      r('w', 'Ширина панели, м', 0.5, 2.5, 0.05),
      r('h', 'Высота панели, м', 0.3, 1.4, 0.05),
      r('standH', 'Высота тумбы, м', 0.3, 1.6, 0.05),
    ],
  },

  /* ------------------------------------------- ЗДАНИЯ (киберпанк) --- */
  {
    id: 'bld-wall', group: 'Здания · киберпанк', label: 'Стена-модуль (проёмы и сетка окон)',
    create: createWallModule, defaults: WALL_MODULE_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина модуля, м', 1, 6, 0.25),
      r('height', 'Высота модуля, м', 2, 4, 0.25),
      r('thickness', 'Толщина, м', 0.1, 0.4, 0.05),
      sel('variant', 'Вариант', [
        ['grid', 'Сетка окон'], ['window', 'Проём под окно'], ['door', 'Дверной проём'], ['solid', 'Глухая'],
      ]),
      r('openW', 'Ширина окна (проёма), м', 0.4, 4, 0.05),
      r('openH', 'Высота окна (проёма), м', 0.4, 3, 0.05),
      r('openSill', 'Низ оконного проёма, м', 0, 2, 0.05),
      r('openX', 'Смещение проёма от центра, м', -2, 2, 0.05),
      r('doorW', 'Ширина дверного проёма, м', 0.7, 2.4, 0.05),
      r('doorH', 'Высота дверного проёма, м', 1.8, 3, 0.05),
      chk('fill', 'Вставлять окно/дверь сразу'),
      r('cols', 'Окон по горизонтали (сетка)', 0, 4, 1, 0),
      r('rows', 'Окон по вертикали (сетка)', 1, 3, 1, 0),
      r('sill', 'Подоконник, м', 0.3, 1.6, 0.05),
      r('litChance', 'Светящихся окон, %', 0, 100, 5, 0),
      chk('plinth', 'Металлический цоколь'),
      chk('duct', 'Вентиляционная труба'),
    ],
  },
  {
    id: 'bld-corner', group: 'Здания · киберпанк', label: 'Угловой блок стены',
    create: createCornerModule, defaults: CORNER_DEFAULTS, building: true,
    controls: [
      r('height', 'Высота, м', 2, 4, 0.25),
      r('thickness', 'Толщина, м', 0.1, 0.4, 0.05),
      r('legX', 'Крыло по X, м', 1, 6, 0.25),
      r('legZ', 'Крыло по Z, м', 1, 6, 0.25),
      chk('window', 'Окно в крыле по X'),
      chk('neon', 'Неон на внешнем ребре'),
    ],
  },
  {
    id: 'bld-trim', group: 'Здания · киберпанк', label: 'Нащельник / плинтус / отлив',
    create: createTrimModule, defaults: TRIM_DEFAULTS, building: true,
    controls: [
      sel('kind', 'Тип', [
        ['seam', 'Нащельник (вертикальный)'], ['skirting', 'Плинтус'], ['cornice', 'Отлив (карниз)'],
      ]),
      r('length', 'Длина, м', 0.3, 8, 0.25),
      r('height', 'Высота нащельника, м', 0.4, 3.2, 0.05),
      r('size', 'Ширина планки, м', 0.03, 0.25, 0.005),
      chk('rivets', 'Заклёпки'),
    ],
  },
  {
    id: 'bld-window', group: 'Здания · киберпанк', label: 'Оконный модуль',
    create: createWindowModule, defaults: WINDOW_MODULE_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 0.6, 3, 0.05),
      r('height', 'Высота, м', 0.6, 2.5, 0.05),
      sel('shape', 'Форма', [
        ['rect', 'Прямоугольное'], ['round', 'Круглое'], ['arched', 'Арочное'], ['ribbon', 'Ленточное'],
      ]),
      r('face', 'Вылет фланца, м', 0.05, 0.3, 0.005),
      chk('casing', 'Фланец-наличник'),
      chk('mullion', 'Средник'),
      chk('lit', 'Подсветка изнутри'),
      chk('sill', 'Подоконник'),
      chk('neonFrame', 'Неоновая окантовка'),
    ],
  },
  {
    id: 'bld-door', group: 'Здания · киберпанк', label: 'Дверной модуль (вход)',
    create: createDoorModule, defaults: DOOR_MODULE_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 0.8, 2, 0.05),
      r('height', 'Высота, м', 1.8, 2.6, 0.05),
      sel('kind', 'Тип', [
        ['single', 'Одностворчатая'], ['double', 'Двустворчатая'], ['sliding', 'Сдвижная'],
      ]),
      r('face', 'Вылет фланца, м', 0.05, 0.3, 0.005),
      chk('casing', 'Фланец-наличник'),
      chk('handle', 'Ручка'),
      chk('step', 'Ступенька'),
      chk('neonSign', 'Неоновая вывеска'),
      r('neonLength', 'Длина вывески, м', 0.6, 2.5, 0.1),
    ],
  },
  {
    id: 'bld-shutter', group: 'Здания · киберпанк', label: 'Рольставни / секционные ворота',
    create: createShutterModule, defaults: SHUTTER_MODULE_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 0.6, 6, 0.1),
      r('height', 'Высота, м', 0.8, 5, 0.1),
      sel('kind', 'Тип', [['roller', 'Рулонные'], ['sectional', 'Секционные']]),
      r('slatHeight', 'Высота ламели, м', 0.08, 0.4, 0.01),
      r('face', 'Вылет наличника, м', 0, 0.3, 0.005),
      chk('windows', 'Окно-вставка'),
      chk('handle', 'Ручка'),
      chk('neon', 'Неоновая полоса'),
    ],
  },
  {
    id: 'bld-floor', group: 'Здания · киберпанк', label: 'Плита перекрытия',
    create: createFloorModule, defaults: FLOOR_MODULE_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 1, 8, 0.25),
      r('depth', 'Глубина, м', 1, 8, 0.25),
      r('thickness', 'Толщина, м', 0.05, 0.5, 0.01),
      sel('edge', 'Кромка', [['none', 'Нет'], ['parapet', 'Парапет'], ['grate', 'Пруток']]),
      r('parapet', 'Высота парапета, м', 0.3, 1.4, 0.05),
      r('beams', 'Балок снизу', 0, 6, 1, 0),
      sel('hole', 'Проём', [['none', 'Нет'], ['stair', 'Под лестницу'], ['elevator', 'Под лифт']]),
      r('holeW', 'Ширина проёма, м', 0.4, 6, 0.1),
      r('holeD', 'Глубина проёма, м', 0.4, 6, 0.1),
      r('holeX', 'Смещение проёма X, м', 0, 6, 0.1),
      r('holeZ', 'Смещение проёма Z, м', 0, 6, 0.1),
      chk('holeRail', 'Ограждение проёма'),
    ],
  },
  {
    id: 'bld-roof', group: 'Здания · киберпанк', label: 'Кровля (парапет, вентиляция)',
    create: createRoofModule, defaults: ROOF_MODULE_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 1, 8, 0.25),
      r('depth', 'Глубина, м', 1, 8, 0.25),
      r('parapet', 'Парапет, м', 0, 1.6, 0.05),
      sel('hole', 'Проём', [['none', 'Нет'], ['stair', 'Под лестницу'], ['elevator', 'Под лифт']]),
      r('holeW', 'Ширина проёма, м', 0.4, 6, 0.1),
      r('holeD', 'Глубина проёма, м', 0.4, 6, 0.1),
      r('holeX', 'Смещение проёма X, м', 0, 6, 0.1),
      r('holeZ', 'Смещение проёма Z, м', 0, 6, 0.1),
      r('vents', 'Вентиляционных труб', 0, 6, 1, 0),
      r('antennaHeight', 'Высота антенны, м', 0.8, 5, 0.1),
      chk('antenna', 'Антенна'),
      chk('hatch', 'Люк'),
      chk('ac', 'Блок кондиционера'),
    ],
  },
  {
    id: 'bld-stair', group: 'Здания · киберпанк', label: 'Лестница на этаж',
    create: createBuildStair, defaults: BUILD_STAIR_DEFAULTS, building: true,
    controls: [
      r('storey', 'Высота этажа, м', 2.2, 4.5, 0.1),
      r('width', 'Ширина марша, м', 0.6, 2, 0.05),
      r('steps', 'Ступеней', 6, 24, 1, 0),
      r('treadDepth', 'Проступь, м', 0.2, 0.35, 0.01),
      r('holeD', 'Длина проёма, м', 1, 6, 0.1),
      r('holeW', 'Ширина проёма, м', 0.6, 3, 0.1),
      chk('railings', 'Перила'),
      chk('landing', 'Площадка в проёме'),
    ],
  },
  {
    id: 'bld-elevator', group: 'Здания · киберпанк', label: 'Лифтовая шахта',
    create: createElevator, defaults: ELEVATOR_DEFAULTS, building: true,
    controls: [
      r('storey', 'Высота этажа, м', 2.2, 4.5, 0.1),
      r('width', 'Ширина кабины, м', 0.8, 3, 0.1),
      r('depth', 'Глубина кабины, м', 0.8, 3, 0.1),
      r('doorW', 'Ширина дверей, м', 0.6, 1.6, 0.05),
      r('doorH', 'Высота дверей, м', 1.6, 2.6, 0.05),
      chk('glass', 'Стеклянные створки'),
      chk('callPanel', 'Панель вызова'),
      chk('railings', 'Ограждение проёма'),
    ],
  },
  {
    id: 'bld-gable-roof', group: 'Здания · киберпанк', label: 'Двускатная крыша',
    create: createGableRoofModule, defaults: GABLE_ROOF_DEFAULTS, building: true,
    controls: [
      sel('type', 'Тип крыши', [['gable', 'Двускатная'], ['mono', 'Односкатная'], ['hip', 'Вальмовая'], ['pyramid', 'Пирамидальная']]),
      r('width', 'Ширина, м', 1, 16, 0.25),
      r('depth', 'Глубина, м', 1, 16, 0.25),
      r('pitch', 'Высота конька, м', 0.4, 6, 0.1),
      r('overhang', 'Свес, м', 0, 1.5, 0.05),
    ],
  },
  {
    id: 'bld-column', group: 'Здания · киберпанк', label: 'Колонна',
    create: createColumnModule, defaults: COLUMN_MODULE_DEFAULTS, building: true,
    controls: [
      sel('shape', 'Форма', [['rect', 'Прямоугольная'], ['round', 'Круглая']]),
      r('size', 'Сечение, м', 0.2, 0.9, 0.05),
      r('height', 'Высота, м', 1, 6, 0.25),
      chk('base', 'База'),
      chk('capital', 'Капитель'),
      chk('neonStripe', 'Неоновая полоса'),
      chk('rust', 'Заклёпочные тяги'),
    ],
  },
  {
    id: 'bld-neon', group: 'Здания · киберпанк', label: 'Неоновая вывеска',
    create: createNeonModule, defaults: NEON_MODULE_DEFAULTS, building: true,
    controls: [
      sel('shape', 'Форма', [['tube', 'Трубка'], ['box', 'Плашка'], ['ring', 'Кольцо']]),
      r('length', 'Длина, м', 0.5, 4, 0.1),
      r('radius', 'Толщина трубки, м', 0.015, 0.08, 0.005, 3),
      chk('backing', 'Подложка'),
      chk('brackets', 'Кронштейны'),
    ],
  },
  {
    id: 'bld-hvac', group: 'Здания · киберпанк', label: 'Кондиционер / вентиляция',
    create: createHvacModule, defaults: HVAC_MODULE_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 0.5, 1.6, 0.05),
      r('height', 'Высота, м', 0.3, 1.2, 0.05),
      r('depth', 'Глубина, м', 0.2, 0.8, 0.05),
      r('fins', 'Рёбер', 0, 12, 1, 0),
      chk('fan', 'Вентилятор'),
      chk('drain', 'Дренаж'),
    ],
  },
  {
    id: 'bld-pipes', group: 'Здания · киберпанк', label: 'Трубы по стене',
    create: createPipeModule, defaults: PIPE_MODULE_DEFAULTS, building: true,
    controls: [
      sel('style', 'Вид разводки', [
        ['vertical', 'Вертикальный пучок'],
        ['vent', 'Вентиляция (гусак)'],
        ['manifold', 'Коллектор с веткой'],
        ['insulated', 'В изоляции'],
      ]),
      r('count', 'Труб', 1, 8, 1, 0),
      r('diameter', 'Диаметр, м', 0.05, 0.3, 0.01),
      r('spacing', 'Шаг, м', 0.1, 0.4, 0.01),
      r('length', 'Длина, м', 1, 6, 0.25),
      r('clamps', 'Хомутов', 0, 6, 1, 0),
      chk('fatPipe', 'Толстая труба'),
      chk('flanges', 'Фланцы'),
      chk('valves', 'Вентиль'),
    ],
  },
  {
    id: 'bld-pipe-corner', group: 'Инженерия', label: 'Угловая труба',
    create: createPipeCorner, defaults: PIPE_CORNER_DEFAULTS, building: true,
    controls: [
      r('height', 'Высота стояка, м', 0.5, 6, 0.25),
      r('diameter', 'Диаметр, м', 0.05, 0.3, 0.01),
      r('offset', 'Отступ от стен, м', 0.08, 0.4, 0.01),
      r('clamps', 'Пар хомутов', 1, 6, 1, 0),
      r('jog', 'Отвод у верха, м', 0, 2.5, 0.05),
      chk('insulated', 'В изоляции'),
      chk('valve', 'Вентиль'),
    ],
  },
  {
    id: 'bld-wire-run', group: 'Инженерия', label: 'Провода по стене',
    create: createWireRun, defaults: WIRE_RUN_DEFAULTS, building: true,
    controls: [
      sel('layout', 'Раскладка', [
        ['straight', 'Прямой участок'],
        ['corner', 'Угол (поворот на стену)'],
      ]),
      r('count', 'Проводов', 1, 8, 1, 0),
      r('length', 'Длина, м', 0.5, 8, 0.25),
      r('seg', 'Шаг креплений, м', 0.25, 2, 0.05),
      r('sag', 'Провис, м', 0, 0.15, 0.005),
      r('radius', 'Толщина, м', 0.005, 0.03, 0.001),
      chk('insulators', 'Изоляторы'),
      chk('conduit', 'Кабель-канал'),
    ],
  },
  {
    id: 'bld-poly-wall', group: 'Обшивка и панели', label: 'Полимерная стена',
    create: createPolyWall, defaults: POLY_WALL_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 1, 6, 0.25),
      r('height', 'Высота, м', 1, 6, 0.25),
      r('cols', 'Панелей по ширине', 1, 6, 1, 0),
      r('rows', 'Панелей по высоте', 1, 6, 1, 0),
      r('frameSize', 'Рамка, м', 0.02, 0.12, 0.005),
      r('neon', 'Светящихся вставок', 0, 8, 1, 0),
    ],
  },
  {
    id: 'bld-panel-vents', group: 'Обшивка и панели', label: 'Технологические панели',
    create: createPanelVents, defaults: PANEL_VENTS_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 0.8, 4, 0.1),
      r('height', 'Высота, м', 0.6, 3, 0.1),
      r('rows', 'Рядов решёток', 1, 4, 1, 0),
      r('slats', 'Жалюзи в решётке', 3, 14, 1, 0),
      r('hatches', 'Лючков', 0, 5, 1, 0),
      chk('neonStrip', 'Неоновая полоса'),
    ],
  },
  {
    id: 'bld-catwalk', group: 'Здания · киберпанк', label: 'Мостки (catwalk)',
    create: createCatwalkModule, defaults: CATWALK_MODULE_DEFAULTS, building: true,
    controls: [
      r('length', 'Длина, м', 1.5, 8, 0.25),
      r('width', 'Ширина, м', 0.6, 2, 0.05),
      r('railHeight', 'Высота перил, м', 0.7, 1.3, 0.05),
      chk('railings', 'Перила'),
      chk('ladder', 'Стремянка вниз'),
      chk('brackets', 'Кронштейны к стене'),
    ],
  },
  {
    id: 'bld-balcony', group: 'Здания · киберпанк', label: 'Балкон / козырёк',
    create: createBalconyModule, defaults: BALCONY_MODULE_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 1, 4, 0.1),
      r('depth', 'Глубина, м', 0.5, 2, 0.05),
      sel('kind', 'Тип', [['open', 'Открытый'], ['covered', 'Крытый']]),
      r('roofHeight', 'Высота навеса, м', 1.9, 3.2, 0.05),
      chk('glass', 'Боковые стекла (крытый)'),
      r('railHeight', 'Высота перил, м', 0.7, 1.3, 0.05),
      chk('railings', 'Ограждение'),
      chk('brackets', 'Консольные кронштейны'),
      chk('grating', 'Настил из решётки'),
    ],
  },
  {
    id: 'bld-ceiling', group: 'Здания · киберпанк', label: 'Потолок (плоский)',
    create: createCeilingModule, defaults: CEILING_DEFAULTS, building: true,
    controls: [
      sel('style', 'Тип', [['flat', 'Плоский'], ['grid', 'Подвесная сетка']]),
      r('width', 'Ширина, м', 1, 12, 0.25),
      r('depth', 'Глубина, м', 1, 12, 0.25),
      r('height', 'Высота потолка, м', 2.2, 4.5, 0.1),
      r('thickness', 'Толщина, м', 0.04, 0.3, 0.01),
      sel('hole', 'Проём', [['none', 'Нет'], ['stair', 'Под лестницу'], ['elevator', 'Под лифт']]),
      r('holeW', 'Ширина проёма, м', 0.4, 6, 0.1),
      r('holeD', 'Глубина проёма, м', 0.4, 6, 0.1),
      r('holeX', 'Смещение проёма X, м', 0, 6, 0.1),
      r('holeZ', 'Смещение проёма Z, м', 0, 6, 0.1),
      r('cell', 'Шаг ячейки (сетка), м', 0.5, 2, 0.05),
      sel('lightStyle', 'Свет (сетка)', [['row', 'Ряд по центру'], ['lines', 'Линии'], ['scatter', 'Вразброс']]),
      r('lightSpacing', 'Линии каждые N ячеек', 1, 4, 1, 2),
      r('vents', 'Вентрешёток (сетка)', 0, 4, 1, 0),
      chk('hangers', 'Подвесы (сетка)'),
    ],
  },
    {
    id: 'bld-partition', group: 'Здания · киберпанк', label: 'Перегородка (каркас с дверью)',
    create: createPartitionModule, defaults: PARTITION_DEFAULTS, building: true,
    controls: [
      r('width', 'Длина, м', 1, 8, 0.25),
      r('height', 'Высота, м', 2, 3.5, 0.05),
      r('thickness', 'Толщина обшивки, м', 0.05, 0.2, 0.005),
      r('bay', 'Шаг стоек, м', 0.35, 1.2, 0.02),
      chk('door', 'Дверной проём'),
      r('doorW', 'Ширина проёма, м', 0.7, 1.6, 0.05),
      chk('skirting', 'Плинтус'),
    ],
  },
  {
    id: 'bld-beam', group: 'Здания · киберпанк', label: 'Балка двутавр (полки + стенка)',
    create: createBeamModule, defaults: BEAM_DEFAULTS, building: true,
    controls: [
      r('length', 'Длина, м', 0.6, 12, 0.25),
      r('height', 'Высота сечения, м', 0.1, 0.5, 0.01),
      r('flange', 'Ширина полки, м', 0.06, 0.3, 0.005),
      r('web', 'Толщина стенки, м', 0.012, 0.06, 0.002),
      chk('endPlates', 'Торцевые пластины и болты'),
    ],
  },
  {
    id: 'bld-tower', group: 'Здания · киберпанк', label: 'Здание целиком (сборка)',
    create: createTowerModule, defaults: TOWER_MODULE_DEFAULTS, building: true,
    controls: [
      r('floors', 'Этажей', 1, 12, 1, 0),
      r('bays', 'Пролётов по фасаду', 1, 4, 1, 0),
      r('bayWidth', 'Ширина пролёта, м', 2, 5, 0.5),
      r('depth', 'Глубина, м', 2, 6, 0.5),
      r('floorHeight', 'Высота этажа, м', 2.4, 4.5, 0.1),
      r('litChance', 'Светящихся окон, %', 0, 100, 5, 0),
      r('neonSigns', 'Неоновых вывесок', 0, 8, 1, 0),
      r('acUnits', 'Кондиционеров', 0, 10, 1, 0),
      r('pipeRuns', 'Пучков труб', 0, 6, 1, 0),
      r('catwalks', 'Мостков', 0, 4, 1, 0),
      r('balconies', 'Балконов', 0, 6, 1, 0),
      chk('antenna', 'Антенна на кровле'),
      chk('columns', 'Угловые колонны'),
      chk('apartments', 'Квартиры на этажах'),
      chk('merge', 'Слить меши (меньше draw call)'),
    ],
  },
  {
    id: 'bld-scifi-tower', group: 'Здания · киберпанк', label: 'Sci-fi высотка (нутро + балконы)',
    create: createScifiTower, defaults: SCIFI_TOWER_DEFAULTS, building: true,
    controls: [
      r('floors', 'Этажей', 2, 24, 1, 0),
      r('floorHeight', 'Высота этажа, м', 2.8, 4.2, 0.1),
      r('width', 'Ширина, м', 9, 20, 0.5),
      r('depth', 'Глубина, м', 9, 20, 0.5),
      r('balconyEvery', 'Балкон каждые N этажей', 0, 6, 1, 0),
      chk('balconyRoof', 'Навес над балконами'),
      sel('windows', 'Окна', [
        ['uniform', 'Одинаковые (тёмные)'],
        ['lit', 'Одинаковые (горят)'],
        ['mixed', 'Разные (часть горит)'],
      ]),
      chk('interior', 'Планировка и лестница'),
      chk('hall', 'Детальный холл'),
      chk('apartments', 'Квартиры на этажах'),
      chk('roofPad', 'Посадочная площадка'),
      chk('spire', 'Шпиль с маяком'),
      chk('cutaway', 'Срез: убрать передний фасад'),
      chk('merge', 'Слить меши (меньше draw call)'),
    ],
  },
  {
    id: 'bld-hover-parking', group: 'Здания · киберпанк', label: 'Ховер-паркинг (вертикальная шахта)',
    create: createHoverParking, defaults: HOVER_PARKING_DEFAULTS, building: true,
    controls: [
      r('levels', 'Уровней', 1, 6, 1, 0),
      r('levelHeight', 'Высота уровня, м', 2.6, 4.5, 0.1),
      r('width', 'Ширина, м', 10, 24, 0.5),
      r('depth', 'Глубина, м', 9, 20, 0.5),
      r('cars', 'Ховеркаров', 0, 12, 1, 0),
      chk('roofPad', 'Площадка на крыше'),
      chk('rails', 'Ограждения'),
      chk('lights', 'Разметка и маяки'),
      chk('merge', 'Слить меши (меньше draw call)'),
    ],
  },
  {
    id: 'bld-skybridge', group: 'Здания · киберпанк', label: 'Переход между зданиями',
    create: createSkybridge, defaults: SKYBRIDGE_DEFAULTS, building: true,
    controls: [
      r('length', 'Длина, м', 3, 30, 0.5),
      r('width', 'Ширина, м', 1.6, 4.5, 0.1),
      r('height', 'Высота, м', 2.2, 4.2, 0.1),
      r('supports', 'Опор', 0, 4, 1, 0),
      chk('neon', 'Неон и подсветка'),
    ],
  },

  /* --------------------------- полимеры, пластик и уличные пропы --- */
  {
    id: 'bld-poly-panel', group: 'Здания · полимеры', label: 'Панель из поликарбоната',
    create: createPolyPanel, defaults: POLY_PANEL_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 0.5, 4, 0.1),
      r('height', 'Высота, м', 0.5, 3.5, 0.1),
      r('thickness', 'Толщина листа, м', 0.004, 0.03, 0.002, 3),
      r('ribStep', 'Шаг рёбер, м', 0.08, 0.4, 0.01),
      chk('ribs', 'Рёбра жёсткости'),
      chk('frame', 'Алюминиевая рамка'),
    ],
  },
  {
    id: 'bld-poly-shelter', group: 'Здания · полимеры', label: 'Навес из поликарбоната',
    create: createPolyShelter, defaults: POLY_SHELTER_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 1, 5, 0.1),
      r('depth', 'Вылет, м', 0.6, 3, 0.1),
      r('height', 'Высота, м', 1.8, 3.2, 0.05),
      r('posts', 'Стоек', 2, 4, 1, 0),
      r('polyThickness', 'Толщина листа, м', 0.004, 0.02, 0.002, 3),
      chk('ribs', 'Рёбра под листом'),
      chk('gutter', 'Водосток'),
      chk('brackets', 'Кронштейны к стене'),
    ],
  },
  {
    id: 'bld-vending', group: 'Здания · полимеры', label: 'Торговый автомат',
    create: createVending, defaults: VENDING_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 0.6, 1.4, 0.05),
      r('height', 'Высота, м', 1.4, 2.4, 0.05),
      r('depth', 'Глубина, м', 0.5, 1, 0.05),
      r('shelves', 'Полок с товаром', 1, 6, 1, 0),
      sel('body', 'Корпус', [['plastic', 'Пластик'], ['metal', 'Металл']]),
      chk('neon', 'Неоновая витрина'),
      chk('screen', 'Экран и кнопки'),
      chk('products', 'Товар на полках'),
    ],
  },
  {
    id: 'bld-bin', group: 'Здания · полимеры', label: 'Мусорный бак',
    create: createBin, defaults: BIN_DEFAULTS, building: true,
    controls: [
      sel('shape', 'Форма', [['square', 'Квадратный'], ['round', 'Круглый']]),
      r('size', 'Размер, м', 0.3, 0.9, 0.05),
      r('height', 'Высота, м', 0.5, 1.4, 0.05),
      chk('lid', 'Крышка'),
      chk('wheels', 'Колёса'),
      chk('label', 'Светящаяся наклейка'),
      chk('bags', 'Пакет'),
    ],
  },
  {
    id: 'bld-cable', group: 'Здания · полимеры', label: 'Кабели / провода',
    create: createCable, defaults: CABLE_DEFAULTS, building: true,
    controls: [
      r('count', 'Кабелей', 1, 10, 1, 0),
      r('span', 'Пролёт, м', 2, 15, 0.5),
      r('sag', 'Провисание, м', 0.1, 2, 0.05),
      r('drop', 'Высота подвеса, м', 1.5, 8, 0.1),
      r('radius', 'Толщина, м', 0.008, 0.05, 0.002, 3),
      chk('brackets', 'Кронштейны'),
    ],
  },
  {
    id: 'bld-lamp', group: 'Здания · полимеры', label: 'Фонарь',
    create: createLamp, defaults: LAMP_DEFAULTS, building: true,
    controls: [
      sel('style', 'Тип фонаря', [
        ['neon', 'Неоновая колба'],
        ['street', 'Уличный «кобра»'],
        ['ring', 'Кольцевой'],
        ['flood', 'Прожектор'],
        ['globe', 'Парковый шар'],
      ]),
      r('height', 'Высота стойки, м', 2.5, 8, 0.1),
      r('arm', 'Вынос кронштейна, м', 0, 1.6, 0.1),
      chk('base', 'Основание'),
      chk('double', 'Два плафона'),
    ],
  },
  {
    id: 'bld-street', group: 'Здания · полимеры', label: 'Участок улицы',
    create: createStreet, defaults: STREET_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина улицы, м', 4, 16, 0.5),
      r('length', 'Длина, м', 4, 24, 0.5),
      r('puddles', 'Луж', 0, 8, 1, 0),
      chk('sidewalk', 'Тротуар'),
      chk('curb', 'Бордюр'),
      chk('manhole', 'Люк'),
      chk('lines', 'Разметка'),
    ],
  },
  {
    id: 'bld-tree', group: 'Улица', label: 'Дерево / озеленение',
    create: createTree, defaults: TREE_DEFAULTS, building: true,
    controls: [
      r('height', 'Высота, м', 1.5, 9, 0.1),
      r('trunkRadius', 'Радиус ствола, м', 0.05, 0.3, 0.01),
      sel('crown', 'Крона', [['round', 'Шар / кластер'], ['column', 'Колонновидная'], ['palm', 'Пальма']]),
      r('crownRadius', 'Радиус кроны, м', 0.4, 2.5, 0.05),
      chk('planter', 'Клумба-короб'),
      r('planterSize', 'Сторона клумбы, м', 0.7, 3, 0.1),
      chk('neon', 'Неоновая подсветка'),
    ],
  },
  {
    id: 'bld-billboard', group: 'Улица', label: 'Рекламный экран / билборд',
    create: createBillboard, defaults: BILLBOARD_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина экрана, м', 1.2, 12, 0.1),
      r('height', 'Высота экрана, м', 0.8, 6, 0.1),
      r('legHeight', 'Высота опор, м', 0.6, 8, 0.1),
      r('legs', 'Опор', 1, 4, 1, 0),
      sel('screen', 'Экран', [['neon', 'Светится'], ['dark', 'Выключен']]),
      chk('visor', 'Козырёк'),
      chk('frame', 'Рама с рёбрами'),
    ],
  },
  {
    id: 'bld-bus-stop', group: 'Улица', label: 'Автобусная остановка',
    create: createBusStop, defaults: BUS_STOP_DEFAULTS, building: true,
    controls: [
      r('width', 'Длина, м', 1.6, 8, 0.2),
      r('depth', 'Глубина, м', 0.8, 3, 0.1),
      r('height', 'Высота, м', 2, 4, 0.1),
      r('posts', 'Стоек', 2, 6, 1, 0),
      chk('backWall', 'Задняя стенка'),
      chk('bench', 'Скамья'),
      chk('ad', 'Лайтбокс с торца'),
      chk('screen', 'Информационный экран'),
      chk('roof', 'Крыша'),
    ],
  },
  {
    id: 'bld-kiosk', group: 'Улица', label: 'Ларёк / киоск',
    create: createKiosk, defaults: KIOSK_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 1.2, 6, 0.1),
      r('depth', 'Глубина, м', 1, 4, 0.1),
      r('height', 'Высота, м', 1.8, 4, 0.1),
      chk('counter', 'Окно с прилавком'),
      chk('awning', 'Маркиза'),
      chk('sign', 'Вывеска'),
      chk('neon', 'Неоновая подсветка'),
      sel('door', 'Дверь', [['side', 'Сбоку'], ['none', 'Без двери']]),
    ],
  },
  {
    id: 'bld-boom-barrier', group: 'Ограждение', label: 'Шлагбаум',
    create: createBoomBarrier, defaults: BOOM_BARRIER_DEFAULTS,
    controls: [
      r('length', 'Длина стрелы, м', 1, 6, 0.1),
      r('height', 'Высота оси, м', 0.6, 1.6, 0.05),
      r('open', 'Подъём стрелы, °', 0, 90, 5, 0),
      sel('body', 'Материал', [['metal', 'Металл'], ['plastic', 'Пластик']]),
      chk('stand', 'Опора на конце'),
      chk('neon', 'Неоновые полосы'),
    ],
  },
  {
    id: 'bld-district', group: 'Здания · полимеры', label: 'Квартал (генератор)',
    create: createDistrict, defaults: DISTRICT_DEFAULTS, building: true,
    controls: [
      r('blocks', 'Домов в ряду', 1, 5, 1, 0),
      r('blockWidth', 'Ширина дома, м', 3, 10, 0.5),
      r('blockDepth', 'Глубина дома, м', 3, 10, 0.5),
      r('alley', 'Переулок, м', 1, 8, 0.5),
      r('floorsMin', 'Мин. этажей', 1, 12, 1, 0),
      r('floorsMax', 'Макс. этажей', 1, 14, 1, 0),
      r('streetWidth', 'Ширина улицы, м', 5, 16, 0.5),
      r('litChance', 'Светящихся окон, %', 0, 100, 5, 0),
      r('lamps', 'Фонарей', 0, 8, 1, 0),
      r('cables', 'Кабельных пролётов', 0, 8, 1, 0),
      r('bins', 'Мусорных баков', 0, 8, 1, 0),
      chk('vending', 'Торговый автомат'),
      chk('merge', 'Слить меши (меньше draw call)'),
    ],
  },

  /* ------------------ высотки, парковки и коммуникации --- */
  {
    id: 'bld-skyscraper', group: 'Здания · высотки', label: 'Небоскрёб',
    create: createSkyscraper, defaults: SKYSCRAPER_DEFAULTS, building: true,
    controls: [
      r('floors', 'Этажей', 4, 60, 1, 0),
      r('floorHeight', 'Высота этажа, м', 2.8, 5, 0.1),
      r('width', 'Ширина плана, м', 6, 24, 0.5),
      r('depth', 'Глубина плана, м', 6, 24, 0.5),
      r('setbackEvery', 'Уступ каждые N этажей', 0, 20, 1, 0),
      r('setbackStep', 'Ступень уступа, м', 0.5, 4, 0.25),
      r('litChance', 'Светящихся окон, %', 0, 100, 5, 0),
      r('balconyEvery', 'Балкон через N этажей', 0, 8, 1, 0),
      r('acUnits', 'Кондиционеров', 0, 20, 1, 0),
      r('pipeRuns', 'Пучков труб', 0, 8, 1, 0),
      sel('crown', 'Кровля', [
        ['helipad', 'Вертолётная площадка'], ['antenna', 'Антенна'],
        ['tanks', 'Технические баки'], ['none', 'Пусто'],
      ]),
      sel('detail', 'Детализация', [
        ['full', 'Полная (рамы, стёкла)'], ['simple', 'Простая (гладкие окна)'],
      ]),
      sel('apartments', 'Квартиры на этажах', [
        ['none', 'Нет (только каркас)'],
        ['some', 'Через этаж (жилые и служебные)'],
        ['all', 'На всех этажах'],
      ]),
      chk('core', 'Лифтовая шахта'),
      chk('merge', 'Слить меши (меньше draw call)'),
    ],
  },
  {
    id: 'bld-parking', group: 'Здания · высотки', label: 'Парковка ховеркаров',
    create: createParking, defaults: PARKING_DEFAULTS, building: true,
    controls: [
      r('levels', 'Ярусов', 1, 8, 1, 0),
      r('bays', 'Мест на ярус', 2, 20, 1, 0),
      r('bayWidth', 'Ширина места, м', 2, 5, 0.1),
      r('bayDepth', 'Глубина места, м', 3, 9, 0.1),
      r('columns', 'Колонн', 0, 10, 1, 0),
      r('levelHeight', 'Высота яруса, м', 2.4, 5, 0.1),
      sel('ramp', 'Рампа', [['straight', 'Прямая'], ['spiral', 'Винтовая'], ['none', 'Нет']]),
      r('chargePosts', 'Зарядных стоек', 0, 12, 1, 0),
      chk('markings', 'Неоновая разметка'),
      chk('railings', 'Ограждение'),
      chk('roof', 'Перекрытие сверху'),
      chk('merge', 'Слить меши (меньше draw call)'),
    ],
  },
  {
    id: 'bld-ramp', group: 'Здания · высотки', label: 'Пандус (NPC/техника)',
    create: createRamp, defaults: RAMP_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 1, 6, 0.1),
      r('rise', 'Подъём, м', 0.5, 8, 0.1),
      r('run', 'Проекция, м', 1, 14, 0.25),
      r('railHeight', 'Высота перил, м', 0.7, 1.3, 0.05),
      chk('railings', 'Перила'),
      chk('curb', 'Бордюр'),
      chk('steps', 'Ступени вместо настила'),
    ],
  },
  {
    id: 'bld-pipe-rack', group: 'Здания · коммуникации', label: 'Эстакада труб',
    create: createPipeRack, defaults: PIPE_RACK_DEFAULTS, building: true,
    controls: [
      r('length', 'Длина, м', 2, 20, 0.5),
      r('height', 'Высота, м', 1, 5, 0.1),
      r('bigPipes', 'Магистральных труб', 0, 6, 1, 0),
      r('bigDiameter', 'Диаметр магистрали, м', 0.1, 1.4, 0.05),
      r('smallPipes', 'Мелких трасс', 0, 12, 1, 0),
      r('smallDiameter', 'Диаметр трассы, м', 0.03, 0.4, 0.01),
      r('supports', 'Опор', 1, 10, 1, 0),
      sel('endNode', 'Торцевой узел', [
        ['flange', 'Фланцы с болтами'], ['header', 'Торцевая плита (стык 90°)'], ['none', 'Без узла'],
      ]),
      chk('flanges', 'Фланцы'),
      chk('valves', 'Вентиль'),
      chk('insulation', 'Изоляция магистралей'),
      r('crossPipes', 'Поперечных труб', 0, 3, 1, 0),
      chk('ladder', 'Лестница обслуживания'),
      chk('brackets', 'Кронштейны к стене'),
    ],
  },
  {
    id: 'bld-ac-array', group: 'Здания · коммуникации', label: 'Ряд кондиционеров',
    create: createAcArray, defaults: AC_ARRAY_DEFAULTS, building: true,
    controls: [
      r('units', 'Блоков', 1, 12, 1, 0),
      r('unitWidth', 'Ширина блока, м', 0.4, 1.6, 0.05),
      r('unitHeight', 'Высота блока, м', 0.3, 1.2, 0.05),
      r('unitDepth', 'Глубина блока, м', 0.2, 0.8, 0.05),
      r('spacing', 'Зазор, м', 0, 0.6, 0.05),
      r('drop', 'Смещение вниз, м', 0, 3, 0.1),
      chk('frame', 'Общая рама'),
      chk('duct', 'Воздуховод'),
      chk('cage', 'Защитная решётка'),
      chk('brackets', 'Кронштейны'),
    ],
  },
  {
    id: 'bld-chiller', group: 'Здания · коммуникации', label: 'Крышный чиллер',
    create: createChiller, defaults: CHILLER_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 1.5, 8, 0.1),
      r('height', 'Высота, м', 0.8, 3, 0.1),
      r('depth', 'Глубина, м', 1, 5, 0.1),
      r('fans', 'Вентиляторов', 0, 6, 1, 0),
      r('fanRadius', 'Радиус вентилятора, м', 0.2, 1, 0.05),
      r('pipes', 'Магистралей', 0, 6, 1, 0),
      r('pipeDiameter', 'Диаметр трубы, м', 0.1, 0.8, 0.05),
      chk('grille', 'Боковые решётки'),
      chk('legs', 'Опоры'),
      chk('ladder', 'Лесенка'),
    ],
  },
  {
    id: 'bld-vent-shaft', group: 'Здания · коммуникации', label: 'Вентиляционная шахта / стояк',
    create: createVentShaft, defaults: VENT_SHAFT_DEFAULTS, building: true,
    controls: [
      r('width', 'Ширина, м', 0.3, 3, 0.05),
      r('depth', 'Глубина, м', 0.3, 2.5, 0.05),
      r('height', 'Высота, м', 1, 12, 0.25),
      sel('shape', 'Сечение', [['rect', 'Прямоугольное'], ['round', 'Круглое']]),
      r('grilles', 'Решёток', 0, 6, 1, 0),
      chk('cap', 'Зонт-дефлектор'),
      chk('base', 'Опорная рама'),
      chk('bands', 'Бандажи'),
      r('brackets', 'Кронштейнов к стене', 0, 4, 1, 0),
      chk('neon', 'Неоновая полоса'),
    ],
  },

  /* --------------------- КВАРТИРЫ И ИНТЕРЬЕРЫ --------------------- */
  {
    id: 'apt-studio', group: 'Квартиры · интерьеры', label: 'Студия (однушка)',
    create: createStudio, defaults: STUDIO_DEFAULTS, interior: true, building: true,
    controls: [
      r('width', 'Ширина, м', 2.5, 8, 0.25),
      r('depth', 'Глубина, м', 2.5, 8, 0.25),
      r('height', 'Высота потолка, м', 2.2, 3.5, 0.1),
      r('kitchenLen', 'Длина кухни, м', 0.8, 3, 0.1),
      chk('partition', 'Перегородка с санузлом'),
      chk('bed', 'Койка'),
      chk('desk', 'Стол и стул'),
      chk('monitor', 'Монитор'),
      chk('lamp', 'Потолочный светильник'),
    ],
  },
  {
    id: 'apt-two-room', group: 'Квартиры · интерьеры', label: 'Двушка (две комнаты)',
    create: createTwoRoom, defaults: TWOROOM_DEFAULTS, interior: true, building: true,
    controls: [
      r('width', 'Ширина, м', 4, 10, 0.25),
      r('depth', 'Глубина, м', 3, 8, 0.25),
      r('height', 'Высота потолка, м', 2.2, 3.5, 0.1),
      r('partitionX', 'Перегородка, м', 1.5, 8, 0.1),
      r('beds', 'Кроватей', 0, 3, 1, 0),
      chk('sofa', 'Диван'),
      chk('kitchen', 'Кухонный блок'),
      chk('television', 'ТВ-панель'),
      chk('lamp', 'Светильники'),
    ],
  },
  {
    id: 'apt-loft', group: 'Квартиры · интерьеры', label: 'Лофт / пентхаус',
    create: createLoft, defaults: LOFT_DEFAULTS, interior: true, building: true,
    controls: [
      r('width', 'Ширина, м', 4, 12, 0.5),
      r('depth', 'Глубина, м', 4, 10, 0.5),
      r('height', 'Высота, м', 2.8, 5, 0.1),
      r('mezzanineHeight', 'Высота антресоли, м', 1.8, 3.5, 0.1),
      chk('mezzanine', 'Антресоль'),
      chk('panoramic', 'Панорамные окна'),
      chk('sofa', 'Диван'),
      chk('bed', 'Кровать'),
      chk('neonStrip', 'Неоновая полоса'),
    ],
  },
  {
    id: 'apt-bathroom', group: 'Квартиры · интерьеры', label: 'Санузел',
    create: createBathroomModule, defaults: BATHROOM_MODULE_DEFAULTS, interior: true, building: true,
    controls: [
      r('width', 'Ширина, м', 1.4, 4, 0.1),
      r('depth', 'Глубина, м', 1.4, 4, 0.1),
      r('height', 'Высота, м', 2.1, 3, 0.1),
      chk('shower', 'Душ'),
      chk('washing', 'Стиральная машина'),
      chk('lamp', 'Светильник'),
    ],
  },
  {
    id: 'apt-kitchen', group: 'Квартиры · интерьеры', label: 'Общая кухня / столовая',
    create: createKitchenModule, defaults: KITCHEN_MODULE_DEFAULTS, interior: true, building: true,
    controls: [
      r('width', 'Ширина, м', 2.5, 8, 0.25),
      r('depth', 'Глубина, м', 2.5, 8, 0.25),
      r('height', 'Высота, м', 2.2, 3.5, 0.1),
      r('counterLen', 'Длина столешницы, м', 1, 4, 0.1),
      r('chairs', 'Стульев', 0, 8, 1, 0),
      chk('table', 'Стол'),
      chk('shelves', 'Полки'),
      chk('fridge', 'Холодильник'),
    ],
  },
  {
    id: 'apt-server-room', group: 'Квартиры · интерьеры', label: 'Серверная',
    create: createServerRoom, defaults: SERVER_ROOM_DEFAULTS, interior: true, building: true,
    controls: [
      r('width', 'Ширина, м', 2, 6, 0.25),
      r('depth', 'Глубина, м', 2, 8, 0.25),
      r('height', 'Высота, м', 2.4, 4, 0.1),
      r('racks', 'Стоек', 1, 10, 1, 0),
      r('rackSpacing', 'Шаг стоек, м', 0.5, 1.5, 0.05),
      r('aircon', 'Кондиционеров', 0, 6, 1, 0),
      chk('cables', 'Кабели'),
      chk('lamp', 'Светильник'),
    ],
  },
  {
    id: 'apt-storage', group: 'Квартиры · интерьеры', label: 'Склад / техпомещение',
    create: createStorageModule, defaults: STORAGE_MODULE_DEFAULTS, interior: true, building: true,
    controls: [
      r('width', 'Ширина, м', 2.5, 10, 0.25),
      r('depth', 'Глубина, м', 2.5, 10, 0.25),
      r('height', 'Высота, м', 2.4, 5, 0.1),
      r('shelves', 'Стеллажей', 0, 6, 1, 0),
      r('crates', 'Ящиков и бочек', 0, 14, 1, 0),
      chk('vent', 'Вентиляция'),
      chk('lamp', 'Светильник'),
    ],
  },
  {
    id: 'apt-shop', group: 'Квартиры · интерьеры', label: 'Торговый модуль (витрина)',
    create: createShopModule, defaults: SHOP_MODULE_DEFAULTS, interior: true, building: true,
    controls: [
      r('width', 'Ширина, м', 3, 10, 0.25),
      r('depth', 'Глубина, м', 3, 10, 0.25),
      r('height', 'Высота, м', 2.6, 4.5, 0.1),
      r('shelves', 'Стеллажей', 0, 8, 1, 0),
      chk('counter', 'Касса'),
      chk('sign', 'Неоновая вывеска'),
      chk('shutter', 'Ролл-штора'),
      chk('lamp', 'Светильники'),
    ],
  },
  {
    id: 'apt-garage', group: 'Квартиры · интерьеры', label: 'Гараж / бокс ховеркара',
    create: createGarageModule, defaults: GARAGE_MODULE_DEFAULTS, interior: true, building: true,
    controls: [
      r('width', 'Ширина, м', 2.5, 8, 0.25),
      r('depth', 'Глубина, м', 3, 10, 0.25),
      r('height', 'Высота, м', 2.4, 4.5, 0.1),
      chk('door', 'Ворота с неоном'),
      chk('charger', 'Зарядная станция'),
      chk('pit', 'Смотровая яма'),
      chk('tools', 'Инструмент и ящики'),
    ],
  },
];

/* Группы каталога: каркасные модули — отдельной панелью (стены, проёмы, углы,
 * перекрытия, потолки, балки, колонны, балконы), улица и инженерия — своими.
 * Меняется только поле group; порядок в PARTS сохраняется — панель группы
 * встаёт там, где она встречается впервые. */
const GROUP_MAP = {
  frame: 'Каркас здания', truss: 'Каркас здания',
  'bld-wall': 'Каркас здания', 'bld-corner': 'Каркас здания', 'bld-trim': 'Каркас здания',
  'bld-window': 'Каркас здания', 'bld-door': 'Каркас здания', 'bld-floor': 'Каркас здания',
  'bld-roof': 'Каркас здания', 'bld-gable-roof': 'Каркас здания', 'bld-ceiling': 'Каркас здания', 'bld-column': 'Каркас здания',
  'bld-stair': 'Каркас здания', 'bld-elevator': 'Каркас здания',
  'bld-beam': 'Каркас здания', 'bld-partition': 'Каркас здания', 'bld-balcony': 'Каркас здания',
  'bld-catwalk': 'Каркас здания',
  pergola: 'Навесы и укрытия', shelter: 'Навесы и укрытия',
  'bld-poly-panel': 'Навесы и укрытия', 'bld-poly-shelter': 'Навесы и укрытия',
  'bld-street': 'Улица', 'bld-lamp': 'Улица', 'bld-vending': 'Улица',
  'bld-bin': 'Улица', 'bld-neon': 'Улица',
  'bld-hvac': 'Инженерия', 'bld-pipes': 'Инженерия', 'bld-cable': 'Инженерия',
  'bld-pipe-rack': 'Инженерия', 'bld-ac-array': 'Инженерия', 'bld-chiller': 'Инженерия',
  'bld-vent-shaft': 'Инженерия', 'bld-shutter': 'Каркас здания',
  'bld-district': 'Здания · высотки',
};
for (const p of PARTS) if (GROUP_MAP[p.id]) p.group = GROUP_MAP[p.id];

/**
 * СЛОТЫ МАТЕРИАЛОВ — какие текстуры можно переопределить для конкретного модуля.
 * kind — категория набора текстур в materials.js (TEXTURE_SETS[...].kind),
 * global — ключ в state.common со значением «по умолчанию для всех модулей».
 */
export const SLOTS = {
  grate: { label: 'Решётка (альфа)', kind: 'grate', kinds: ['grate'], global: 'grateSet' },
  frame: { label: 'Сталь (каркас/прутки)', kind: 'frame', kinds: ['frame'], global: 'frameSet' },
  surface: { label: 'Фасад', kind: 'surface', kinds: ['surface'], global: 'surfaceSet' },
  metal: { label: 'Металл конструкций', kind: 'metal', kinds: ['metal'], global: 'metalSet' },
  poly: { label: 'Поликарбонат', kind: 'poly', kinds: ['poly'], global: 'polySet' },
  plastic: { label: 'Пластик', kind: 'plastic', kinds: ['plastic'], global: 'plasticSet' },
  asphalt: { label: 'Асфальт', kind: 'asphalt', kinds: ['asphalt'], global: 'asphaltSet' },
  wall: { label: 'Стены комнат', kind: 'wall', kinds: ['wall', 'surface'], global: 'wallSet' },
  floor: { label: 'Пол комнат', kind: 'floor', kinds: ['floor', 'surface'], global: 'floorSet' },
};

/** Какие слоты доступны каждой партии. */
const SLOT_MAP = {
  fence: ['grate', 'frame'],
  gate: ['grate', 'frame'],
  'sliding-gate': ['grate', 'frame'],
  wall: ['grate', 'frame'],
  railing: ['grate', 'frame'],
  frame: ['frame'],
  pergola: ['grate', 'frame'],
  truss: ['frame'],
  shelter: ['grate', 'frame'],
  post: ['frame'],
  bollard: ['frame', 'plastic'],
  barrier: ['frame'],
  rack: ['frame'],
  stair: ['frame'],
  'fire-ladder': ['frame'],
  bench: ['frame'],
  'bld-wall': ['surface', 'metal'],
  'bld-window': ['metal'],
  'bld-door': ['surface', 'metal'],
  'bld-shutter': ['surface', 'metal'],
  'bld-floor': ['surface', 'metal'],
  'bld-roof': ['surface', 'metal'],
  'bld-gable-roof': ['surface', 'metal'],
  'bld-stair': ['metal', 'surface'],
  'bld-elevator': ['metal', 'surface'],
  'bld-column': ['surface', 'metal'],
  'bld-neon': ['metal'],
  'bld-hvac': ['metal', 'surface'],
  'bld-pipes': ['metal'],
  'bld-pipe-corner': ['metal'],
  'bld-wire-run': ['metal'],
  'bld-poly-wall': ['poly', 'metal'],
  'bld-panel-vents': ['surface', 'metal'],
  'bld-catwalk': ['metal'],
  'bld-balcony': ['surface', 'metal'],
  'bld-corner': ['surface', 'metal'],
  'bld-trim': ['metal'],
  'bld-tower': ['surface', 'metal'],
  'bld-scifi-tower': ['surface', 'metal'],
  'bld-hover-parking': ['surface', 'metal'],
  'bld-skybridge': ['surface', 'metal'],
  'bld-poly-panel': ['poly', 'metal'],
  'bld-poly-shelter': ['poly', 'metal'],
  'bld-vending': ['plastic', 'metal'],
  'bld-bin': ['plastic', 'metal'],
  'bld-cable': ['metal'],
  'bld-lamp': ['metal'],
  'bld-street': ['asphalt', 'surface'],
  'bld-tree': ['metal', 'poly'],
  'bld-billboard': ['metal', 'surface'],
  'bld-bus-stop': ['metal', 'poly'],
  'bld-kiosk': ['surface', 'metal'],
  'bld-boom-barrier': ['metal', 'plastic'],
  'bld-district': ['surface', 'metal', 'asphalt', 'plastic'],
  'bld-skyscraper': ['surface', 'metal'],
  'bld-parking': ['asphalt', 'surface', 'metal'],
  'bld-ramp': ['surface', 'metal'],
  'bld-pipe-rack': ['metal'],
  'bld-ac-array': ['metal'],
  'bld-chiller': ['metal', 'surface'],
  'bld-vent-shaft': ['metal'],
  'apt-studio': ['wall', 'floor', 'metal'],
  'apt-two-room': ['wall', 'floor', 'metal'],
  'apt-loft': ['wall', 'floor', 'metal'],
  'apt-bathroom': ['wall', 'floor', 'metal'],
  'apt-kitchen': ['wall', 'floor', 'metal'],
  'apt-server-room': ['wall', 'floor', 'metal'],
  'apt-storage': ['wall', 'floor', 'metal'],
  'apt-shop': ['wall', 'floor', 'metal'],
  'apt-garage': ['wall', 'floor', 'metal'],
  'bld-ceiling': ['surface', 'metal'],
  'bld-partition': ['surface', 'metal'],
  'bld-beam': ['metal'],
  'furn-bed': ['metal'],
  'furn-desk': ['metal'],
  'furn-kitchen': ['metal'],
  'furn-sofa': ['metal'],
  'furn-shelving': ['metal'],
  'furn-server': ['metal'],
  'furn-crates': ['metal'],
  'furn-screen': ['metal'],
};

for (const p of PARTS) p.slots = SLOT_MAP[p.id] || ['surface', 'metal'];

/** Общая опция «повреждённость» для всех партий (0 — обычный вид). */
const WEAR_CONTROL = r('wear', 'Повреждённость, %', 0, 100, 5, 0);
for (const p of PARTS) {
  p.defaults = { ...p.defaults, wear: 0 };
  p.controls.push(WEAR_CONTROL);
}

/** Короткий справочник по id. */
export const partById = (id) => PARTS.find((p) => p.id === id) || PARTS[0];

/**
 * Где у партии origin (в каталог для Unity).
 * У наземных модулей — на земле, у строительных — в точке крепления к стене.
 */
export const ORIGINS = {
  fence: 'левый край первой секции, земля',
  gate: 'ось петель левой створки, земля',
  'sliding-gate': 'левый столб проёма, земля',
  wall: 'центр нижней кромки полотна',
  railing: 'левый край, уровень пола',
  frame: 'левый край нижней рамы, земля',
  pergola: 'левый передний угол, земля',
  truss: 'левый конец нижнего пояса',
  shelter: 'левый задний угол, земля',
  post: 'центр основания, земля',
  bollard: 'центр основания, земля',
  barrier: 'левый край, земля',
  rack: 'левый передний угол, земля',
  stair: 'низ первой ступени, земля',
  'fire-ladder': 'низ левой стойки, земля',
  bench: 'левый край сиденья, земля',
  'bld-wall': 'левый нижний угол стены; стена в плоскости X/Y, наружу +Z',
  'bld-floor': 'верхняя плоскость плиты',
  'bld-roof': 'низ кровли (уровень настила)',
  'bld-gable-roof': 'низ кровли (уровень настила), конёк вдоль X',
  'bld-stair': 'центр проёма на полу, марш вдоль +X, площадка — на уровень этажа',
  'bld-elevator': 'передний левый угол шахты на полу, двери в +Z',
  'bld-column': 'центр основания, земля',
  'bld-neon': 'левый конец трубки',
  'bld-hvac': 'левый нижний угол блока',
  'bld-pipes': 'низ первой трубы',
  'bld-pipe-corner': 'земля в углу здания (стояк)',
  'bld-wire-run': 'левый конец нижнего провода (на стене)',
  'bld-poly-wall': 'левый нижний угол стены',
  'bld-panel-vents': 'левый нижний угол блока панелей',
  'bld-catwalk': 'левый край настила',
  'bld-balcony': 'левый край плиты',
  'bld-corner': 'внешний угол на земле: крыло A в +X, крыло B в +Z',
  'bld-trim': 'левый конец планки в средней линии стены',
  'bld-window': 'центр проёма (вставляется в проём стены)',
  'bld-door': 'центр проёма, низ двери (вставляется в проём стены)',
  'bld-tower': 'левый передний нижний угол здания',
  'bld-scifi-tower': 'левый передний нижний угол высотки',
  'bld-hover-parking': 'левый передний нижний угол парковки',
  'bld-skybridge': 'левый торец, уровень пола',
  'bld-poly-panel': 'левый нижний угол панели',
  'bld-poly-shelter': 'левый передний угол навеса',
  'bld-vending': 'левый нижний угол автомата',
  'bld-bin': 'центр основания бака',
  'bld-cable': 'левый конец пролёта кабеля',
  'bld-lamp': 'основание фонаря',
  'bld-street': 'левый передний угол участка',
  'bld-tree': 'центр клумбы на земле',
  'bld-billboard': 'центр по низу экрана, опоры на земле',
  'bld-bus-stop': 'левый передний угол павильона на земле',
  'bld-kiosk': 'левый задний нижний угол на земле',
  'bld-boom-barrier': 'центр тумбы на земле',
  'bld-district': 'левый передний угол квартала',
  'bld-skyscraper': 'левый передний нижний угол башни',
  'bld-parking': 'левый передний угол нижнего яруса парковки',
  'bld-ramp': 'низ пандуса',
  'bld-pipe-rack': 'левый конец эстакады труб',
  'bld-ac-array': 'левый край ряда кондиционеров',
  'bld-chiller': 'левый передний угол чиллера',
  'bld-vent-shaft': 'центр основания на земле',
  'bld-shutter': 'центр проёма, низ ворот (вставляются в проём стены)',
  'bld-ceiling': 'левый передний угол комнаты, на полу; потолок на высоте height',
  'bld-partition': 'левый передний угол на полу; фронт в +Z, длина в +X',
  'bld-beam': 'левый торец, центр сечения в y = 0, ось в +X',
  'furn-bed': 'центр на полу, изголовье в −Z',
  'furn-desk': 'центр столешницы на полу, кресло в +Z',
  'furn-kitchen': 'левый конец блока, фасады в +Z',
  'furn-sofa': 'центр на полу, посадка в +Z',
  'furn-shelving': 'левый передний угол, глубина в +Z',
  'furn-server': 'левый передний угол, фронт в −Z',
  'furn-crates': 'левый передний угол рассыпки',
  'furn-screen': 'низ тумбы, экран смотрит в −Z',
};

/** Группы партий в порядке следования. */
/* Порядок панелей групп в каталоге: сначала конструктив, потом готовые здания,
 * улица/инженерия, интерьеры. Группы без списка — в конце в порядке встречи. */
const GROUP_ORDER = [
  'Ограждение', 'Каркас здания', 'Стойки и опоры', 'Доступ и лестницы',
  'Мебель', 'Навесы и укрытия', 'Обшивка и панели', 'Здания · киберпанк', 'Здания · высотки',
  'Улица', 'Инженерия', 'Квартиры · интерьеры',
];
export const partGroups = () => {
  const groups = [...new Set(PARTS.map((p) => p.group))];
  groups.sort((a, b) => {
    const ia = GROUP_ORDER.indexOf(a);
    const ib = GROUP_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  return groups;
};

function pickDefined(src, ref) {
  const out = {};
  for (const k of Object.keys(ref)) {
    if (src[k] !== undefined) out[k] = src[k];
  }
  return out;
}

/**
 * Собирает партию по id, подставляя только её собственные поля.
 * @param {string} id
 * @param {object} options  supersет параметров (состояние UI)
 * @param {object} materials
 * @returns {THREE.Group}
 */
export function buildPart(id, options = {}, materials) {
  const part = partById(id);
  const o = { ...part.defaults, ...pickDefined(options, part.defaults) };
  const group = part.create(o, materials);
  if (!group.name && part.label) group.name = part.label;

  // повреждённость/изношенность: перекошенные панели, выпавшие мелкие детали,
  // погасший неон. Делаем до слияния мешей, чтобы разбиение по материалам
  // учло новый материал погасшего неона.
  if (o.wear > 0) {
    applyWear(group, Math.min(1, o.wear / 100), typeof o.seed === 'number' ? o.seed : 11);
  }

  // слияние мешей по материалу: меньше объектов и draw call в Unity.
  // Роль меша (проходимая поверхность / укрытие) сохраняется в имени.
  if (o.merge && NAV[id]) {
    mergeByMaterial(group, NAV[id]);
    group.userData.stats = partStats(group);
  }
  return group;
}

/**
 * Точки стыковки партии для конструктора: где у модуля есть «розетка» (проём
 * в стене) и где у него «штекер» (центр вставки). Конструктор притягивает
 * штекер к розетке — окно встаёт ровно в проём, без зазоров.
 * Возвращает { sockets: [...], plugs: [...] } или null (у партии нет точек).
 * @param {string} id
 * @param {object} [opts]  параметры партии (без wear/merge — это не влияет)
 */
export function hooksFor(id, opts = null) {
  if (id === 'bld-wall') {
    const o = { ...WALL_MODULE_DEFAULTS, ...opts };
    if (o.variant !== 'window' && o.variant !== 'door') return null;
    const door = o.variant === 'door';
    const ow = door
      ? Math.max(0.6, Math.min(o.width - 0.24, o.doorW))
      : Math.max(0.4, Math.min(o.width - 0.24, o.openW));
    const oh = door
      ? Math.max(1.6, Math.min(o.height - 0.1, o.doorH))
      : Math.max(0.4, Math.min(o.height - 0.35, o.openH));
    const y0 = door ? 0 : Math.max(0.05, Math.min(o.height - oh - 0.15, o.openSill));
    const cx = o.width / 2 + Math.max(-(o.width - ow) / 2, Math.min((o.width - ow) / 2, o.openX));
    return {
      sockets: [{ kind: 'opening', x: cx, y: y0 + oh / 2, z: 0, w: ow, h: oh }],
      plugs: [],
    };
  }
  // перекрытие/потолок/кровля: проёмы под лестницу/лифт — «розетки» на плоскости плиты
  if (id === 'bld-floor' || id === 'bld-roof' || id === 'bld-ceiling') {
    const d = id === 'bld-floor' ? FLOOR_MODULE_DEFAULTS
      : id === 'bld-roof' ? ROOF_MODULE_DEFAULTS : CEILING_DEFAULTS;
    const o = { ...d, ...opts };
    const sy = id === 'bld-ceiling' ? (o.height ?? 3.0) : 0;
    // несколько авто-проёмов (holesAuto): розетка на каждый
    if (Array.isArray(o.holesAuto) && o.holesAuto.length) {
      return {
        sockets: o.holesAuto.map((r) => ({
          kind: 'hole', x: r.x + r.w / 2, y: sy, z: r.z + r.d / 2, w: r.w, h: r.d,
        })),
        plugs: [],
      };
    }
    if (!o.hole || o.hole === 'none') return null;
    const hw = Math.max(0.4, Math.min(o.width - 0.4, o.holeW ?? 1.2));
    const hd = Math.max(0.4, Math.min(o.depth - 0.4, o.holeD ?? 1.2));
    const hx = Math.max(0.2, Math.min(o.width - 0.4, o.holeX ?? 0.3));
    const hz = Math.max(0.2, Math.min(o.depth - 0.4, o.holeZ ?? 0.3));
    return {
      sockets: [{ kind: 'hole', x: hx + hw / 2, y: sy, z: hz + hd / 2, w: hw, h: hd }],
      plugs: [],
    };
  }
  // лестница/лифт: «штекер» верха (в проём перекрытия/потолка) + стыковка этаж-на-этаж
  if (id === 'bld-stair') {
    const o = { ...BUILD_STAIR_DEFAULTS, ...opts };
    const run = Math.max(1, Math.round(o.steps)) * o.treadDepth;
    const ld = o.landing ? Math.max(0.6, o.landingDepth ?? 1.1) : 0;
    return {
      sockets: [{ kind: 'stair-stack', x: 0, y: o.storey, z: 0, w: o.width, h: o.width }],
      plugs: [
        { kind: 'hole', x: run + ld / 2, y: o.storey, z: 0, w: o.width, h: Math.max(0.8, ld) },
        { kind: 'stair-stack', x: 0, y: 0, z: 0, w: o.width, h: o.width },
      ],
    };
  }
  if (id === 'bld-elevator') {
    const o = { ...ELEVATOR_DEFAULTS, ...opts };
    return {
      sockets: [{ kind: 'shaft', x: o.width / 2, y: o.storey, z: o.depth / 2, w: o.width, h: o.depth }],
      plugs: [
        { kind: 'hole', x: o.width / 2, y: o.storey, z: o.depth / 2, w: o.width, h: o.depth },
        { kind: 'shaft', x: o.width / 2, y: 0, z: o.depth / 2, w: o.width, h: o.depth },
      ],
    };
  }
  if (id === 'bld-window') {
    const o = { ...WINDOW_MODULE_DEFAULTS, ...opts };
    return { sockets: [], plugs: [{ kind: 'opening', x: 0, y: 0, z: 0, w: o.width, h: o.height }] };
  }
  if (id === 'bld-door') {
    const o = { ...DOOR_MODULE_DEFAULTS, ...opts };
    return { sockets: [], plugs: [{ kind: 'opening', x: 0, y: o.height / 2, z: 0, w: o.width, h: o.height }] };
  }
  // рольставни встают в проём стены как дверь
  if (id === 'bld-shutter') {
    const o = { ...SHUTTER_MODULE_DEFAULTS, ...opts };
    return { sockets: [], plugs: [{ kind: 'opening', x: 0, y: o.height / 2, z: 0, w: o.width, h: o.height }] };
  }
  // забор: столбы — «розетки», торцы секции — «штекеры». Секция без начального
  // столба (startPost: false) садится точно в чужой столб — угол без двойного столба
  if (id === 'fence') {
    const o = { ...FENCE_DEFAULTS, ...opts };
    if (o.layout !== 'straight') return null;
    const span = Math.max(1, Math.round(o.sections)) * o.sectionWidth;
    const post = (px) => ({ kind: 'post', x: px, y: 0, z: 0, w: 0, h: 0 });
    const sockets = [post(span)];
    if (o.startPost) sockets.push(post(0));
    return { sockets, plugs: [post(0), post(span)] };
  }
  return null;
}

/** Начальные значения состояния для всех партий (по controls). */
export function initialPartState() {
  const out = {};
  for (const p of PARTS) {
    const s = {};
    for (const c of p.controls) {
      s[c.key] = p.defaults[c.key] !== undefined
        ? p.defaults[c.key]
        : (c.type === 'checkbox' ? false : c.type === 'select' ? c.options[0][0] : (c.min + c.max) / 2);
    }
    out[p.id] = s;
  }
  return out;
}

/**
 * Навигационные подсказки живут в parts/nav.js (NAV) — их использует и
 * слияние мешей: роль меша сохраняется в префиксе имени.
 */

/**
 * Описание каталога для Unity (кладётся в пакет как catalog.json).
 * @param {object} overrides  текущие значения партий из демо
 */
export function catalogJSON(overrides = {}) {
  return JSON.stringify({
    version: 1,   // схема каталога; наращивать при несовместимых изменениях полей
    generator: 'three.js MetalParts kit',
    conventions: 'метры; origin на земле (наземные) или в точке крепления (строительные); Y вверх; +X вдоль длины; UV в метрах/тайл; mesh-имена стабильны',
    parts: PARTS.map((p) => ({
      type: p.id,
      label: p.label,
      group: p.group,
      origin: ORIGINS[p.id] || null,
      nav: NAV[p.id] || null,
      defaults: p.defaults,
      controls: p.controls,
      overrides: overrides[p.id] || null,
    })),
  }, null, 2);
}
