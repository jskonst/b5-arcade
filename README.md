# b5-arcade

Аркадная мини-игра во вселенной «Вавилон 5»: клон Asteroids.
Пилот — **SA-23 Aurora Starfury** (не White Star): четыре мотогондолы крестом,
кокпит в перекрестье, серый металл и жёлто-чёрные полосы Earthforce.
В игре используется штатный PNG корабля с размахом около 43 игровых пикселей. Стекло кабины на самом носу выделяется светлой рамой; файл спрайта не перерисовывается.

Настроение — фанатский [B5: Sector 87](http://mods.firstones.com/sector87/).
Стек: TypeScript + Phaser 3 + Vite (в репозитории Babylon.js нет).

## Запуск

```bash
npm install
npm run dev
```

Сборка и проверка типов: `npm run build`.
Прод-превью: `npm run preview` (base `/b5-arcade/`, как на GitHub Pages).

Сенсорный оверлей сам включается на телефонах, планшетах и узком окне.
На десктопе его можно открыть адресом `?touch=1` и спрятать `?touch=0`.

## Управление

Бочка — оборот вокруг продольной оси (~0.56 с). На спрайтах меняется ракурс,
видны бок и днище корабля; цвета крыльев сохраняются. Пока бочка играется,
столкновения не снимают жизнь.
Сразу повторить бочку нельзя: короткая пауза после оборота, чтобы неуязвимость не была постоянной.

### Клавиатура

| Действие | Клавиши |
| --- | --- |
| Поворот | ← → или A / D |
| Тяга вперёд | ↑ или W |
| Задний ход | ↓ или S |
| Огонь | Space (удерживать) |
| Бочка влево | Q, Shift+←, Shift+A, или двойной тап ← / A |
| Бочка вправо | E, Shift+→, Shift+D, или двойной тап → / D |
| Рестарт | Enter |

Двойной тап поворота — как бочка в Star Fox: два коротких нажатия в ту же сторону.

### Сенсор

- Стик слева: вверх — вперёд, вниз — задний ход, влево/вправо — поворот.
- Резкий двойной флик стика вбок (между рывками вернуть стик к центру) — бочка.
- Двойной свайп влево/вправо по полю — бочка.
- Двойной тап по левому или правому краю поля — бочка.
- Кнопки ⟲ и ⟳ — бочка влево и вправо.
- FIRE справа — огонь, пока палец удерживается.
- На game over — тап или Enter.

Клавиатура по-прежнему работает, когда оверлей на экране.

## Скины корабля

Откройте **Ship skin** внизу экрана и выберите отдельно цвет панелей крыльев
(**Wing panels**) и полос (**Trim**). Настройка хранится в браузере;
**Original colors** возвращает исходную окраску. Двигатели и подсвеченная
кабина не тонируются. Палитра наносится поверх оригинального PNG с
сохранением силуэта, масштаба, прозрачности и коллизий.

## Эффекты

Пиксельные эффекты взяты из [pixelfx](https://github.com/patch-gg/pixelfx) (MIT, © Patch, Hugo Duprez), выгружены его инструментом `tools/render.mjs --sheet` в спрайт-листы и лежат в `public/fx/` (лицензия — `public/fx/NOTICE.md`). Проигрываются как анимации Phaser с nearest-фильтрацией (`src/fx/pixelfx.ts`):

- мелкий астероид — `small-explosion`, средний/крупный — `plasma-explosion`;
- попадание пули — `hit-spark`, вспышка выстрела — `muzzle-smg`;
- гибель корабля — `implosion`;
- неуязвимость во время бочки — щит `divine-shield` в синей палитре.


### Starfury artwork

The default sprite is an adapted render of [Ivanova’s Fury](https://blendswap.com/blend/12366)
by **ChrisKuhn**, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Changes: isolated the ship from the display scene, re-lit and rendered it from a
near-overhead orthographic angle and 20 roll angles, fitted the renders to the
game sprite, and added projected masks for wing customization. The source Blender file is not bundled.
Use `?ship=classic` to compare with the previous sprite.
