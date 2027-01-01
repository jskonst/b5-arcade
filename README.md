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
столкновения не снимают жизнь, но сфера щита не перекрывает корабль.
Бочка не поворачивает нос и не даёт толчка. Маневровые двигатели
сбоку чуть светятся; при тяге из сопел идёт узкий голубовато-белый выхлоп.
Сразу повторить бочку нельзя: короткая пауза после оборота, чтобы неуязвимость не была постоянной.

### Клавиатура

| Действие | Клавиши |
| --- | --- |
| Поворот | ← → или A / D |
| Тяга вперёд | ↑ или W |
| Задний ход | ↓ или S |
| Боковой стрейф без поворота | Z / C (влево / вправо) |
| Огонь | Space (удерживать) |
| Бочка влево | Q, Shift+←, Shift+A, или двойной тап ← / A |
| Бочка вправо | E, Shift+→, Shift+D, или двойной тап → / D |
| Рестарт | Enter |

Два коротких нажатия поворота в одну сторону дают бочку без предварительного
поворота носа. Для обычного поворота удерживайте кнопку; одиночное короткое
нажатие даёт небольшой поворот после окна двойного нажатия. Мышью можно
дважды кликнуть по игровому полю слева или справа от корабля, чтобы выбрать
направление бочки. Клики по меню и перетаскивания не считаются.

### Сенсор

- Стик слева: вверх — вперёд, вниз — задний ход, влево/вправо — поворот.
- Резкий двойной флик стика вбок (между рывками вернуть стик к центру) — бочка.
- Двойной свайп влево/вправо по полю — бочка.
- Двойной тап по левому или правому краю поля — бочка.
- Кнопки ⟲ и ⟳ — бочка влево и вправо.
- Удерживайте ↞ или ↠ над стиком для бокового стрейфа. Стрейф не поворачивает нос; короткие импульсы видны с противоположного борта.
- FIRE справа — огонь, пока палец удерживается.
- На game over — тап или Enter.

Клавиатура по-прежнему работает, когда оверлей на экране.

## Скины корабля

