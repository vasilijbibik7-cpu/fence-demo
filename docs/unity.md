# Экспорт и импорт в Unity

### Конвенции kit-of-parts (важно для сборки в Unity)

- метры, Y вверх; origin партии **на земле** (заглубления стоек уходят под 0 — это норма);
- +X вдоль длины, Z — толщина/глубина;
- имена мешей стабильны (`Post_N`, `RailTop_N`, `Leaf_1`, `GrateSheet`, `BeamX_0_front`...);
- UV в метрах/тайл → в Unity `Tiling (1,1)` даёт ту же картинку;
- `group.userData = { part, options, stats }` — всегда знает, чем собрана.

Ставите партии рядом — они стыкуются: высота и толщина совпадают, у калитки просвет
створа равен сумме ширин створок, створки поворачиваются вокруг своей оси петель.

## Экспорт в Unity

### 0. Готовый пакет (без сборки)
В панели демо есть ссылка **export/metal-parts-unity-package.zip** — уже собранный архив
(собран `node tools/build-unity-package.mjs`: все партии + общий комплект текстур
+ catalog.json + C#-скрипт). Можно скачать и сразу распаковать в Unity.

### 1. Кнопка в демо — «Unity-пакет (.zip)»
Скачивается архив с текущей партией (структура та же, что и в Node-пакете).

### 2. Node-скрипт — без браузера (для CI)

```
node tools/setup-node-links.mjs                        # один раз
node tools/test-parts.mjs                              # смоук-тест всех партий
node tools/build-unity-package.mjs                     # все партии
node tools/build-unity-package.mjs --parts fence,gate  # только выбранные
node tools/build-unity-package.mjs --fence-sections 4 --fence-width 2.5
node tools/check-package.mjs                           # что внутри готового ZIP
```

Результат: `export/metal-parts-unity-package.zip` (~47 МБ: 67 OBJ + общие текстуры + wood PNG +
catalog.json + C#-скрипты) и отдельные `export/<part>.obj/.mtl`.

### 3. GLB — вариант с альфой
Кнопка «⬇ GLB» выгружает текущий вид (с альфа-клиппингом) в бинарный glTF
с сохранением иерархии (`Leaf_N` остаётся целиком подвижной группой — петли работают).
Импортируется в Unity через пакет `glTFast`. В OBJ альфы нет — решётка выгружается геометрией.

## Импорт в Unity (кратко)

1. Распаковать архив в корень проекта (создастся `Assets/MetalParts/`).
2. Импортировать OBJ как **Model** (Unity создаст материалы `Fence_Frame`, `Fence_Grate`).
3. **Tools → Metal Parts → Настроить материалы** → «Настроить».
4. Собрать конструкцию: партии стыкуются по высоте/толщине, шаг секций =
   `sectionWidth` из `catalog.json`; створки ворот анимируются поворотом `Leaf_N`.
5. Масштаб — в метрах (1 unit = 1 m).

Подробности и таблица настроек импорта текстур — в `unity/README.md`.
