(function (global) {
  'use strict';

  const HSL_BANDS = [
    { id: 'red', name: 'Красн.', fullName: 'Красный', color: '#ef4444', center: 0, width: 32 },
    { id: 'orange', name: 'Оранж.', fullName: 'Оранжевый (кожа)', color: '#f97316', center: 30, width: 28 },
    { id: 'yellow', name: 'Жёлт.', fullName: 'Жёлтый', color: '#eab308', center: 60, width: 30 },
    { id: 'green', name: 'Зелён.', fullName: 'Зелёный', color: '#22c55e', center: 125, width: 48 },
    { id: 'blue', name: 'Синий', fullName: 'Голубой / Синий', color: '#3b82f6', center: 215, width: 52 },
    { id: 'purple', name: 'Фиол.', fullName: 'Фиолетовый / Пурпур', color: '#a855f7', center: 292, width: 42 }
  ];

  const PRESETS = [
    {
      id: 'none',
      name: 'Оригинал',
      desc: 'Без стилизации — сбрасывает пресет',
      values: {}
    },
    {
      id: 'bw_classic',
      name: 'Ч/Б Классика',
      desc: 'Контрастная чёрно-белая фотография',
      values: { saturation: -100, contrast: 22, clarity: 18, blacks: -10 }
    },
    {
      id: 'teal_orange',
      name: 'Кино (Teal & Orange)',
      desc: 'Холодные тени и тёплые светлые тона',
      values: { contrast: 14, vibrance: 24, splitShadowHue: 195, splitShadowAmt: 35, splitHighlightHue: 34, splitHighlightAmt: 32 }
    },
    {
      id: 'vintage70',
      name: 'Винтаж 70-х',
      desc: 'Тёплое выцветшее ретро с зерном и мягким контрастом',
      values: { temp: 18, contrast: -12, saturation: -20, blacks: 18, sepia: 28, grain: 22, vignette: 24, lightLeak: 28 }
    },
    {
      id: 'sepia_warm',
      name: 'Тёплая сепия',
      desc: 'Архивный коричневый оттенок старых снимков',
      values: { sepia: 82, contrast: 10, vignette: 30 }
    },
    {
      id: 'pastel',
      name: 'Нежная пастель',
      desc: 'Мягкий свет, приглушённый контраст и воздух',
      values: { exposure: 0.25, contrast: -18, highlights: -20, shadows: 28, saturation: -15, glow: 20 }
    },
    {
      id: 'cyberpunk',
      name: 'Киберпанк Неон',
      desc: 'Фиолетово-циановые тона и хроматический сдвиг',
      values: { contrast: 26, vibrance: 40, tint: 35, splitShadowHue: 270, splitShadowAmt: 42, splitHighlightHue: 185, splitHighlightAmt: 38, chromatic: 4 }
    },
    {
      id: 'nordic',
      name: 'Холодный Нордик',
      desc: 'Скандинавская прохлада и чистые глубокие тени',
      values: { temp: -24, saturation: -22, contrast: 16, clarity: 20, splitShadowHue: 215, splitShadowAmt: 22 }
    },
    {
      id: 'duotone_sunset',
      name: 'Дуотон Закат',
      desc: 'Стильная двухцветная графика в стиле Spotify',
      values: { duotoneAmt: 85, duotoneDark: '#1e1b4b', duotoneLight: '#f97316', contrast: 20 }
    },
    {
      id: 'vhs_retro',
      name: 'Ретро VHS / CRT',
      desc: 'Аналоговые полосы, глитч-сдвиг и виньетка',
      values: { scanlines: 48, chromatic: 5, grain: 25, vignette: 28, contrast: 12 }
    }
  ];

  const FEATURE_CATALOG = [
    // --- LIGHT ---
    {
      id: 'autoEnhance', tab: 'light', mode: 'both', category: 'Свет и экспозиция',
      title: 'Автокоррекция', kind: 'action',
      desc: 'Автоматически анализирует гистограмму и выравнивает контраст, тени и яркость в один клик.'
    },
    {
      id: 'exposure', tab: 'light', mode: 'both', category: 'Свет и экспозиция',
      title: 'Экспозиция (EV)', kind: 'slider', min: -2, max: 2, step: 0.05, default: 0, unit: ' EV',
      desc: 'Имитирует изменение выдержки камеры: равномерно осветляет или затемняет кадр по всему диапазону.'
    },
    {
      id: 'brightness', tab: 'light', mode: 'both', category: 'Свет и экспозиция',
      title: 'Яркость', kind: 'slider', min: -100, max: 100, step: 1, default: 0,
      desc: 'Линейно сдвигает общую светлоту всех пикселей изображения вверх или вниз.'
    },
    {
      id: 'contrast', tab: 'light', mode: 'both', category: 'Свет и экспозиция',
      title: 'Контраст', kind: 'slider', min: -100, max: 100, step: 1, default: 0,
      desc: 'Усиливает или ослабляет разницу между тёмными и светлыми участками кадра.'
    },
    {
      id: 'highlights', tab: 'light', mode: 'both', category: 'Свет и экспозиция',
      title: 'Света (Highlights)', kind: 'slider', min: -100, max: 100, step: 1, default: 0,
      desc: 'Точечно корректирует самые яркие области (небо, блики), не затрагивая тени и средние тона.'
    },
    {
      id: 'shadows', tab: 'light', mode: 'both', category: 'Свет и экспозиция',
      title: 'Тени (Shadows)', kind: 'slider', min: -100, max: 100, step: 1, default: 0,
      desc: 'Проявляет скрытые детали в тёмных участках или делает тени глубже, сохраняя яркие зоны.'
    },
    {
      id: 'whites', tab: 'light', mode: 'both', category: 'Свет и экспозиция',
      title: 'Белые (Whites)', kind: 'slider', min: -100, max: 100, step: 1, default: 0,
      desc: 'Смещает точку белого, определяя максимальную яркость самых светлых точек снимка.'
    },
    {
      id: 'blacks', tab: 'light', mode: 'both', category: 'Свет и экспозиция',
      title: 'Чёрные (Blacks)', kind: 'slider', min: -100, max: 100, step: 1, default: 0,
      desc: 'Настраивает точку чёрного: при минусе добавляет глубины, при плюсе создаёт эффект матовой плёнки.'
    },

    // --- COLOR ---
    {
      id: 'temp', tab: 'color', mode: 'both', category: 'Цвет и баланс белого',
      title: 'Температура (Тёплый / Холодный)', kind: 'slider', min: -100, max: 100, step: 1, default: 0,
      desc: 'Регулирует баланс белого от холодного синего (минус) к тёплому золотисто-оранжевому (плюс).'
    },
    {
      id: 'tint', tab: 'color', mode: 'both', category: 'Цвет и баланс белого',
      title: 'Оттенок (Зелёный / Пурпурный)', kind: 'slider', min: -100, max: 100, step: 1, default: 0,
      desc: 'Убирает паразитный зеленоватый или розовый оттенок от искусственного освещения.'
    },
    {
      id: 'vibrance', tab: 'color', mode: 'both', category: 'Цвет и баланс белого',
      title: 'Красочность (Vibrance)', kind: 'slider', min: -100, max: 100, step: 1, default: 0,
      desc: 'Умная насыщенность: усиливает блёклые цвета и почти не трогает яркие тона и оттенок кожи.'
    },
    {
      id: 'saturation', tab: 'color', mode: 'both', category: 'Цвет и баланс белого',
      title: 'Насыщенность', kind: 'slider', min: -100, max: 100, step: 1, default: 0,
      desc: 'Равномерно меняет интенсивность всех цветов вплоть до полного обесцвечивания (-100).'
    },
    {
      id: 'hue', tab: 'color', mode: 'both', category: 'Цвет и баланс белого',
      title: 'Цветовой тон (Hue)', kind: 'slider', min: -180, max: 180, step: 1, default: 0, unit: '°',
      desc: 'Сдвигает все цвета изображения по цветовому кругу на заданный угол.'
    },
    {
      id: 'bwFilter', tab: 'color', mode: 'both', category: 'Цвет и баланс белого',
      title: 'Ч/Б светофильтры (Красный / Зелёный / Синий)', kind: 'complex',
      desc: 'Переводит кадр в чёрно-белый с имитацией цветных фильтров на объективе (например, красный фильтр делает небо драматично тёмным).'
    },
    {
      id: 'duotoneAmt', tab: 'color', mode: 'both', category: 'Цвет и баланс белого',
      title: 'Дуотон (Карта градиента)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Перекрашивает тени и света в два выбранных цвета, создавая стильный постерный эффект.'
    },
    {
      id: 'splitToning', tab: 'color', mode: 'both', category: 'Цвет и баланс белого',
      title: 'Сплит-тонирование (Тени / Света)', kind: 'complex',
      desc: 'Раздельно окрашивает тёмные и светлые области в выбранные оттенки (классический кино-приём).'
    },
    {
      id: 'dominantPalette', tab: 'color', mode: 'both', category: 'Цвет и баланс белого',
      title: 'Палитра кадра (5 доминантных цветов)', kind: 'info',
      desc: 'Автоматически извлекает 5 главных цветов кадра — клик по образцу копирует цвет для кисти или текста.'
    },

    // --- CURVES & HSL ---
    {
      id: 'toneCurves', tab: 'curves', mode: 'both', category: 'Кривые и выборочный цвет',
      title: 'Тоновая кривая (RGB / R / G / B)', kind: 'complex',
      desc: 'Интерактивный график для точечной коррекции яркости, контраста и цветового баланса по каналам.'
    },
    {
      id: 'hslMixer', tab: 'curves', mode: 'both', category: 'Кривые и выборочный цвет',
      title: 'HSL-микшер (6 цветовых диапазонов)', kind: 'complex',
      desc: 'Позволяет менять оттенок, насыщенность и светлоту только одного цвета (например, неба или листвы).'
    },

    // --- DETAIL ---
    {
      id: 'sharpen', tab: 'detail', mode: 'both', category: 'Детализация и резкость',
      title: 'Резкость (Unsharp Mask)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Повышает чёткость контуров и мелких деталей, делая мягкие кадры более сфокусированными.'
    },
    {
      id: 'clarity', tab: 'detail', mode: 'both', category: 'Детализация и резкость',
      title: 'Чёткость (Микроконтраст)', kind: 'slider', min: -100, max: 100, step: 1, default: 0,
      desc: 'Усиливает локальный контраст в средних тонах, подчёркивая текстуры или смягчая портрет при минусе.'
    },
    {
      id: 'dehaze', tab: 'detail', mode: 'both', category: 'Детализация и резкость',
      title: 'Удаление дымки (Dehaze)', kind: 'slider', min: -50, max: 100, step: 1, default: 0,
      desc: 'Убирает атмосферный туман, засветку и белёсую пелену, возвращая кадру глубину и цвет.'
    },
    {
      id: 'denoise', tab: 'detail', mode: 'both', category: 'Детализация и резкость',
      title: 'Подавление шума (Denoise)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Сглаживает цифровой шум при съёмке в темноте, стараясь сохранить границы объектов чёткими.'
    },
    {
      id: 'grain', tab: 'detail', mode: 'both', category: 'Детализация и резкость',
      title: 'Плёночное зерно', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Добавляет органичную фактурную зернистость, как на классической аналоговой фотоплёнке.'
    },

    // --- EFFECTS ---
    {
      id: 'presets', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Готовые фильтры-пресеты (10 стилей)', kind: 'complex',
      desc: 'Мгновенная стилизация в один клик: Ч/Б, Кино, Винтаж, Сепия, Пастель, Киберпанк, Дуотон, VHS и др.'
    },
    {
      id: 'blur', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Размытие по Гауссу', kind: 'slider', min: 0, max: 30, step: 0.5, default: 0, unit: ' px',
      desc: 'Равномерно размывает всё изображение — полезно для мягких фонов и подложек.'
    },
    {
      id: 'tiltShift', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Радиальное размытие (Эффект боке)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Оставляет центр кадра резким, а края плавно размывает, имитируя портретный объектив.'
    },
    {
      id: 'vignette', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Виньетка', kind: 'slider', min: -100, max: 100, step: 1, default: 0,
      desc: 'Затемняет (при плюсе) или осветляет (при минусе) углы кадра, фокусируя внимание на центре.'
    },
    {
      id: 'glow', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Свечение (Ортон-эффект)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Создаёт мягкое атмосферное свечение вокруг самых ярких источников света и бликов.'
    },
    {
      id: 'lightLeak', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Засветка плёнки (Light Leak)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Накладывает тёплый оранжево-малиновый оптический блик сбоку, как на старых плёночных камерах.'
    },
    {
      id: 'scanlines', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Сканлайны (CRT-монитор)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Добавляет горизонтальные строчные полосы старого телевизора или кинескопа.'
    },
    {
      id: 'halftone', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Полутоновый растр (Газета / Комикс)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Преобразует кадр в сетку типографских точек разного диаметра, как в комиксах и полиграфии.'
    },
    {
      id: 'mirrorMode', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Зеркальный калейдоскоп (Симметрия)', kind: 'complex',
      desc: 'Отражает половину кадра по горизонтали, вертикали или на 4 части (эффект калейдоскопа).'
    },
    {
      id: 'sepia', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Сепия', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Тонирует изображение в тёплую коричневую гамму старинной фотопечати.'
    },
    {
      id: 'invert', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Негатив (Инверсия)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Обращает цвета в противоположные на цветовом круге, как на непроявленной плёнке.'
    },
    {
      id: 'posterize', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Постеризация', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Уменьшает число оттенков на канал, превращая плавные градиенты в стильный плакатный арт.'
    },
    {
      id: 'threshold', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Порог (Бинаризация)', kind: 'slider', min: 0, max: 255, step: 1, default: 0,
      desc: 'Преобразует кадр в чистый графический чёрно-белый рисунок без полутонов (0 = выкл).'
    },
    {
      id: 'solarize', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Соляризация', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Частично инвертирует самые светлые тона — художественный эффект засветки плёнки.'
    },
    {
      id: 'pixelate', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Пикселизация (Мозаика)', kind: 'slider', min: 1, max: 40, step: 1, default: 1, unit: ' px',
      desc: 'Укрупняет пиксели в квадратные блоки в стиле ретро-игр или скрытия деталей.'
    },
    {
      id: 'oilPaint', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Масляная живопись', kind: 'slider', min: 0, max: 5, step: 1, default: 0,
      desc: 'Объединяет близкие по цвету участки в мазки, имитируя рисунок масляными красками.'
    },
    {
      id: 'chromatic', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Хроматическая аберрация / Глитч', kind: 'slider', min: 0, max: 25, step: 1, default: 0, unit: ' px',
      desc: 'Сдвигает красный и синий каналы в разные стороны, создавая оптический или цифровой глитч-эффект.'
    },
    {
      id: 'edgeDetect', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Выделение контуров (Собель)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Находит резкие границы объектов и преобразует кадр в неоновый чертёж или набросок.'
    },
    {
      id: 'emboss', tab: 'effects', mode: 'both', category: 'Эффекты и фильтры',
      title: 'Тиснение (Рельеф)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Придаёт контурам объёмную чеканку, словно изображение выдавлено на металле или бумаге.'
    },
    {
      id: 'borderSize', tab: 'effects', mode: 'both', category: 'Рамки и оформление',
      title: 'Рамка / Поля Polaroid', kind: 'slider', min: 0, max: 80, step: 2, default: 0, unit: ' px',
      desc: 'Добавляет вокруг кадра аккуратную цветную рамку или широкое нижнее поле в стиле Polaroid.'
    },
    {
      id: 'watermarkTile', tab: 'effects', mode: 'both', category: 'Рамки и оформление',
      title: 'Сетка водяных знаков (Copyright)', kind: 'complex',
      desc: 'Накладывает повторяющийся полупрозрачный текст по диагонали для защиты авторских работ.'
    },

    // --- GEOMETRY ---
    {
      id: 'rotateFlip', tab: 'geometry', mode: 'photo', category: 'Геометрия и трансформация',
      title: 'Поворот 90° и Отражение', kind: 'action',
      desc: 'Мгновенно поворачивает фотографию на 90° влево/вправо или отражает по горизонтали/вертикали.'
    },
    {
      id: 'straighten', tab: 'geometry', mode: 'photo', category: 'Геометрия и трансформация',
      title: 'Выравнивание горизонта', kind: 'slider', min: -45, max: 45, step: 0.5, default: 0, unit: '°',
      desc: 'Точно наклоняет кадр от -45° до +45° с сеткой наложения для исправления заваленного горизонта.'
    },
    {
      id: 'perspectiveH', tab: 'geometry', mode: 'photo', category: 'Геометрия и трансформация',
      title: 'Перспектива по горизонтали', kind: 'slider', min: -40, max: 40, step: 1, default: 0,
      desc: 'Исправляет трапециевидное искажение, когда снимок сделан под углом сбоку.'
    },
    {
      id: 'perspectiveV', tab: 'geometry', mode: 'photo', category: 'Геометрия и трансформация',
      title: 'Перспектива по вертикали', kind: 'slider', min: -40, max: 40, step: 1, default: 0,
      desc: 'Выпрямляет «падающие» стены зданий при съёмке снизу вверх или сверху вниз.'
    },
    {
      id: 'cropTool', tab: 'geometry', mode: 'photo', category: 'Геометрия и трансформация',
      title: 'Кадрирование (Crop)', kind: 'tool',
      desc: 'Обрезает лишние края кадра вручную или по пропорциям (1:1, 4:3, 16:9, 3:2, 9:16).'
    },
    {
      id: 'resizeTool', tab: 'geometry', mode: 'photo', category: 'Геометрия и трансформация',
      title: 'Изменение размера (Resize)', kind: 'action',
      desc: 'Масштабирует изображение до точных размеров в пикселях с сохранением пропорций.'
    },

    // --- LOCAL TOOLS & LAYERS ---
    {
      id: 'brushTool', tab: 'layers', mode: 'both', category: 'Рисование, ретушь и текст',
      title: 'Кисть и Ластик', kind: 'tool',
      desc: 'Свободное рисование цветом с выбором размера, мягкости и прозрачности, а также ластик для удаления мазков.'
    },
    {
      id: 'blurBrushTool', tab: 'layers', mode: 'photo', category: 'Рисование, ретушь и текст',
      title: 'Цензура / Размытие кистью', kind: 'tool',
      desc: 'Локально размывает или пикселизирует выбранные места (лица, номера машин, документы).'
    },
    {
      id: 'healTool', tab: 'layers', mode: 'photo', category: 'Рисование, ретушь и текст',
      title: 'Ретушь пятен (Spot Heal)', kind: 'tool',
      desc: 'Убирает пылинки, родинки и мелкие дефекты, плавно подставляя текстуру из соседней области.'
    },
    {
      id: 'textTool', tab: 'layers', mode: 'both', category: 'Рисование, ретушь и текст',
      title: 'Текст, титры и водяной знак', kind: 'tool',
      desc: 'Добавляет надписи поверх фото или видео: выбор шрифта, размера, цвета, обводки, тени и времени показа.'
    },
    {
      id: 'shapeTool', tab: 'layers', mode: 'both', category: 'Рисование, ретушь и текст',
      title: 'Фигуры и стрелки', kind: 'tool',
      desc: 'Рисует стрелки, прямоугольники и круги для акцентирования внимания или аннотаций.'
    },
    {
      id: 'eyedropperTool', tab: 'layers', mode: 'both', category: 'Рисование, ретушь и текст',
      title: 'Пипетка и авто-баланс по точке', kind: 'tool',
      desc: 'Считывает точный RGB/HEX цвет пикселя, берёт его для кисти или настраивает баланс белого по серой точке.'
    },

    // --- VIDEO: TIMELINE & SPEED ---
    {
      id: 'vidTrim', tab: 'vid_timeline', mode: 'video', category: 'Видео: Монтаж и Таймлайн',
      title: 'Обрезка начала и конца (Trim In / Out)', kind: 'complex',
      desc: 'Вырезает нужный фрагмент ролика: задайте точку старта (In) и завершения (Out) ползунками или кнопками на таймлайне.'
    },
    {
      id: 'vidSkipCut', tab: 'vid_timeline', mode: 'video', category: 'Видео: Монтаж и Таймлайн',
      title: 'Вырезание середины клипа (Skip Cut)', kind: 'complex',
      desc: 'Позволяет удалить неудачную паузу или лишний фрагмент из середины видео — при воспроизведении и экспорте он автоматически пропускается.'
    },
    {
      id: 'vidSpeed', tab: 'vid_timeline', mode: 'video', category: 'Видео: Монтаж и Таймлайн',
      title: 'Скорость воспроизведения (0.25× – 4.0×)', kind: 'slider', min: 0.25, max: 4, step: 0.05, default: 1, unit: '×',
      desc: 'Замедляет действие для эффекта Slow-Mo (ниже 1×) или ускоряет для таймлапса (до 4×).'
    },
    {
      id: 'vidReverse', tab: 'vid_timeline', mode: 'video', category: 'Видео: Монтаж и Таймлайн',
      title: 'Реверс (Обратное воспроизведение)', kind: 'toggle',
      desc: 'Проигрывает ролик задом наперёд (от конца к началу) как в реальном времени, так и при экспорте.'
    },
    {
      id: 'vidBoomerang', tab: 'vid_timeline', mode: 'video', category: 'Видео: Монтаж и Таймлайн',
      title: 'Бумеранг (Ping-Pong) и Зацикливание', kind: 'toggle',
      desc: 'Проигрывает фрагмент вперёд и плавно обратно по кругу — популярный эффект для Reels и Stories.'
    },
    {
      id: 'vidFrameStep', tab: 'vid_timeline', mode: 'video', category: 'Видео: Монтаж и Таймлайн',
      title: 'Покадровая навигация и Стоп-кадр в Фото', kind: 'action',
      desc: 'Перематывает видео ровно на 1 кадр назад/вперёд и переносит любой кадр в Фоторедактор AZ90.'
    },

    // --- VIDEO: MOTION & CINEMA EFFECTS ---
    {
      id: 'vidFadeIn', tab: 'vid_timeline', mode: 'video', category: 'Видео: Движение и Переходы',
      title: 'Плавное появление (Fade In)', kind: 'slider', min: 0, max: 3, step: 0.1, default: 0, unit: ' с',
      desc: 'Плавный выход картинки из чёрного (или белого) в начале видеоролика.'
    },
    {
      id: 'vidFadeOut', tab: 'vid_timeline', mode: 'video', category: 'Видео: Движение и Переходы',
      title: 'Плавное затухание (Fade Out)', kind: 'slider', min: 0, max: 3, step: 0.1, default: 0, unit: ' с',
      desc: 'Плавный уход кадра в темноту в самом конце фрагмента.'
    },
    {
      id: 'vidKenBurns', tab: 'vid_timeline', mode: 'video', category: 'Видео: Движение и Переходы',
      title: 'Зум Кена Бёрнса (Наезд / Отъезд камеры)', kind: 'slider', min: -50, max: 50, step: 1, default: 0, unit: '%',
      desc: 'Добавляет плавное движение камеры: постепенное приближение (плюс) или отдаление (минус) от начала к концу клипа.'
    },
    {
      id: 'vidShake', tab: 'vid_timeline', mode: 'video', category: 'Видео: Движение и Переходы',
      title: 'Тряска камеры (Action Shake)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Добавляет динамическую вибрацию кадра для экшн-сцен, взрывов или музыкальных бит-дропов.'
    },
    {
      id: 'vidStabilizeCrop', tab: 'vid_timeline', mode: 'video', category: 'Видео: Движение и Переходы',
      title: 'Анти-тряска краёв (Кроп-стабилизация)', kind: 'slider', min: 0, max: 25, step: 1, default: 0, unit: '%',
      desc: 'Убирает дёрганые края при тряске и аккуратно подрезает периметр кадра.'
    },
    {
      id: 'vidCinemaBars', tab: 'vid_timeline', mode: 'video', category: 'Видео: Киноэффекты',
      title: 'Кино-полосы 2.39:1 (Letterbox)', kind: 'slider', min: 0, max: 22, step: 1, default: 0, unit: '%',
      desc: 'Добавляет чёрные полосы сверху и снизу экрана, придавая ролику атмосферу большого кино.'
    },
    {
      id: 'vidVhs', tab: 'vid_timeline', mode: 'video', category: 'Видео: Киноэффекты',
      title: 'Эффект VHS-кассеты (Помехи и джиттер)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Имитирует старую видеокассету: бегущая полоса помех, дрожание строк, сдвиг цвета и ретро-шум.'
    },
    {
      id: 'vidPulse', tab: 'vid_timeline', mode: 'video', category: 'Видео: Киноэффекты',
      title: 'Музыкальный стробоскоп / Пульсация', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Создаёт ритмичные световые импульсы яркости и масштаба в такт времени — идеально для клипов.'
    },

    // --- VIDEO: AUDIO ---
    {
      id: 'vidVolume', tab: 'vid_audio', mode: 'video', category: 'Видео: Аудио-студия',
      title: 'Громкость звука (0% – 200%)', kind: 'slider', min: 0, max: 200, step: 5, default: 100, unit: '%',
      desc: 'Регулирует громкость видео или усиливает тихий голос до 200% (или полностью отключает кнопкой Mute).'
    },
    {
      id: 'vidBass', tab: 'vid_audio', mode: 'video', category: 'Видео: Аудио-студия',
      title: 'Эквалайзер: Басы (Bass Boost)', kind: 'slider', min: -15, max: 18, step: 1, default: 0, unit: ' дБ',
      desc: 'Усиливает или ослабляет низкие частоты (100 Гц) — делает звук более глубоким и объёмным.'
    },
    {
      id: 'vidTreble', tab: 'vid_audio', mode: 'video', category: 'Видео: Аудио-студия',
      title: 'Эквалайзер: Высокие частоты (Чёткость речи)', kind: 'slider', min: -15, max: 18, step: 1, default: 0, unit: ' дБ',
      desc: 'Добавляет яркости и разборчивости голосу или приглушает резкий свист.'
    },
    {
      id: 'vidMuffle', tab: 'vid_audio', mode: 'video', category: 'Видео: Аудио-студия',
      title: 'Эффект «Звук из-за стены» (Low-Pass)', kind: 'slider', min: 0, max: 100, step: 1, default: 0,
      desc: 'Срезает верхние частоты, создавая атмосферное глухое звучание для интро и воспоминаний.'
    },
    {
      id: 'vidAudioFade', tab: 'vid_audio', mode: 'video', category: 'Видео: Аудио-студия',
      title: 'Плавное нарастание и затухание звука', kind: 'complex',
      desc: 'Автоматически делает звук тише в начале и конце ролика, чтобы не было резких щелчков.'
    },
    {
      id: 'vidCustomAudio', tab: 'vid_audio', mode: 'video', category: 'Видео: Аудио-студия',
      title: 'Наложение своей музыки (MP3 / WAV / OGG)', kind: 'action',
      desc: 'Позволяет загрузить фоновую музыку или озвучку и смешать её с оригинальной дорожкой видео (включая экспорт).'
    },

    // --- VIDEO: SOCIAL & TIMED OVERLAYS ---
    {
      id: 'vidSocialAspect', tab: 'vid_social', mode: 'video', category: 'Видео: Соцсети, Титры и Экспорт',
      title: 'Формат под соцсети (16:9, 9:16 Reels, 1:1, 4:5)', kind: 'complex',
      desc: 'Мгновенно меняет пропорции кадра под YouTube, Shorts/TikTok или Instagram с выбором размытого фона или заполнения.'
    },
    {
      id: 'vidBgFillMode', tab: 'vid_social', mode: 'video', category: 'Видео: Соцсети, Титры и Экспорт',
      title: 'Размытый фон по краям (Blurred Fill)', kind: 'complex',
      desc: 'Заполняет пустые поля размытой копией самого видео — стандартный приём при публикации горизонтального видео в 9:16.'
    },
    {
      id: 'vidTimecode', tab: 'vid_social', mode: 'video', category: 'Видео: Соцсети, Титры и Экспорт',
      title: 'Штамп таймкода и «REC ●» видоискателя', kind: 'toggle',
      desc: 'Накладывает живой счётчик времени 00:00.00 и индикатор записи камеры прямо на видео.'
    },
    {
      id: 'vidProgressBar', tab: 'vid_social', mode: 'video', category: 'Видео: Соцсети, Титры и Экспорт',
      title: 'Полоса прогресса видео сверху/снизу', kind: 'toggle',
      desc: 'Рисует стильную цветную линию прогресса длительности ролика (удерживает внимание зрителя в Reels).'
    },
    {
      id: 'vidTimedTexts', tab: 'vid_social', mode: 'video', category: 'Видео: Соцсети, Титры и Экспорт',
      title: 'Субтитры и титры по таймингу', kind: 'complex',
      desc: 'Задайте время появления (От) и исчезновения (До) в секундах для каждой текстовой надписи.'
    },
    {
      id: 'vidFlipRotate', tab: 'vid_social', mode: 'video', category: 'Видео: Соцсети, Титры и Экспорт',
      title: 'Поворот ±90° и Отражение видео', kind: 'action',
      desc: 'Поворачивает или зеркально отражает видеокадр на лету.'
    },
    {
      id: 'vidExportWebM', tab: 'vid_social', mode: 'video', category: 'Видео: Соцсети, Титры и Экспорт',
      title: 'Рендер и экспорт готового видео (WebM)', kind: 'action',
      desc: 'Записывает смонтированное видео со всеми фильтрами, скоростью, музыкой, титрами и форматом в файл для скачивания.'
    }
  ];

  global.VibeCatalog = {
    HSL_BANDS,
    PRESETS,
    FEATURE_CATALOG
  };
})(window);