Откройте **Mode / skin** внизу экрана. В 3D доступны цвет панелей крыльев
(**Wing panels**) и личная эмблема пилота (**Pilot patch**):
Ivanova (двуглавый орёл), Garibaldi (птица), Sheridan (тигр) или None
(без эмблемы). Это самостоятельные стилизованные миниатюры по мотивам экранных
маркировок, не копии их оригинального рисунка. Мотивы описаны в
[Starship Modeler: Starfury profiles](https://starshipmodeler.com/b5/starfury.htm).
Эмблема проецируется на реальную поверхность верхней части модели, а не на
экран; при крене она вращается вместе с корпусом. Настройка хранится в браузере;
**Reset appearance** возвращает исходные цвета и орла Ивановой.

Если 3D недоступен, автоматически показывается **Trim (2D)** для спрайтовой
окраски вместо выбора эмблемы: исходный рисунок на 2D-текстуре остаётся
нетронутым. Выбранная 3D-эмблема и сохранённый ранее цвет Trim не теряются.
Двигатели, подсвеченная кабина, размеры корабля и коллизии не меняются.

## Эффекты

Пиксельные эффекты взяты из [pixelfx](https://github.com/patch-gg/pixelfx) (MIT, © Patch, Hugo Duprez), выгружены его инструментом `tools/render.mjs --sheet` в спрайт-листы и лежат в `public/fx/` (лицензия — `public/fx/NOTICE.md`). Проигрываются как анимации Phaser с nearest-фильтрацией (`src/fx/pixelfx.ts`):

- мелкий астероид — `small-explosion`, средний/крупный — `plasma-explosion`;
- попадание пули — `hit-spark`, вспышка выстрела — `muzzle-smg`;
- гибель корабля — `implosion`.


### Starfury artwork

The default sprite is an adapted render of [Ivanova’s Fury](https://blendswap.com/blend/12366)
by **ChrisKuhn**, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Changes: isolated the ship from the display scene, re-lit and rendered it from a
near-overhead orthographic angle and 20 roll angles, fitted the renders to the
game sprite, and added projected masks for wing customization. The source Blender file is not bundled.
This sprite is the automatic fallback when the live 3D model is unavailable.

## Спасательная миссия

В каждой волне появляется капсула с сигналом бедствия. Подлетите к голубому
маяку, замедлите Starfury (задним ходом и стрейфом) и удержитесь в круге
с малой скоростью около 1,2 секунды. Всплывающий индикатор показывает прогресс;
быстрый пролёт, бочка или выход из круга сбрасывают его. За спасение начисляются
300 очков, один раз за волну. Можно пропустить капсулу и продолжить обычную
аркаду. Счётчик спасённых капсул сохраняется между волнами до рестарта.
На телефоне сверху дополнительно отображается крупный статус спасения и
полоса сближения. Новых кнопок не требуется.

## Patrol: свободный полёт и гиперврата

В меню **Mode / skin** выберите **Patrol** (или добавьте `?mode=patrol`).
Arcade остаётся отдельным режимом с кольцевым игровым полем и волнами.

В Patrol камера следует за Starfury, поле не устанавливает границы, звёзды
движутся с параллаксом. Навигационная стрелка и направление в HUD ведут к
капсуле. Спасите её, чтобы активировать ворота (янтарный вихрь), затем
влетите внутрь кольца. Переход длится 3,2 секунды: оранжевый вход с
тёмной горловиной, красноватые облака гиперпространства, голубой выход.
Процедурная графика вдохновлена визуальным языком Babylon 5, кадры
сериала не используются. Корабль сохраняет выбранную модель и окраску.
При системном снижении движения вращение и приближение отключаются. После перехода
начинается новый сектор с новой капсулой и воротами. Очки, жизни и число
спасённых сохраняются до рестарта. Полёт через закрытый портал ничего не
делает. Старый сектор очищается, а количество астероидов ограничено.
Это первый прототип бесконечной последовательности секторов, не постоянная
процедурная галактика: станции, сохранение посещённых секторов и разные
типы миссий будут отдельными шагами.

## 3D ship and vector touch stick

The game always uses the live 3D ship when supported. A lightweight
decimated derivative of the same CC BY 4.0 Ivanova’s Fury spacecraft by
ChrisKuhn is rendered using Three.js with twice the previous display size. Background,
physics, hitbox, yaw and gameplay are still Phaser 2D; the model
turns around its true longitudinal axis during barrel rolls. The source
scene, plinth and lights are excluded, materials simplified for the web,
wing panel colours and dorsal pilot decals remain adjustable (trim is a 2D-only control). Nozzle anchors are approximate projected
points. Fallback to the existing sprite is automatic if WebGL or the model
is unavailable. The original source Blender file is not bundled.
Regenerate the derivative with the original authorized BlendSwap file:
`blender -b --disable-autoexec source.blend --python tools/export_starfury_3d.py -- public/ships/starfury-ivanova-web.glb`.

The touch stick always aims in screen/world direction. The ship turns first,
then accelerates along its nose; a turn leaves existing world velocity
untouched, so the ship can visibly drift while facing a new direction.
Small heading corrections produce a brief pair of maneuver plumes,
independently of the main exhaust and manual strafe. Engine plumes are positioned
after the physics step so their origins remain attached even during high-speed
turns. Yaw plumes point forward and aft from opposite engine pods,
using longitudinal bell positions projected through the ship camera. Manual Z/C and touch strafe retain the
existing lateral translation effects.
Roll/strafe touch buttons
and keyboard controls remain available. Legacy ship/pilot URL parameters no
longer select old modes. The ship, collision radius and attached effects
are twice their previous size; the playfield and HUD are unchanged.

### Architecture notes

Phaser owns the simulation, and Three.js only renders the ship into a texture.
Appearance settings and HTML controls are in `starfuryAppearance.ts`;
`starfurySkin.ts` and `starfuryRoll.ts` retain the legacy 2D painter and roll
atlas, while `starfuryPatch.ts` creates the 3D projected decal independently.
A patch-only change does not recreate the 2D roll atlas or reload the GLB.

The next useful refactoring is incremental, not a rewrite: extract the mounted
engine-effects synchronization from `MainScene.ts` (which must remain after
Arcade Physics POST_UPDATE), then extract mission/sector coordination behind
the existing `PatrolTravel` / `RescuePod` boundaries. Keep motion/hitboxes in
Phaser and cover small pure state transitions separately from Playwright's
end-to-end control and renderer tests.

### Raider Delta-V

The triangular raider encounter appears starting with level/sector 2.
Use `?encounter=raiders` to immediately preview it on level 1 (also works with
`?mode=patrol&encounter=raiders`). The raider turns considerably slower than
Starfury, has two rear drives, fires gold pulses and is destroyed by the
fourth charge (+200 score). Starfury takes six accepted hostile charges per
hull; only then does the existing arcade life/respawn mechanic apply.
Asteroid collisions still cost a life; rolls and respawn invulnerability
still protect the player. The HUD shows hull separately from lives.

The ships share a scale based on the [Aurora reference](https://www.b5tech.org/earthalliance/earthallianceshipsandvessels/earthfighters/starfury.html)
(9.56 m length, 17.87 m span) and *Babylon 5: A Call to Arms*, revised
edition (Mongoose Publishing), p.81 (Delta-V length 16 m).
The raider's span, approximately 34.7 m, is inferred from the miniature's
128.56:59.25 width:length, not an independently confirmed canonical figure.
The common game scale is ~5.19 pixels/metre, calibrated by visible
nose-to-tail length in each neutral render. The displayed span follows the
original model proportions rather than stretching wings to a specified span.

The selected model is the [Thingiverse Zephyr](https://www.thingiverse.com/thing:4134929),
original design credited by the uploader to Nadab Göksu, remixed by
Badhaircut55. The converted `raider-zephyr.glb` and top-view sprite
`raider-zephyr-top.png` are separately attributed under the listing's
CC BY-NC-SA 4.0 license; see [asset notice](public/ships/raider-zephyr.LICENSE.md).
Phaser uses the top render without allocating a WebGL context per enemy.
The independent procedural prototype is retained as a fallback source.

## Каталог истребителей

В меню **Mode / skin → Fighter** можно выбрать Aurora или Thunderbolt
(или открыть `?ship=thunderbolt`). Aurora сохраняет прежние цвета, эмблемы и
управление. Thunderbolt имеет отдельную модель, вид сверху на случай отсутствия
WebGL и собственные точки движителей. Перезапуск сохраняет выбор в URL.

В **Encounter** можно сразу выбрать соперника. По умолчанию первый уровень
остаётся астероидным; во втором появляется Raider, в третьем Nial, в четвёртом
Frazi, в пятом Sentri. Далее встречаются уже открытые типы.
Для прямого просмотра: `?encounter=nial`, `?encounter=frazi`,
`?encounter=sentri` (включая Patrol). Сочетания работают, например
`?ship=thunderbolt&encounter=nial&mode=patrol`.

| Корабль | Фракция | Длина | Игровой корпус |
|---|---|---:|---:|
| Aurora | Земной Альянс | 9,56 м | 6 |
| Thunderbolt | Земной Альянс | 15,54 м | 6 |
| Delta-V | Рейдеры | 16 м | 4 |
| Nial | Минбарцы | 22 м | 7 |
| Frazi | Нарны | 15,8 м | 6 |
| Sentri | Центавриане | 22,25 м | 4 |

Масштаб единый по видимой длине (пиксели с альфа >16, без прозрачных полей):
Aurora = 1 (9,56 м и 49,64 игровых пикселя), Thunderbolt = 1,63, Delta-V = 1,67,
Nial = 2,30, Frazi = 1,65 и Sentri = 2,33. Оригинальный 2D Aurora остаётся
прежнего размера; его 3D-рендер калиброван по длине равномерным масштабированием.
Игрок и противник используют одинаковую калибровку; геометрия не растягивается.
Размах Nial/Frazi/Sentri оценён по геометрии, а не
объявлен каноническим. У выбранной модели Thunderbolt размах отличается
от 18,7 м с расправленными аэродинамическими поверхностями; геометрию
не растягивали. Корпус и параметры манёвра являются игровыми, не каноническими.

- Nial/Frazi — PNG, отрисованные с подлинных фанатских DXF Марка Кейна (1997).
  Его условия разрешают некоммерческое использование изображений с указанием
  авторства, но запрещают распространять изменённые 3D-файлы.
  [Атрибуция и источники](public/ships/kane-fighters.NOTICE.md).
- Sentri — [самостоятельная временная 3D-модель](public/ships/sentri-original.NOTICE.md),
  без заимствованной геометрии; подходящий оригинал пока недоступен.
- Thunderbolt — [CC BY 4.0, michellej2018](public/ships/thunderbolt.LICENSE.md),
  GLB и собственный резервный рендер.

`src/utils/fighterCatalog.ts` задаёт модели, текстуры, относительный масштаб,
очки корпуса, манёвры, точки двигателей и выстрелов, порядок открытия.
Phaser переиспользует одну симуляцию истребителей; противники рисуются заранее
сгенерированными видами сверху без отдельных WebGL-контекстов. Nial, Frazi
и Sentri периодически выполняют оборот вокруг продольной оси: 16 кадров
реального рендера, индивидуальная длительность и направление. Альфа-маска
коллизии соответствует текущему кадру, а точки эффектов проецируются
на него. При недоступной анимации сохраняется обычный разворот.
Thunderbolt и Aurora по-прежнему вращаются в 3D по Q/E.

### Выбор корабля игрока

В меню **Mode / skin → Fighter** доступны Aurora, Thunderbolt, Zephyr (Delta-V),
Nial, Frazi, Sentri. **Encounter** независимо выбирает противника; выбор корабля
сохраняется в URL при переходе Arcade / Patrol и перезапуске.
Примеры: `?ship=nial&encounter=frazi`, `?ship=zephyr&encounter=sentri`.
Длина, корпус, точки залпа, манёвренность и скорость бочки определены для
каждого корабля; цвета выстрелов различаются. Nial стреляет короткими зелёными лучами поочерёдно из трёх точек (левая, центральная, правая), и за игрока, и за противника, без летящих импульсов. Все три точки спроецированы по ракурсу бочки. Nial/Frazi используют те же
16-кадровые рендеры оригинальных DXF (без распространения геометрии), Zephyr и
Sentri — 3D с резервными 16-кадровыми анимациями. Zephyr получил новый
направленный свет и тени, без изменения силуэта и исходной GLB.
У кораблей не Земного Альянса нет управления окраской и нашивками Aurora.
У Nial и Sentri нет условных реактивных струй. У Zephyr при заметных поворотах
включается соответствующая боковая задняя струя, при прямом движении — обе.
Thunderbolt использует оранжево-янтарный цвет выстрелов, как выхлоп.
Три излучателя Nial и размеры Thunderbolt сверены с фанатскими
[B5 Tech-Manual Nial](https://www.b5tech.org/minbari/minbariships/nial/nial.html) и
[Thunderbolt](https://www.b5tech.org/earthalliance/earthallianceshipsandvessels/earthfighters/tbolt.html);
цвет и конкретная визуализация струй — игровые решения.
