# fence-demo — MetalParts: parametric building kit (three.js → Unity)

MetalParts is a library of parametric metal structures — kit-of-parts that
snap together like a construction set: fences, gates and sliding gates,
lattice walls, terrace railings, frames, pergolas, trusses, stairs,
shelters, racks, bollards and benches. It is built with three.js and uses
real PBR textures from ambientCG (CC0).

The Constructor focuses on houses of arbitrary geometry: walls follow any
angle with magnetic endpoints, enclosed rooms are detected from the wall
graph and filled with floors in one click, and windows/doors slide along
blank walls, creating real openings where you place them.

Parts export to Unity as OBJ/GLB, or as a ready-made `Assets/MetalParts/`
package with PBR maps, a `catalog.json`, and a C# editor script that assigns
the textures to URP/HDRP materials automatically.

The demo has two modes: **Library** — inspect a single part, and
**Constructor** — place modules with the mouse, snapped to the grid and to
neighbouring modules (see [docs/constructor.md](docs/constructor.md)).

## Quick start

```
npm start                # -> http://localhost:8083  (or: node server.mjs)
node server.mjs 9000     # another port
```

Everything is local: three.js is vendored in `vendor/`, textures live in
`assets/textures/`, and no internet connection is needed.
Common commands: `npm test` — parts smoke test, `npm run lint` — ESLint,
`npm run build:unity` — build the Unity package.

---

# fence-demo — MetalParts: параметрический конструктор зданий (three.js → Unity)

Библиотека параметрических металлоконструкций — «партии» (kit-of-parts), которые
собираются как конструктор: забор, калитки и ворота, стена-решётка, ограждение
террасы, каркасы, перголы, фермы, лестницы, навесы, стеллажи, болларды, скамейки.
Собрано на three.js, текстуры — реальные PBR-карты с ambientCG (CC0).

Конструктор фокусируется на зданиях произвольной геометрии: стены идут линиями
под любым углом с магнитными стыками торцов, комнаты находятся по графу стен
и заливаются полами одним кликом, а окна и двери вставляются сдвигом по глухой
стене, создавая настоящий проём в месте установки.
Выгружается в Unity как OBJ/GLB + готовый пакет `Assets/MetalParts/` с PBR-картами,
`catalog.json` и C#-скриптом, который сам расставит текстуры по материалам URP/HDRP.

В демо два режима: **Библиотека** — осмотр одной партии, **Конструктор** — расстановка
модулей мышью с привязкой к сетке и к соседним модулям (см. docs/constructor.md).

## Запуск

```
npm start                # -> http://localhost:8083  (или: node server.mjs)
node server.mjs 9000     # другой порт
```

Частые команды (`package.json`): `npm test` — смоук-тест партий, `npm run lint` —
ESLint, `npm run build:unity` — сборка Unity-пакета, `npm run check:package` —
проверка готового ZIP, `npm run textures:scan` — обновить манифест текстурных
паков (новые наборы в `assets/textures/` попадают во все списки без правки кода,
подробнее в [docs/textures.md](docs/textures.md)).

Всё локальное: three.js лежит в `vendor/`, текстуры в `assets/textures/`, интернет не нужен.
Библиотека — 71 партия: заборы и ворота, каркас здания, инженерия (трубы, углы, провода),
обшивка и панели (полимерные стены, вент-панели), киберпанк-модули, интерьеры.

## Партии (подтипы объектов)

Выбираются селектором «Объект» в панели:

| Партия | Что это | Ключевые параметры |
|---|---|---|
| **fence** — Забор | секции: столбы + перекладины + панель-решётка, раскладки straight/zigzag/L/arc | sections, sectionWidth, height, layout |
| **gate** — Калитка/ворота | распашные (1–2 створки); створка — подгруппа `Leaf_N` с pivot на оси петель | leaves, leafWidth, height, openAngle |
| **sliding-gate** — Откатные ворота | тележки с роликами, направляющая, вылет за проём | width, height, overhang, openOffset, carts |
| **wall** — Стена-решётка | полотно решётки **без оправы** (ни столбов, ни рамы) | width, height |
| **railing** — Ограждение террасы | стойки + панель + круглый/профильный поручень | width, height, balusters, infill, topRail |
| **frame** — Каркас | ряд рам из профтрубы: пояса, раскосы, фланцы с анкерами, уголки узлов | width, depth, height, bays, levels, tubeSize |
| **pergola** — Пергола/навес | стойки, балки, стропило и **решётчатая крыша** | width, depth, height, bays, roof, slope |
| **truss** — Ферма | треугольная или П-образная: пояса + стойки + раскосы | span, depth, type, bays, chordSize, spacing |
| **shelter** — Навес/мусорная площадка | отсеки, крыша, задняя стенка, ограждение | bays, bayWidth, depth, height, roof, walls |
| **post** — Столб/стойка | квадратная/круглая/прямоугольная труба, фланец с анкерами, заглушка | shape, size, height, cap, anchors |
| **bollard** — Боллард | купол, фланец, светоотражающая полоса | height, diameter, shape, cap, band |
| **barrier** — Барьер | труба на ножках с опорными пластинами | length, height, tube, legs, bar |
| **rack** — Стеллаж | стойки в два ряда, ярусы, связи жёсткости | bays, bayWidth, depth, height, levels |
| **stair** — Лестница | тетивы, ступени, перила, опционально площадка | steps, stepHeight, stepWidth, treadDepth, platform |
| **fire-ladder** — Пожарная лестница | стремянка, дуги ограждения, кронштейны к стене | height, width, rungStep, hoop, hoopRadius |
| **bench** — Скамейка | стальной каркас + ламели (дерево или металл), спинка | length, seatHeight, seatDepth, slats, slatMaterial |

Партии сгруппированы в панели: Ограждение · **Каркас здания** · Стойки и опоры ·
Доступ и лестницы · Мебель · Навесы и укрытия · **Здания · киберпанк** ·
Здания · высотки · Улица · Инженерия · Квартиры · интерьеры.
Панель **«Каркас здания»** собирается весь комплект каркаса: стены, проёмы,
углы, нащельники, плиты, кровля, потолки, колонны, балки, перегородки, балконы,
мостки, каркас и ферма.

Все партии используют общий набор материалов (`Fence_Grate`, `Fence_Frame`, `Fence_Base`,
`Fence_Wood`) и общие слайдеры текстур, поэтому в Unity настраиваются одним действием.

### Улица и озеленение (новое)

| Партия | Что это |
|---|---|
| `bld-tree` | **дерево**: ствол, клумба-короб с неоном, крона трёх видов (шар/кластер, колонновидная, «пальма») |
| `bld-billboard` | **рекламный экран**: рама с рёбрами, светящаяся панель, козырёк, опоры с подкосами |
| `bld-bus-stop` | **остановка**: павильон, поликарбонатная стенка, скамья, лайтбокс, информационный экран |

Углы и торцы: у **забора** есть «Начальный столб» — вторая секция без него садится
точно в столб первой; у **эстакады труб** — торцевой узел «Фланцы» или «Торцевая
плита» для стыка под 90° (подробнее — в docs/buildings.md).

### Двери, ворота и вертикальная инженерия (новое)

| Партия | Что это |
|---|---|
| `bld-door` | **3 вида**: одностворчатая, **двустворчатая** (две створки, ручки у центра), **сдвижная** (полотно уезжает по рельсу, каретки) |
| `bld-shutter` | **рольставни / секционные ворота**: направляющие-швеллеры, ламели с «волной», вал-короб, нижняя планка, окно-вставка, неон; примагничиваются в проём стены как дверь |
| `bld-vent-shaft` | **вентиляционная шахта**: прямоугольная или круглая, решётки с ламелями, бандажи, зонт-дефлектор, опорная рама с анкерами, кронштейны |
| `bld-kiosk` | **ларёк**: корпус, окно с прилавком и подсветкой, маркиза на подкосах, светящаяся вывеска, дверь сбоку, неон |
| `bld-boom-barrier` | **шлагбаум**: тумба с приводом, стрела с неоновыми полосами и сегментами, опора на конце, угол подъёма |

Окно `bld-window` теперь **4 формы**: прямоугольное, **круглое** (кольцо + крестовина),
**арочное** (полукруглый верх) и **ленточное** (широкое низкое без средника и подоконника).

## Подробнее

- [docs/buildings.md](docs/buildings.md) — все строительные модули: киберпанк, высотки, sci-fi, квартиры, улица
- [docs/textures.md](docs/textures.md) — наборы текстур, слоты модулей, переопределения (overrides)
- [docs/quality.md](docs/quality.md) — качество рендера, фаски, бюджеты треугольников и мешей, bloom
- [docs/constructor.md](docs/constructor.md) — конструктор сцены: управление, привязка, сохранение
- [docs/unity.md](docs/unity.md) — конвенции kit-of-parts, экспорт и импорт в Unity

## Структура

```
fence-demo/
├── index.html              сцена + панель управления + экспорт
├── server.mjs              статический сервер
├── src/
│   ├── parts/              БИБЛИОТЕКА ПАРТИЙ (78 шт.)
│   │   ├── registry.js     каталог PARTS + спецификации контролов + buildPart() + catalogJSON()
│   │   ├── nav.js          навигационные метки (walkable/cover) + роль меша при слиянии
│   │   ├── shared.js       конвенции и детали (boxUV, partStats, frameRect, tube, gratePanel, слияние мешей)
│   │   ├── fence.js        «Забор»                │   ├── post.js        «Столб/стойка»
│   │   ├── gate.js         «Калитка/ворота»        │   ├── bollard.js     «Боллард»
│   │   ├── sliding-gate.js «Ворота откатные»       │   ├── barrier.js     «Барьер»
│   │   ├── wall.js         «Стена-решётка»         │   ├── rack.js        «Стеллаж»
│   │   ├── railing.js      «Ограждение террасы»    │   ├── stair.js       «Лестница»
│   │   ├── frame.js        «Каркас»                │   ├── fire-ladder.js «Пожарная лестница»
│   │   ├── pergola.js      «Пергола/навес»         |   ├── bench.js       «Скамейка»
│   │   ├── truss.js        «Ферма»                 |   ├── building/
│   │   │                                        |  │   ├── common.js    общие блоки стены/окна/плиты
│   │   │                                        |  │   ├── wall.js      стена, окно, дверь
│   │   │                                        |  │   ├── slabs.js     плита, кровля, балкон
│   │   │                                        |  │   ├── structure.js колонна, мостки
│   │   │                                        |  │   ├── fixtures.js  неон, кондиционер, трубы
│   │   │                                        |  │   ├── props.js     поликарбонат, автомат, бак, кабели, фонарь, улица
│   │   │                                        |  │   ├── tower.js     здание целиком
│   │   │                                        |  │   ├── megastructure.js небоскрёб, парковка, пандус
│   │   │                                        |  │   ├── utilities.js  эстакада труб, кондиционеры, чиллер
│   │   │                                        |  │   ├── scifi.js      sci-fi высотка, ховер-паркинг, переход
│   │   │                                        |  │   ├── kit.js        подвесной потолок, перегородка, двутавровая балка
│   │   │                                        |  │   ├── apartments.js жилой этаж: квартиры и служебные помещения
│   │   │                                        |  │   └── district.js  генератор квартала
│   │   ├── interior/        КВАРТИРЫ (9 модулей) + МЕБЕЛЬ (8 партий)
│   │   │   ├── shell.js     оболочка комнаты: стены с проёмами, пол, потолок, трубы
│   │   │   ├── furniture.js мебель: кровать, стол, кухня, диван, стеллаж, сантехника
│   │   │   ├── pieces.js   те же предметы отдельными партиями (furn-bed, furn-sofa, …)
│   │   │   └── rooms.js     студия, двушка, лофт, санузел, кухня, серверная, склад, магазин, гараж
│   ├── fence.js            шим для совместимости (реэкспорт parts/fence.js)
│   ├── materials.js        загрузка PBR-карт ambientCG, материалы (сталь, решётка, дерево, полимеры, неон)
│   ├── ground.js           процедурная бетонная площадка (albedo + normal)
│   ├── exporter.js         GLB, маски ORM/URP, сборка Unity-пакета (+ catalog.json)
│   ├── obj-exporter.js     OBJ + MTL (без DOM — работает и в Node)
│   ├── zip.js              ZIP-писатель (DEFLATE через CompressionStream, fallback STORE)
│   ├── constructor.js      режим конструктора: привязка, мышь, сохранение сцены
│   └── main.js             сцена, свет, UI (контролы из реестра), выгрузка
├── unity/
│   ├── MetalPartsSetup.cs  Editor-скрипт Unity (расставляет карты по материалам)
│   ├── MetalPartsMaskPacker.cs собирает ORM/URP-маски из Roughness/Metallic
│   ├── MetalPartsNavSetup.cs  настройка навмеша для NPC
│   ├── README.md           инструкция по импорту и сборке в Unity
│   └── LICENSE-CC0.txt
├── assets/textures/        PBR-карты (184 МБ: 35 наборов + исходники новых)
├── tools/
│   ├── fetch-textures.mjs      скачать и распаковать текстуры
│   ├── import-textures.ps1     импорт новых паков: ресайз, переименование, JPEG
│   ├── audit-textures.mjs      каких карт (AO/Metalness) не хватает у наборов
│   ├── build-unity-package.mjs собрать Unity-пакет всех партий без браузера
│   ├── test-parts.mjs          смоук-тест партий (без браузера, чистый Node)
│   ├── mesh-count.mjs          счётчик мешей по партиям (до/после слияния)
│   ├── wear-check.mjs          проверка повреждённости (перекос, выпавшие детали, погасший неон)
│   ├── apartment-check.mjs     стоимость жилого этажа (мебель, треугольники)
│   ├── check-package.mjs       проверка содержимого готового ZIP
│   ├── png.mjs                 мини-энкодер PNG (для процедурной текстуры дерева)
│   ├── fetch-meta.mjs          метаданные ассетов ambientCG
│   └── setup-node-links.mjs    node_modules/three -> vendor
└── export/                 собранные пакеты (metal-parts-unity-package.zip, *.obj)
```

## Создание новой партии

Добавьте файл в `src/parts/`, опишите defaults и create(options, materials),
зарегистрируйте в `PARTS` в `registry.js` вместе со спецификацией `controls`
(range / select / checkbox) — селектор, слайдеры, Node-сборщик, тесты и
`catalog.json` подхватят её автоматически. Проверьте конвенции тестом:
`node tools/test-parts.mjs` (origin на земле, userData, имена мешей, tris > 0).

## Лицензии

Код модуля — свободный, можно использовать в своих проектах.
Текстуры — ambientCG, **CC0 1.0** (public domain, атрибуция не нужна).
three.js — MIT.
