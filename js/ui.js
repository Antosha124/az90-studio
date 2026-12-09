(function (global) {
  'use strict';

  class EditorUI {
    constructor(state, engine, videoEngine, appActions) {
      this.state = state;
      this.engine = engine;
      this.videoEngine = videoEngine;
      this.actions = appActions;

      this.inspectorTabs = document.getElementById('inspectorTabs');
      this.inspectorBody = document.getElementById('inspectorBody');
      this.toolContextBar = document.getElementById('toolContextBar');
      this.curveWidget = null;
      this.guideFilter = 'all';
    }

    getFeature(id) {
      return global.VibeCatalog.FEATURE_CATALOG.find((f) => f.id === id);
    }

    renderTabs() {
      const isVideo = this.state.mode === 'video';
      const tabs = isVideo
        ? [
            ['vid_timeline', 'Монтаж'],
            ['light', 'Свет'],
            ['color', 'Цвет'],
            ['curves', 'Кривые'],
            ['effects', 'Эффекты'],
            ['vid_audio', 'Аудио'],
            ['vid_social', 'Соцсети']
          ]
        : [
            ['light', 'Свет'],
            ['color', 'Цвет'],
            ['curves', 'Кривые'],
            ['detail', 'Детали'],
            ['effects', 'Эффекты'],
            ['geometry', 'Геом.'],
            ['layers', 'Слои']
          ];

      if (!tabs.some(([id]) => id === this.state.activeTab)) {
        this.state.activeTab = tabs[0][0];
      }

      this.inspectorTabs.innerHTML = '';
      tabs.forEach(([id, label]) => {
        const b = document.createElement('button');
        const isActive = this.state.activeTab === id;
        b.type = 'button';
        b.className = `itab ${isActive ? 'active' : ''}`;
        b.dataset.tab = id;
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', isActive ? 'true' : 'false');
        b.textContent = label;
        b.addEventListener('click', () => this.actions.switchTab(id));
        this.inspectorTabs.appendChild(b);
      });
    }

    renderInspector() {
      this.renderTabs();
      const tab = this.state.activeTab;
      this.inspectorBody.innerHTML = '';

      if (tab === 'light') this._renderLightTab();
      else if (tab === 'color') this._renderColorTab();
      else if (tab === 'curves') this._renderCurvesTab();
      else if (tab === 'detail') this._renderDetailTab();
      else if (tab === 'effects') this._renderEffectsTab();
      else if (tab === 'geometry') this._renderGeometryTab();
      else if (tab === 'layers') this._renderLayersTab();
      else if (tab === 'vid_timeline') this._renderVideoTimelineTab();
      else if (tab === 'vid_audio') this._renderVideoAudioTab();
      else if (tab === 'vid_social') this._renderVideoSocialTab();
    }

    _makeCard(title, resetHandler) {
      const card = document.createElement('div');
      card.className = 'section-card';
      const head = document.createElement('div');
      head.className = 'section-title-row';
      const h = document.createElement('span');
      h.className = 'section-title';
      h.textContent = title;
      head.appendChild(h);
      if (resetHandler) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'section-reset';
        btn.textContent = 'Сброс';
        btn.addEventListener('click', resetHandler);
        head.appendChild(btn);
      }
      card.appendChild(head);
      return card;
    }

    _makeDesc(text) {
      const p = document.createElement('p');
      p.className = 'control-desc';
      p.textContent = text;
      return p;
    }

    _makeToggle(label, checked, descText, onChange) {
      const wrap = document.createElement('div');
      wrap.className = 'control-item';
      const row = document.createElement('label');
      row.className = 'row-between';
      row.style.cursor = 'pointer';
      row.innerHTML = `<span class="control-label">${label}</span>`;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = Boolean(checked);
      cb.addEventListener('change', () => onChange(cb.checked));
      row.appendChild(cb);
      wrap.appendChild(row);
      if (descText) wrap.appendChild(this._makeDesc(descText));
      return wrap;
    }

    _makeSlider(featureId, customOpts) {
      const meta = customOpts || this.getFeature(featureId);
      const val = customOpts ? customOpts.value : this.state.adj[featureId];
      const unit = meta.unit || '';

      const wrap = document.createElement('div');
      wrap.className = 'control-item';

      const head = document.createElement('div');
      head.className = 'control-head';

      const lbl = document.createElement('span');
      lbl.className = 'control-label';
      lbl.textContent = meta.title;

      const valEl = document.createElement('span');
      valEl.className = 'control-val';
      valEl.title = 'Двойной клик — сбросить значение';
      valEl.textContent = `${val}${unit}`;

      head.appendChild(lbl);
      head.appendChild(valEl);

      const input = document.createElement('input');
      input.type = 'range';
      input.min = meta.min;
      input.max = meta.max;
      input.step = meta.step;
      input.value = val;

      const desc = this._makeDesc(meta.desc);

      input.addEventListener('input', () => {
        const num = parseFloat(input.value);
        valEl.textContent = `${num}${unit}`;
        if (customOpts && customOpts.onInput) {
          customOpts.onInput(num);
        } else {
          this.state.adj[featureId] = num;
          if (['straighten', 'perspectiveH', 'perspectiveV'].includes(featureId)) {
            this.state.geomDirty = true;
          }
          this.engine.scheduleRender();
        }
      });

      input.addEventListener('change', () => {
        if (customOpts && customOpts.onCommit) {
          customOpts.onCommit(parseFloat(input.value));
        } else {
          this.actions.commitAdjustment(meta.title);
        }
      });

      valEl.addEventListener('dblclick', () => {
        const def = meta.default !== undefined ? meta.default : 0;
        input.value = def;
        valEl.textContent = `${def}${unit}`;
        if (customOpts && customOpts.onInput) {
          customOpts.onInput(def);
          if (customOpts.onCommit) customOpts.onCommit(def);
        } else {
          this.state.adj[featureId] = def;
          if (['straighten', 'perspectiveH', 'perspectiveV'].includes(featureId)) {
            this.state.geomDirty = true;
          }
          this.engine.scheduleRender();
          this.actions.commitAdjustment(`Сброс: ${meta.title}`);
        }
      });

      wrap.appendChild(head);
      wrap.appendChild(input);
      wrap.appendChild(desc);
      return wrap;
    }

    // ================= PHOTO & SHARED TABS =================

    _renderLightTab() {
      const autoCard = this._makeCard('Умная настройка');
      const autoBtn = document.createElement('button');
      autoBtn.type = 'button';
      autoBtn.className = 'btn btn-primary';
      autoBtn.textContent = '✨ Автокоррекция кадра';
      autoBtn.disabled = !this.state.hasMedia();
      autoBtn.addEventListener('click', () => this.actions.runAutoEnhance());
      autoCard.appendChild(autoBtn);
      autoCard.appendChild(this._makeDesc(this.getFeature('autoEnhance').desc));
      this.inspectorBody.appendChild(autoCard);

      const toneCard = this._makeCard('Баланс света и тона', () => {
        ['exposure', 'brightness', 'contrast', 'highlights', 'shadows', 'whites', 'blacks'].forEach((k) => {
          this.state.adj[k] = 0;
        });
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Сброс света');
        this.renderInspector();
      });
      ['exposure', 'brightness', 'contrast', 'highlights', 'shadows', 'whites', 'blacks'].forEach((id) => {
        toneCard.appendChild(this._makeSlider(id));
      });
      this.inspectorBody.appendChild(toneCard);
    }

    _renderColorTab() {
      // Dominant Palette Strip
      const palCard = this._makeCard('Палитра кадра');
      palCard.appendChild(this._makeDesc(this.getFeature('dominantPalette').desc));
      const strip = document.createElement('div');
      strip.className = 'palette-strip';
      const pal = this.state.dominantPalette.length > 0
        ? this.state.dominantPalette
        : ['#1e293b', '#3b82f6', '#f59e0b', '#94a3b8', '#0f172a'];
      pal.forEach((hex) => {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'palette-swatch';
        sw.style.background = hex;
        sw.title = `${hex.toUpperCase()} — кликните, чтобы взять цвет для кисти и текста`;
        sw.addEventListener('click', () => {
          this.state.toolSettings.brushColor = hex;
          this.state.toolSettings.textColor = hex;
          this.state.toolSettings.shapeColor = hex;
          document.getElementById('hudPixelInfo').textContent = `Взят цвет из палитры: ${hex.toUpperCase()}`;
          this.renderToolContextBar();
        });
        strip.appendChild(sw);
      });
      palCard.appendChild(strip);
      this.inspectorBody.appendChild(palCard);

      const wbCard = this._makeCard('Баланс белого и насыщенность', () => {
        ['temp', 'tint', 'vibrance', 'saturation', 'hue'].forEach((k) => { this.state.adj[k] = 0; });
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Сброс цвета');
        this.renderInspector();
      });
      ['temp', 'tint', 'vibrance', 'saturation', 'hue'].forEach((id) => {
        wbCard.appendChild(this._makeSlider(id));
      });
      this.inspectorBody.appendChild(wbCard);

      // B&W Channel Mixer
      const bwCard = this._makeCard('Ч/Б светофильтры (Channel Mixer)', () => {
        this.state.adj.bwMode = false;
        this.state.adj.bwRed = 30;
        this.state.adj.bwGreen = 59;
        this.state.adj.bwBlue = 11;
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Сброс Ч/Б фильтра');
        this.renderInspector();
      });
      bwCard.appendChild(this._makeToggle('Включить Ч/Б микшер каналов', this.state.adj.bwMode, this.getFeature('bwFilter').desc, (val) => {
        this.state.adj.bwMode = val;
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Ч/Б микшер');
      }));
      bwCard.appendChild(this._makeSlider('bwRed', {
        title: 'Красный канал', min: 0, max: 100, step: 1, default: 30, unit: '%',
        value: this.state.adj.bwRed,
        desc: 'Усиливает светлоту красных и оранжевых объектов (кожа, закат) на ч/б фото.'
      }));
      bwCard.appendChild(this._makeSlider('bwGreen', {
        title: 'Зелёный канал', min: 0, max: 100, step: 1, default: 59, unit: '%',
        value: this.state.adj.bwGreen,
        desc: 'Регулирует яркость листвы, травы и общую детализацию в ч/б.'
      }));
      bwCard.appendChild(this._makeSlider('bwBlue', {
        title: 'Синий канал', min: 0, max: 100, step: 1, default: 11, unit: '%',
        value: this.state.adj.bwBlue,
        desc: 'Управляет яркостью неба и воды; уменьшение делает небо драматично тёмным.'
      }));
      this.inspectorBody.appendChild(bwCard);

      // Duotone
      const duoCard = this._makeCard('Дуотон (Карта градиента)', () => {
        this.state.adj.duotoneAmt = 0;
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Сброс дуотона');
        this.renderInspector();
      });
      duoCard.appendChild(this._makeSlider('duotoneAmt'));
      const dRow = document.createElement('div');
      dRow.className = 'action-grid-2';
      dRow.appendChild(this._makeColorPicker('Тени:', this.state.adj.duotoneDark, (v) => {
        this.state.adj.duotoneDark = v; this.engine.scheduleRender();
      }, () => this.actions.commitAdjustment('Дуотон тени')));
      dRow.appendChild(this._makeColorPicker('Света:', this.state.adj.duotoneLight, (v) => {
        this.state.adj.duotoneLight = v; this.engine.scheduleRender();
      }, () => this.actions.commitAdjustment('Дуотон света')));
      duoCard.appendChild(dRow);
      this.inspectorBody.appendChild(duoCard);

      // Split Toning
      const splitCard = this._makeCard('Сплит-тонирование (Тени / Света)', () => {
        this.state.adj.splitShadowAmt = 0;
        this.state.adj.splitHighlightAmt = 0;
        this.state.adj.splitBalance = 0;
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Сброс сплит-тонирования');
        this.renderInspector();
      });
      splitCard.appendChild(this._makeDesc(this.getFeature('splitToning').desc));
      splitCard.appendChild(this._makeSlider('splitShadowHue', {
        title: 'Оттенок теней', min: 0, max: 360, step: 1, default: 210, unit: '°',
        value: this.state.adj.splitShadowHue,
        desc: 'Выбирает цвет для тонирования тёмных областей (например, 200° — холодный циан).'
      }));
      splitCard.appendChild(this._makeSlider('splitShadowAmt', {
        title: 'Интенсивность теней', min: 0, max: 100, step: 1, default: 0,
        value: this.state.adj.splitShadowAmt,
        desc: 'Сила окрашивания тёмных участков выбранным оттенком.'
      }));
      splitCard.appendChild(this._makeSlider('splitHighlightHue', {
        title: 'Оттенок светов', min: 0, max: 360, step: 1, default: 40, unit: '°',
        value: this.state.adj.splitHighlightHue,
        desc: 'Выбирает цвет для тонирования светлых участков (например, 35° — тёплое золото).'
      }));
      splitCard.appendChild(this._makeSlider('splitHighlightAmt', {
        title: 'Интенсивность светов', min: 0, max: 100, step: 1, default: 0,
        value: this.state.adj.splitHighlightAmt,
        desc: 'Сила окрашивания ярких областей кадра.'
      }));
      splitCard.appendChild(this._makeSlider('splitBalance', {
        title: 'Баланс Тени ↔ Света', min: -100, max: 100, step: 1, default: 0,
        value: this.state.adj.splitBalance,
        desc: 'Смещает границу распределения между тонированием теней и светов.'
      }));
      this.inspectorBody.appendChild(splitCard);
    }

    _makeColorPicker(lbl, val, onInput, onCommit) {
      const wrap = document.createElement('div');
      wrap.className = 'row-between';
      wrap.innerHTML = `<span class="control-label">${lbl}</span>`;
      const inp = document.createElement('input');
      inp.type = 'color';
      inp.value = val;
      inp.addEventListener('input', () => onInput(inp.value));
      if (onCommit) inp.addEventListener('change', onCommit);
      wrap.appendChild(inp);
      return wrap;
    }

    _renderCurvesTab() {
      const curveCard = this._makeCard('Тоновая кривая', () => {
        const ch = this.state.activeCurveChannel;
        this.state.adj.curves[ch] = [[0, 0], [255, 255]];
        if (this.curveWidget) this.curveWidget.draw();
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Сброс тоновой кривой');
      });
      curveCard.appendChild(this._makeDesc(`${this.getFeature('toneCurves').desc} Клик — добавить точку, двойной клик — удалить.`));

      const box = document.createElement('div');
      box.className = 'curve-box';

      const chRow = document.createElement('div');
      chRow.className = 'curve-channels';
      [['rgb', 'RGB'], ['r', 'Красный'], ['g', 'Зелёный'], ['b', 'Синий']].forEach(([ch, lbl]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `curve-ch-btn ${this.state.activeCurveChannel === ch ? 'active' : ''}`;
        b.textContent = lbl;
        b.addEventListener('click', () => {
          this.state.activeCurveChannel = ch;
          this.renderInspector();
        });
        chRow.appendChild(b);
      });

      const canvas = document.createElement('canvas');
      canvas.id = 'curveCanvas';
      canvas.width = 276;
      canvas.height = 276;
      box.appendChild(chRow);
      box.appendChild(canvas);
      curveCard.appendChild(box);
      this.inspectorBody.appendChild(curveCard);

      this.curveWidget = new global.VibeCurveWidget(
        canvas, this.state,
        () => this.engine.scheduleRender(),
        () => this.actions.commitAdjustment('Тоновая кривая')
      );
      this.curveWidget.draw();

      const hslCard = this._makeCard('HSL-микшер (Выборочный цвет)', () => {
        const band = this.state.activeHslBand;
        this.state.adj.hsl[band] = { h: 0, s: 0, l: 0 };
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Сброс HSL');
        this.renderInspector();
      });
      hslCard.appendChild(this._makeDesc(this.getFeature('hslMixer').desc));

      const pills = document.createElement('div');
      pills.className = 'hsl-pills';
      global.VibeCatalog.HSL_BANDS.forEach((band) => {
        const p = document.createElement('button');
        p.type = 'button';
        p.className = `hsl-pill ${this.state.activeHslBand === band.id ? 'active' : ''}`;
        p.innerHTML = `<span class="hsl-dot" style="background:${band.color}"></span><span>${band.name}</span>`;
        p.title = band.fullName;
        p.addEventListener('click', () => {
          this.state.activeHslBand = band.id;
          this.renderInspector();
        });
        pills.appendChild(p);
      });
      hslCard.appendChild(pills);

      const activeBandId = this.state.activeHslBand;
      const activeBandMeta = global.VibeCatalog.HSL_BANDS.find((b) => b.id === activeBandId);
      const bandVal = this.state.adj.hsl[activeBandId];

      hslCard.appendChild(this._makeSlider('hsl_h', {
        title: `Оттенок (${activeBandMeta.fullName})`,
        min: -45, max: 45, step: 1, default: 0, unit: '°', value: bandVal.h,
        desc: 'Смещает оттенок только выбранного цветового диапазона.',
        onInput: (v) => { bandVal.h = v; this.engine.scheduleRender(); },
        onCommit: () => this.actions.commitAdjustment(`HSL оттенок: ${activeBandMeta.fullName}`)
      }));
      hslCard.appendChild(this._makeSlider('hsl_s', {
        title: `Насыщенность (${activeBandMeta.fullName})`,
        min: -100, max: 100, step: 1, default: 0, value: bandVal.s,
        desc: 'Усиливает или приглушает чистоту выбранного цвета.',
        onInput: (v) => { bandVal.s = v; this.engine.scheduleRender(); },
        onCommit: () => this.actions.commitAdjustment(`HSL насыщенность: ${activeBandMeta.fullName}`)
      }));
      hslCard.appendChild(this._makeSlider('hsl_l', {
        title: `Светлота (${activeBandMeta.fullName})`,
        min: -100, max: 100, step: 1, default: 0, value: bandVal.l,
        desc: 'Делает области выбранного цвета светлее или глубже.',
        onInput: (v) => { bandVal.l = v; this.engine.scheduleRender(); },
        onCommit: () => this.actions.commitAdjustment(`HSL светлота: ${activeBandMeta.fullName}`)
      }));

      this.inspectorBody.appendChild(hslCard);
    }

    _renderDetailTab() {
      const card = this._makeCard('Детализация, резкость и шум', () => {
        ['sharpen', 'clarity', 'dehaze', 'denoise', 'grain'].forEach((k) => { this.state.adj[k] = 0; });
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Сброс детализации');
        this.renderInspector();
      });
      ['sharpen', 'clarity', 'dehaze', 'denoise', 'grain'].forEach((id) => {
        card.appendChild(this._makeSlider(id));
      });
      this.inspectorBody.appendChild(card);
    }

    _renderEffectsTab() {
      const pCard = this._makeCard('Готовые стили (Пресеты)');
      pCard.appendChild(this._makeDesc(this.getFeature('presets').desc));
      const grid = document.createElement('div');
      grid.className = 'preset-grid';
      global.VibeCatalog.PRESETS.forEach((preset) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `preset-btn ${this.state.adj.activePreset === preset.id ? 'active' : ''}`;
        b.innerHTML = `<strong>${preset.name}</strong><span>${preset.desc}</span>`;
        b.addEventListener('click', () => this.actions.applyPreset(preset));
        grid.appendChild(b);
      });
      pCard.appendChild(grid);
      this.inspectorBody.appendChild(pCard);

      const blurCard = this._makeCard('Размытие, свет и оптика', () => {
        ['blur', 'tiltShift', 'vignette', 'glow', 'lightLeak'].forEach((k) => { this.state.adj[k] = 0; });
        this.state.adj.tiltShiftRadius = 42;
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Сброс оптики');
        this.renderInspector();
      });
      ['blur', 'tiltShift'].forEach((id) => blurCard.appendChild(this._makeSlider(id)));
      blurCard.appendChild(this._makeSlider('tiltShiftRadius', {
        title: 'Зона резкости боке', min: 15, max: 85, step: 1, default: 42, unit: '%',
        value: this.state.adj.tiltShiftRadius,
        desc: 'Определяет диаметр резкого центра при включённом радиальном размытии.'
      }));
      ['vignette', 'glow', 'lightLeak'].forEach((id) => blurCard.appendChild(this._makeSlider(id)));
      this.inspectorBody.appendChild(blurCard);

      const artCard = this._makeCard('Художественные и ретро-эффекты', () => {
        ['sepia', 'invert', 'posterize', 'threshold', 'solarize', 'oilPaint', 'chromatic', 'edgeDetect', 'emboss', 'scanlines', 'halftone'].forEach((k) => {
          this.state.adj[k] = 0;
        });
        this.state.adj.pixelate = 1;
        this.state.adj.mirrorMode = 'none';
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Сброс эффектов');
        this.renderInspector();
      });

      // Mirror symmetry selector
      const mirWrap = document.createElement('div');
      mirWrap.className = 'control-item';
      mirWrap.innerHTML = `<span class="control-label">Зеркальный калейдоскоп (Симметрия)</span>`;
      const mirSel = document.createElement('select');
      mirSel.innerHTML = `
        <option value="none">Выключено</option>
        <option value="h">Горизонтальное зеркало (лево → право)</option>
        <option value="v">Вертикальное зеркало (верх → низ)</option>
        <option value="quad">Калейдоскоп 4× (симметрия по осям)</option>
      `;
      mirSel.value = this.state.adj.mirrorMode;
      mirSel.addEventListener('change', () => {
        this.state.adj.mirrorMode = mirSel.value;
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Зеркальный калейдоскоп');
      });
      mirWrap.appendChild(mirSel);
      mirWrap.appendChild(this._makeDesc(this.getFeature('mirrorMode').desc));
      artCard.appendChild(mirWrap);

      ['scanlines', 'halftone', 'sepia', 'invert', 'posterize', 'threshold', 'solarize', 'pixelate', 'oilPaint', 'chromatic', 'edgeDetect', 'emboss'].forEach((id) => {
        artCard.appendChild(this._makeSlider(id));
      });
      this.inspectorBody.appendChild(artCard);

      // Frame & Watermark
      const frameCard = this._makeCard('Рамка, Polaroid и Водяной знак', () => {
        this.state.adj.borderSize = 0;
        this.state.adj.borderColor = '#ffffff';
        this.state.adj.polaroidMode = false;
        this.state.adj.watermarkText = '';
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Сброс оформления');
        this.renderInspector();
      });
      frameCard.appendChild(this._makeSlider('borderSize'));
      frameCard.appendChild(this._makeColorPicker('Цвет рамки', this.state.adj.borderColor, (v) => {
        this.state.adj.borderColor = v; this.engine.scheduleRender();
      }, () => this.actions.commitAdjustment('Цвет рамки')));
      frameCard.appendChild(this._makeToggle('Широкое нижнее поле (Polaroid)', this.state.adj.polaroidMode, 'Создаёт широкую нижнюю рамку в стиле моментальных фотокарточек Polaroid.', (val) => {
        this.state.adj.polaroidMode = val;
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Режим Polaroid');
      }));

      const wmWrap = document.createElement('div');
      wmWrap.className = 'control-item';
      wmWrap.innerHTML = `<span class="control-label">Сетка водяных знаков (Copyright)</span>`;
      const wmInp = document.createElement('input');
      wmInp.type = 'text';
      wmInp.placeholder = 'Например: © AZ90 studio';
      wmInp.value = this.state.adj.watermarkText;
      wmInp.addEventListener('input', () => {
        this.state.adj.watermarkText = wmInp.value;
        this.engine.scheduleRender();
      });
      wmInp.addEventListener('change', () => this.actions.commitAdjustment('Водяной знак'));
      wmWrap.appendChild(wmInp);
      wmWrap.appendChild(this._makeDesc(this.getFeature('watermarkTile').desc));
      frameCard.appendChild(wmWrap);

      frameCard.appendChild(this._makeSlider('watermarkOpacity', {
        title: 'Прозрачность водяного знака', min: 5, max: 80, step: 1, default: 24, unit: '%',
        value: this.state.adj.watermarkOpacity,
        desc: 'Регулирует заметность повторяющегося текста поверх работы.'
      }));

      this.inspectorBody.appendChild(frameCard);
    }

    _renderGeometryTab() {
      const rfCard = this._makeCard('Поворот и отражение');
      rfCard.appendChild(this._makeDesc(this.getFeature('rotateFlip').desc));
      const g2 = document.createElement('div');
      g2.className = 'action-grid-2';
      [
        ['↺ −90°', () => this.actions.rotate90(-1)],
        ['↻ +90°', () => this.actions.rotate90(1)],
        ['⇄ Отразить гор.', () => this.actions.flip('h')],
        ['⇅ Отразить верт.', () => this.actions.flip('v')]
      ].forEach(([txt, fn]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-sm';
        b.textContent = txt;
        b.disabled = !this.state.hasImage;
        b.addEventListener('click', fn);
        g2.appendChild(b);
      });
      rfCard.appendChild(g2);
      this.inspectorBody.appendChild(rfCard);

      const perspCard = this._makeCard('Горизонт и перспектива', () => {
        this.state.adj.straighten = 0;
        this.state.adj.perspectiveH = 0;
        this.state.adj.perspectiveV = 0;
        this.state.geomDirty = true;
        this.engine.scheduleRender();
        this.actions.commitAdjustment('Сброс перспективы');
        this.renderInspector();
      });
      ['straighten', 'perspectiveH', 'perspectiveV'].forEach((id) => {
        perspCard.appendChild(this._makeSlider(id));
      });
      this.inspectorBody.appendChild(perspCard);

      const cropCard = this._makeCard('Кадрирование (Обрезка)');
      cropCard.appendChild(this._makeDesc(this.getFeature('cropTool').desc));
      const cropBtn = document.createElement('button');
      cropBtn.type = 'button';
      cropBtn.className = 'btn btn-primary btn-sm';
      cropBtn.textContent = '✂ Открыть рамку кадрирования';
      cropBtn.disabled = !this.state.hasImage;
      cropBtn.addEventListener('click', () => this.actions.setTool('crop'));
      cropCard.appendChild(cropBtn);
      this.inspectorBody.appendChild(cropCard);

      const rCard = this._makeCard('Изменение размера (Resize)');
      rCard.appendChild(this._makeDesc(this.getFeature('resizeTool').desc));
      const curW = this.state.baseCanvas.width || 1280;
      const curH = this.state.baseCanvas.height || 860;
      const aspect = curW / Math.max(1, curH);

      const row = document.createElement('div');
      row.className = 'action-grid-2';
      const wInput = document.createElement('input');
      wInput.type = 'number'; wInput.min = 16; wInput.max = 8000; wInput.value = curW;
      const hInput = document.createElement('input');
      hInput.type = 'number'; hInput.min = 16; hInput.max = 8000; hInput.value = curH;

      const lockLabel = document.createElement('label');
      lockLabel.className = 'row-between';
      lockLabel.innerHTML = `<span class="control-label">Сохранять пропорции</span>`;
      const lockCb = document.createElement('input');
      lockCb.type = 'checkbox'; lockCb.checked = true;
      lockLabel.appendChild(lockCb);

      wInput.addEventListener('input', () => {
        if (lockCb.checked && wInput.value) hInput.value = Math.max(16, Math.round(parseInt(wInput.value, 10) / aspect));
      });
      hInput.addEventListener('input', () => {
        if (lockCb.checked && hInput.value) wInput.value = Math.max(16, Math.round(parseInt(hInput.value, 10) * aspect));
      });

      row.appendChild(wInput);
      row.appendChild(hInput);
      rCard.appendChild(row);
      rCard.appendChild(lockLabel);

      const applyResizeBtn = document.createElement('button');
      applyResizeBtn.type = 'button';
      applyResizeBtn.className = 'btn btn-sm';
      applyResizeBtn.textContent = 'Применить новый размер';
      applyResizeBtn.disabled = !this.state.hasImage;
      applyResizeBtn.addEventListener('click', () => {
        const nw = parseInt(wInput.value, 10);
        const nh = parseInt(hInput.value, 10);
        if (nw >= 16 && nh >= 16) this.actions.resizeImage(nw, nh);
      });
      rCard.appendChild(applyResizeBtn);
      this.inspectorBody.appendChild(rCard);
    }

    _renderLayersTab() {
      const pCard = this._makeCard('Слой рисования кистью');
      pCard.appendChild(this._makeDesc('Мазки кисти лежат на отдельном прозрачном слое — их можно стирать ластиком или очистить целиком.'));
      const clearPaintBtn = document.createElement('button');
      clearPaintBtn.type = 'button';
      clearPaintBtn.className = 'btn btn-sm danger-text';
      clearPaintBtn.textContent = 'Очистить мазки кисти';
      clearPaintBtn.disabled = !this.state.hasMedia();
      clearPaintBtn.addEventListener('click', () => this.actions.clearPaintLayer());
      pCard.appendChild(clearPaintBtn);
      this.inspectorBody.appendChild(pCard);

      this._appendOverlayLists();
    }

    _appendOverlayLists() {
      const isVid = this.state.mode === 'video';
      const dur = Math.max(0.5, this.state.video.duration || 8);

      const tCard = this._makeCard(`Текст и титры (${this.state.texts.length})`);
      if (this.state.texts.length === 0) {
        tCard.appendChild(this._makeDesc('Выберите инструмент «Текст» (T) слева и кликните по кадру, чтобы добавить надпись или субтитр.'));
      } else {
        this.state.texts.forEach((t, idx) => {
          const item = document.createElement('div');
          item.className = `layer-item ${this.state.selectedOverlayId === t.id ? 'selected' : ''}`;
          item.style.flexDirection = 'column';
          item.style.alignItems = 'stretch';

          const top = document.createElement('div');
          top.className = 'row-between';
          top.innerHTML = `<div class="layer-item-meta"><strong>${this._escapeHtml(t.text)}</strong><span>${t.size}px • ${t.color}</span></div>`;
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'btn btn-xs danger-text';
          del.textContent = '✕';
          del.addEventListener('click', (e) => {
            e.stopPropagation();
            this.state.texts.splice(idx, 1);
            this.engine.scheduleRender();
            this.actions.commitAdjustment('Удалён текст');
            this.renderInspector();
          });
          top.appendChild(del);
          item.appendChild(top);

          if (isVid) {
            const timingRow = document.createElement('div');
            timingRow.className = 'action-grid-2';
            timingRow.style.marginTop = '6px';
            const sIn = document.createElement('input');
            sIn.type = 'number'; sIn.min = 0; sIn.max = dur; sIn.step = 0.1;
            sIn.value = t.startTime != null ? t.startTime : 0;
            sIn.title = 'Время появления (сек)';
            const eIn = document.createElement('input');
            eIn.type = 'number'; eIn.min = 0; eIn.max = dur; eIn.step = 0.1;
            eIn.value = t.endTime != null ? t.endTime : dur.toFixed(1);
            eIn.title = 'Время исчезновения (сек)';

            sIn.addEventListener('change', () => {
              t.startTime = Math.max(0, parseFloat(sIn.value) || 0);
              this.engine.scheduleRender();
            });
            eIn.addEventListener('change', () => {
              t.endTime = Math.max(0, parseFloat(eIn.value) || dur);
              this.engine.scheduleRender();
            });
            timingRow.appendChild(sIn);
            timingRow.appendChild(eIn);
            item.appendChild(timingRow);
            item.appendChild(this._makeDesc('Интервал показа на видео (От сек — До сек).'));
          }

          item.addEventListener('click', () => {
            this.state.selectedOverlayId = t.id;
            this.actions.setTool('text');
          });
          tCard.appendChild(item);
        });
      }
      this.inspectorBody.appendChild(tCard);

      const sCard = this._makeCard(`Фигуры и стрелки (${this.state.shapes.length})`);
      if (this.state.shapes.length === 0) {
        sCard.appendChild(this._makeDesc('Выберите инструмент «Фигуры» слева и протяните по кадру стрелку, рамку или круг.'));
      } else {
        const names = { arrow: 'Стрелка', rect: 'Прямоугольник', circle: 'Круг' };
        this.state.shapes.forEach((sh, idx) => {
          const item = document.createElement('div');
          item.className = 'layer-item';
          item.innerHTML = `<div class="layer-item-meta"><strong>${names[sh.type] || sh.type}</strong><span>Толщина ${sh.stroke}px • ${sh.color}</span></div>`;
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'btn btn-xs danger-text';
          del.textContent = '✕';
          del.addEventListener('click', () => {
            this.state.shapes.splice(idx, 1);
            this.engine.scheduleRender();
            this.actions.commitAdjustment('Удалена фигура');
            this.renderInspector();
          });
          item.appendChild(del);
          sCard.appendChild(item);
        });
      }
      this.inspectorBody.appendChild(sCard);
    }

    // ================= VIDEO MODE TABS =================

    _renderVideoTimelineTab() {
      const v = this.state.video;
      const dur = Math.max(0.2, Number(v.duration.toFixed(2)));

      // Trim & Skip Cut
      const trimCard = this._makeCard('Обрезка и Вырезание фрагментов', () => {
        v.trimIn = 0; v.trimOut = dur; v.skipEnabled = false;
        this.actions.syncTimelineUI();
        this.videoEngine.renderCurrentFrame(false);
        this.renderInspector();
      });
      trimCard.appendChild(this._makeDesc(this.getFeature('vidTrim').desc));

      trimCard.appendChild(this._makeSlider('vidTrimIn', {
        title: 'Начало клипа (In)', min: 0, max: Math.max(0.1, dur - 0.1), step: 0.05, default: 0, unit: ' с',
        value: Number(v.trimIn.toFixed(2)),
        desc: 'С этой секунды начинается воспроизведение и финальный экспорт видео.',
        onInput: (val) => {
          v.trimIn = Math.min(val, v.trimOut - 0.1);
          this.videoEngine.seek(v.trimIn);
          this.actions.syncTimelineUI();
        },
        onCommit: () => this.actions.commitAdjustment('Точка входа (Trim In)')
      }));
      trimCard.appendChild(this._makeSlider('vidTrimOut', {
        title: 'Конец клипа (Out)', min: 0.1, max: dur, step: 0.05, default: dur, unit: ' с',
        value: Number(v.trimOut.toFixed(2)),
        desc: 'На этой секунде клип завершается — всё, что правее, отрезается.',
        onInput: (val) => {
          v.trimOut = Math.max(val, v.trimIn + 0.1);
          this.videoEngine.seek(v.trimOut);
          this.actions.syncTimelineUI();
        },
        onCommit: () => this.actions.commitAdjustment('Точка выхода (Trim Out)')
      }));

      trimCard.appendChild(this._makeToggle('Вырезать фрагмент из середины (Skip Cut)', v.skipEnabled, this.getFeature('vidSkipCut').desc, (val) => {
        v.skipEnabled = val;
        this.actions.syncTimelineUI();
        this.actions.commitAdjustment('Вырезание середины');
        this.renderInspector();
      }));

      if (v.skipEnabled) {
        trimCard.appendChild(this._makeSlider('vidSkipStart', {
          title: 'Начало вырезаемого куска', min: 0, max: Math.max(0.1, dur - 0.2), step: 0.05, default: Number((dur * 0.3).toFixed(2)), unit: ' с',
          value: Number(v.skipStart.toFixed(2)),
          desc: 'От этой секунды клип автоматически перепрыгнет к концу выреза.',
          onInput: (val) => {
            v.skipStart = Math.min(val, v.skipEnd - 0.1);
            this.actions.syncTimelineUI();
          }
        }));
        trimCard.appendChild(this._makeSlider('vidSkipEnd', {
          title: 'Конец вырезаемого куска', min: 0.1, max: dur, step: 0.05, default: Number((dur * 0.6).toFixed(2)), unit: ' с',
          value: Number(v.skipEnd.toFixed(2)),
          desc: 'С этой секунды воспроизведение продолжится после пропуска.',
          onInput: (val) => {
            v.skipEnd = Math.max(val, v.skipStart + 0.1);
            this.actions.syncTimelineUI();
          }
        }));
      }
      this.inspectorBody.appendChild(trimCard);

      // Speed, Reverse, Boomerang, Loop
      const speedCard = this._makeCard('Скорость и Режим воспроизведения', () => {
        v.speed = 1; v.reverse = false; v.boomerang = false; v.loop = true;
        this.actions.syncTimelineUI();
        this.renderInspector();
      });
      speedCard.appendChild(this._makeSlider('vidSpeed', {
        title: 'Скорость (Slow-Mo / Таймлапс)', min: 0.25, max: 4, step: 0.05, default: 1, unit: '×',
        value: v.speed,
        desc: this.getFeature('vidSpeed').desc,
        onInput: (val) => {
          v.speed = val;
          this.actions.syncTimelineUI();
        },
        onCommit: () => this.actions.commitAdjustment('Скорость видео')
      }));
      speedCard.appendChild(this._makeToggle('Реверс (Воспроизведение назад)', v.reverse, this.getFeature('vidReverse').desc, (val) => {
        v.reverse = val;
        this.actions.commitAdjustment('Реверс видео');
      }));
      speedCard.appendChild(this._makeToggle('Бумеранг (Вперёд ↔ Назад)', v.boomerang, this.getFeature('vidBoomerang').desc, (val) => {
        v.boomerang = val;
        this.actions.commitAdjustment('Бумеранг');
      }));
      speedCard.appendChild(this._makeToggle('Зациклить воспроизведение (Loop)', v.loop, 'Автоматически запускает фрагмент заново по кругу после завершения.', (val) => {
        v.loop = val;
      }));
      this.inspectorBody.appendChild(speedCard);

      // Motion & Cinema Transitions
      const motionCard = this._makeCard('Движение камеры и Переходы', () => {
        v.fadeIn = 0; v.fadeOut = 0; v.kenBurns = 0; v.shake = 0; v.stabilizeCrop = 0;
        this.videoEngine.renderCurrentFrame(false);
        this.renderInspector();
      });
      motionCard.appendChild(this._makeSlider('vidFadeIn', {
        title: 'Плавное появление (Fade In)', min: 0, max: 3, step: 0.1, default: 0, unit: ' с', value: v.fadeIn,
        desc: this.getFeature('vidFadeIn').desc,
        onInput: (val) => { v.fadeIn = val; this.videoEngine.renderCurrentFrame(false); }
      }));
      motionCard.appendChild(this._makeSlider('vidFadeOut', {
        title: 'Плавное затухание (Fade Out)', min: 0, max: 3, step: 0.1, default: 0, unit: ' с', value: v.fadeOut,
        desc: this.getFeature('vidFadeOut').desc,
        onInput: (val) => { v.fadeOut = val; this.videoEngine.renderCurrentFrame(false); }
      }));
      motionCard.appendChild(this._makeSlider('vidKenBurns', {
        title: 'Зум Кена Бёрнса (Наезд / Отъезд)', min: -50, max: 50, step: 1, default: 0, unit: '%', value: v.kenBurns,
        desc: this.getFeature('vidKenBurns').desc,
        onInput: (val) => { v.kenBurns = val; this.videoEngine.renderCurrentFrame(false); }
      }));
      motionCard.appendChild(this._makeSlider('vidShake', {
        title: 'Тряска камеры (Action Shake)', min: 0, max: 100, step: 1, default: 0, value: v.shake,
        desc: this.getFeature('vidShake').desc,
        onInput: (val) => { v.shake = val; this.videoEngine.renderCurrentFrame(false); }
      }));
      motionCard.appendChild(this._makeSlider('vidStabilizeCrop', {
        title: 'Анти-тряска краёв (Кроп-стабилизация)', min: 0, max: 25, step: 1, default: 0, unit: '%', value: v.stabilizeCrop,
        desc: this.getFeature('vidStabilizeCrop').desc,
        onInput: (val) => { v.stabilizeCrop = val; this.videoEngine.renderCurrentFrame(false); }
      }));
      this.inspectorBody.appendChild(motionCard);

      // Cinema & Video FX
      const fxCard = this._makeCard('Киноэффекты для видео', () => {
        v.cinemaBars = 0; v.vhsEffect = 0; v.pulseEffect = 0;
        this.videoEngine.renderCurrentFrame(false);
        this.renderInspector();
      });
      fxCard.appendChild(this._makeSlider('vidCinemaBars', {
        title: 'Кино-полосы 2.39:1 (Letterbox)', min: 0, max: 22, step: 1, default: 0, unit: '%', value: v.cinemaBars,
        desc: this.getFeature('vidCinemaBars').desc,
        onInput: (val) => { v.cinemaBars = val; this.videoEngine.renderCurrentFrame(false); }
      }));
      fxCard.appendChild(this._makeSlider('vidVhs', {
        title: 'Эффект VHS-кассеты (Помехи)', min: 0, max: 100, step: 1, default: 0, value: v.vhsEffect,
        desc: this.getFeature('vidVhs').desc,
        onInput: (val) => { v.vhsEffect = val; this.videoEngine.renderCurrentFrame(false); }
      }));
      fxCard.appendChild(this._makeSlider('vidPulse', {
        title: 'Музыкальный стробоскоп / Пульсация', min: 0, max: 100, step: 1, default: 0, value: v.pulseEffect,
        desc: this.getFeature('vidPulse').desc,
        onInput: (val) => { v.pulseEffect = val; this.videoEngine.renderCurrentFrame(false); }
      }));
      this.inspectorBody.appendChild(fxCard);
    }

    _renderVideoAudioTab() {
      const v = this.state.video;
      const audCard = this._makeCard('Звук и эквалайзер', () => {
        v.volume = 100; v.muted = false; v.bass = 0; v.treble = 0; v.muffle = 0; v.audioFadeIn = 0; v.audioFadeOut = 0;
        this.videoEngine.syncAudioParams();
        this.actions.syncTimelineUI();
        this.renderInspector();
      });

      audCard.appendChild(this._makeToggle('Отключить весь звук (Mute)', v.muted, 'Полностью выключает звук оригинала и наложенной музыки.', (val) => {
        v.muted = val;
        this.videoEngine.syncAudioParams();
        this.actions.syncTimelineUI();
      }));
      audCard.appendChild(this._makeSlider('vidVolume', {
        title: 'Громкость оригинальной дорожки', min: 0, max: 200, step: 5, default: 100, unit: '%', value: v.volume,
        desc: this.getFeature('vidVolume').desc,
        onInput: (val) => { v.volume = val; this.videoEngine.syncAudioParams(); }
      }));
      audCard.appendChild(this._makeSlider('vidBass', {
        title: 'Басы (Bass Boost)', min: -15, max: 18, step: 1, default: 0, unit: ' дБ', value: v.bass,
        desc: this.getFeature('vidBass').desc,
        onInput: (val) => { v.bass = val; this.videoEngine.syncAudioParams(); }
      }));
      audCard.appendChild(this._makeSlider('vidTreble', {
        title: 'Высокие частоты (Чёткость речи)', min: -15, max: 18, step: 1, default: 0, unit: ' дБ', value: v.treble,
        desc: this.getFeature('vidTreble').desc,
        onInput: (val) => { v.treble = val; this.videoEngine.syncAudioParams(); }
      }));
      audCard.appendChild(this._makeSlider('vidMuffle', {
        title: 'Эффект «Звук из-за стены» (Low-Pass)', min: 0, max: 100, step: 1, default: 0, value: v.muffle,
        desc: this.getFeature('vidMuffle').desc,
        onInput: (val) => { v.muffle = val; this.videoEngine.syncAudioParams(); }
      }));
      audCard.appendChild(this._makeSlider('vidAudioFadeIn', {
        title: 'Плавное нарастание звука (Fade In)', min: 0, max: 4, step: 0.1, default: 0, unit: ' с', value: v.audioFadeIn,
        desc: this.getFeature('vidAudioFade').desc,
        onInput: (val) => { v.audioFadeIn = val; this.videoEngine.syncAudioParams(); }
      }));
      audCard.appendChild(this._makeSlider('vidAudioFadeOut', {
        title: 'Плавное затухание звука (Fade Out)', min: 0, max: 4, step: 0.1, default: 0, unit: ' с', value: v.audioFadeOut,
        desc: 'Медленно убавляет громкость к концу клипа.',
        onInput: (val) => { v.audioFadeOut = val; this.videoEngine.syncAudioParams(); }
      }));
      this.inspectorBody.appendChild(audCard);

      // Custom music upload
      const musCard = this._makeCard('Фоновая музыка / Озвучка');
      musCard.appendChild(this._makeDesc(this.getFeature('vidCustomAudio').desc));
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'audio/*'; inp.hidden = true;
      inp.addEventListener('change', () => {
        if (inp.files && inp.files[0]) {
          this.videoEngine.loadCustomAudioFile(inp.files[0]);
          this.renderInspector();
        }
      });
      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = 'btn btn-primary btn-sm';
      pickBtn.textContent = v.customAudioName ? `🎵 ${v.customAudioName}` : '🎵 Выбрать аудиофайл (MP3 / WAV)';
      pickBtn.addEventListener('click', () => inp.click());
      musCard.appendChild(inp);
      musCard.appendChild(pickBtn);

      if (v.customAudioName) {
        musCard.appendChild(this._makeSlider('customAudioVol', {
          title: 'Громкость добавленной музыки', min: 0, max: 150, step: 5, default: 75, unit: '%', value: v.customAudioVolume,
          desc: 'Баланс громкости наложенного музыкального трека.',
          onInput: (val) => { v.customAudioVolume = val; this.videoEngine.syncAudioParams(); }
        }));
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'btn btn-xs danger-text';
        rmBtn.textContent = 'Удалить аудиодорожку';
        rmBtn.addEventListener('click', () => {
          this.videoEngine.clearCustomAudio();
          this.renderInspector();
        });
        musCard.appendChild(rmBtn);
      }
      this.inspectorBody.appendChild(musCard);
    }

    _renderVideoSocialTab() {
      const v = this.state.video;
      const socCard = this._makeCard('Формат под соцсети и Ориентация');

      const aspWrap = document.createElement('div');
      aspWrap.className = 'control-item';
      aspWrap.innerHTML = `<span class="control-label">Пропорции холста</span>`;
      const aspSel = document.createElement('select');
      aspSel.innerHTML = `
        <option value="original">Оригинальные пропорции видео</option>
        <option value="16:9">16:9 — YouTube / Горизонтальное</option>
        <option value="9:16">9:16 — Reels / TikTok / Shorts</option>
        <option value="1:1">1:1 — Квадрат (Пост)</option>
        <option value="4:5">4:5 — Портрет Instagram</option>
      `;
      aspSel.value = v.socialAspect;
      aspSel.addEventListener('change', () => {
        v.socialAspect = aspSel.value;
        this.videoEngine.renderCurrentFrame(false);
        this.actions.fitZoom();
      });
      aspWrap.appendChild(aspSel);
      aspWrap.appendChild(this._makeDesc(this.getFeature('vidSocialAspect').desc));
      socCard.appendChild(aspWrap);

      const bgWrap = document.createElement('div');
      bgWrap.className = 'control-item';
      bgWrap.innerHTML = `<span class="control-label">Заполнение пустых краёв</span>`;
      const bgSel = document.createElement('select');
      bgSel.innerHTML = `
        <option value="blur">Размытый фон из самого видео (Blurred BG)</option>
        <option value="cover">Заполнить экран с обрезкой краёв (Cover)</option>
        <option value="black">Классические чёрные поля</option>
      `;
      bgSel.value = v.bgFillMode;
      bgSel.addEventListener('change', () => {
        v.bgFillMode = bgSel.value;
        this.videoEngine.renderCurrentFrame(false);
      });
      bgWrap.appendChild(bgSel);
      bgWrap.appendChild(this._makeDesc(this.getFeature('vidBgFillMode').desc));
      socCard.appendChild(bgWrap);

      // Rotate & Flip for video
      const rfGrid = document.createElement('div');
      rfGrid.className = 'action-grid-2';
      [
        ['↺ −90°', () => { v.rotateSteps = (v.rotateSteps + 3) % 4; this.videoEngine.renderCurrentFrame(false); this.actions.fitZoom(); }],
        ['↻ +90°', () => { v.rotateSteps = (v.rotateSteps + 1) % 4; this.videoEngine.renderCurrentFrame(false); this.actions.fitZoom(); }],
        ['⇄ Зеркало гор.', () => { v.flipH = !v.flipH; this.videoEngine.renderCurrentFrame(false); }],
        ['⇅ Зеркало верт.', () => { v.flipV = !v.flipV; this.videoEngine.renderCurrentFrame(false); }]
      ].forEach(([lbl, fn]) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'btn btn-sm'; b.textContent = lbl;
        b.addEventListener('click', fn);
        rfGrid.appendChild(b);
      });
      socCard.appendChild(rfGrid);
      socCard.appendChild(this._makeDesc(this.getFeature('vidFlipRotate').desc));
      this.inspectorBody.appendChild(socCard);

      // Video Burn-in Indicators
      const indCard = this._makeCard('Индикаторы поверх видео');
      indCard.appendChild(this._makeToggle('Штамп таймкода и «REC ●»', v.timecode, this.getFeature('vidTimecode').desc, (val) => {
        v.timecode = val;
        this.videoEngine.renderCurrentFrame(false);
      }));
      indCard.appendChild(this._makeToggle('Полоса прогресса видео внизу', v.progressBar, this.getFeature('vidProgressBar').desc, (val) => {
        v.progressBar = val;
        this.videoEngine.renderCurrentFrame(false);
      }));
      indCard.appendChild(this._makeColorPicker('Цвет полосы прогресса', v.progressBarColor, (val) => {
        v.progressBarColor = val;
        this.videoEngine.renderCurrentFrame(false);
      }));
      this.inspectorBody.appendChild(indCard);

      // Timed Subtitles, Shapes & Paint
      this._appendOverlayLists();
    }

    // Floating Context Bar for Active Canvas Tool
    renderToolContextBar() {
      const bar = this.toolContextBar;
      const tool = this.state.activeTool;
      const ts = this.state.toolSettings;
      bar.innerHTML = '';

      if (!this.state.hasMedia() || tool === 'pan') {
        bar.classList.add('hidden');
        return;
      }

      bar.classList.remove('hidden');

      if (tool === 'crop') {
        if (this.state.mode === 'video') {
          bar.innerHTML = `<span style="font-size:12px;">В режиме Видео используйте вкладку <strong>«Соцсети»</strong> для смены формата кадра (16:9, 9:16, 1:1).</span>`;
          return;
        }
        bar.innerHTML = `<span style="font-weight:600;font-size:12px;">Кадрирование:</span>`;
        const ratios = [['Свободно', 0], ['1:1', 1], ['4:3', 4 / 3], ['16:9', 16 / 9], ['3:2', 3 / 2], ['9:16', 9 / 16]];
        ratios.forEach(([label, rVal]) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `btn btn-xs ${Math.abs(this.state.cropAspect - rVal) < 0.01 ? 'active-toggle' : ''}`;
          b.textContent = label;
          b.addEventListener('click', () => {
            this.state.cropAspect = rVal;
            if (rVal > 0) {
              const imgAspect = this.state.baseCanvas.width / Math.max(1, this.state.baseCanvas.height);
              const normRatio = rVal / imgAspect;
              this.state.cropRect.h = Math.min(1 - this.state.cropRect.y, this.state.cropRect.w / normRatio);
            }
            this.engine.renderOverlay();
            this.renderToolContextBar();
          });
          bar.appendChild(b);
        });

        const applyB = document.createElement('button');
        applyB.type = 'button'; applyB.className = 'btn btn-accent btn-xs'; applyB.textContent = '✓ Применить обрезку';
        applyB.addEventListener('click', () => this.actions.applyCrop());
        bar.appendChild(applyB);

        const cancelB = document.createElement('button');
        cancelB.type = 'button'; cancelB.className = 'btn btn-ghost btn-xs'; cancelB.textContent = 'Отмена';
        cancelB.addEventListener('click', () => this.actions.setTool('pan'));
        bar.appendChild(cancelB);
      } else if (tool === 'brush' || tool === 'eraser') {
        if (tool === 'brush') bar.appendChild(this._ctxColor('Цвет:', ts.brushColor, (v) => { ts.brushColor = v; }));
        bar.appendChild(this._ctxRange('Размер:', 2, 120, ts.brushSize, (v) => { ts.brushSize = v; }));
        if (tool === 'brush') bar.appendChild(this._ctxRange('Непрозр.:', 10, 100, Math.round(ts.brushOpacity * 100), (v) => { ts.brushOpacity = v / 100; }));
        bar.appendChild(this._ctxRange('Жёсткость:', 10, 100, Math.round(ts.brushHardness * 100), (v) => { ts.brushHardness = v / 100; }));
      } else if (tool === 'blurbrush') {
        if (this.state.mode === 'video') {
          bar.innerHTML = `<span style="font-size:12px;">Локальная цензура кистью доступна в режиме Фото (или используйте «Стоп-кадр в Фото»).</span>`;
          return;
        }
        const sel = document.createElement('select');
        sel.innerHTML = `<option value="pixelate">Мозаика (цензура)</option><option value="blur">Мягкое размытие</option>`;
        sel.value = ts.blurBrushMode;
        sel.addEventListener('change', () => { ts.blurBrushMode = sel.value; });
        bar.appendChild(sel);
        bar.appendChild(this._ctxRange('Размер:', 12, 140, ts.blurBrushSize, (v) => { ts.blurBrushSize = v; }));
      } else if (tool === 'heal') {
        if (this.state.mode === 'video') {
          bar.innerHTML = `<span style="font-size:12px;">Точечная ретушь пятен доступна в режиме Фото.</span>`;
          return;
        }
        bar.innerHTML = `<span style="font-size:11.5px;color:#34d399;">Кликните или проведите по пятну для маскировки</span>`;
        bar.appendChild(this._ctxRange('Размер:', 8, 80, ts.healSize, (v) => { ts.healSize = v; }));
      } else if (tool === 'text') {
        const selected = this.state.texts.find((t) => t.id === this.state.selectedOverlayId);
        const inp = document.createElement('input');
        inp.type = 'text'; inp.style.width = '150px';
        inp.value = selected ? selected.text : ts.textContent;
        inp.placeholder = 'Введите текст...';
        inp.addEventListener('input', () => {
          ts.textContent = inp.value;
          if (selected) { selected.text = inp.value; this.engine.scheduleRender(); }
        });
        bar.appendChild(inp);
        bar.appendChild(this._ctxColor('', selected ? selected.color : ts.textColor, (v) => {
          ts.textColor = v;
          if (selected) { selected.color = v; this.engine.scheduleRender(); }
        }));
        bar.appendChild(this._ctxRange('Размер:', 14, 140, selected ? selected.size : ts.textSize, (v) => {
          ts.textSize = v;
          if (selected) { selected.size = v; this.engine.scheduleRender(); }
        }));

        const shadowBtn = document.createElement('button');
        shadowBtn.type = 'button';
        shadowBtn.className = `btn btn-xs ${(selected ? selected.shadow : ts.textShadow) ? 'active-toggle' : ''}`;
        shadowBtn.textContent = 'Тень';
        shadowBtn.addEventListener('click', () => {
          ts.textShadow = !ts.textShadow;
          if (selected) selected.shadow = ts.textShadow;
          this.engine.scheduleRender();
          this.renderToolContextBar();
        });
        bar.appendChild(shadowBtn);

        const strokeBtn = document.createElement('button');
        strokeBtn.type = 'button';
        strokeBtn.className = `btn btn-xs ${(selected ? selected.stroke : ts.textStroke) ? 'active-toggle' : ''}`;
        strokeBtn.textContent = 'Обводка';
        strokeBtn.addEventListener('click', () => {
          ts.textStroke = !ts.textStroke;
          if (selected) selected.stroke = ts.textStroke;
          this.engine.scheduleRender();
          this.renderToolContextBar();
        });
        bar.appendChild(strokeBtn);
      } else if (tool === 'shape') {
        const sel = document.createElement('select');
        sel.innerHTML = `<option value="arrow">Стрелка</option><option value="rect">Прямоугольник</option><option value="circle">Круг / Овал</option>`;
        sel.value = ts.shapeType;
        sel.addEventListener('change', () => { ts.shapeType = sel.value; });
        bar.appendChild(sel);
        bar.appendChild(this._ctxColor('Цвет:', ts.shapeColor, (v) => { ts.shapeColor = v; }));
        bar.appendChild(this._ctxRange('Толщина:', 2, 24, ts.shapeStroke, (v) => { ts.shapeStroke = v; }));
      } else if (tool === 'eyedropper') {
        const sel = document.createElement('select');
        sel.innerHTML = `
          <option value="pick">Взять цвет для кисти и текста</option>
          <option value="wb">Авто-баланс белого по клику (серая точка)</option>
        `;
        sel.value = ts.eyedropperMode;
        sel.addEventListener('change', () => { ts.eyedropperMode = sel.value; });
        bar.appendChild(sel);
      }
    }

    _ctxColor(labelText, value, onInput) {
      const wrap = document.createElement('label');
      if (labelText) wrap.textContent = labelText;
      const inp = document.createElement('input');
      inp.type = 'color'; inp.value = value;
      inp.addEventListener('input', () => onInput(inp.value));
      wrap.appendChild(inp);
      return wrap;
    }

    _ctxRange(labelText, min, max, value, onInput) {
      const wrap = document.createElement('label');
      const txt = document.createElement('span');
      txt.textContent = `${labelText} ${value}`;
      const inp = document.createElement('input');
      inp.type = 'range'; inp.style.width = '78px';
      inp.min = min; inp.max = max; inp.value = value;
      inp.addEventListener('input', () => {
        const v = parseInt(inp.value, 10);
        txt.textContent = `${labelText} ${v}`;
        onInput(v);
      });
      wrap.appendChild(txt);
      wrap.appendChild(inp);
      return wrap;
    }

    // Feature Guide Modal ("Все функции + краткое объяснение")
    renderGuideModal() {
      const searchEl = document.getElementById('guideSearch');
      const pillsEl = document.getElementById('guideFilterPills');
      const listEl = document.getElementById('guideList');
      const catalog = global.VibeCatalog.FEATURE_CATALOG;

      const categories = ['all', ...Array.from(new Set(catalog.map((c) => c.category)))];
      pillsEl.innerHTML = '';
      categories.forEach((cat) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `guide-pill ${this.guideFilter === cat ? 'active' : ''}`;
        b.textContent = cat === 'all' ? `Все (${catalog.length})` : cat;
        b.addEventListener('click', () => {
          this.guideFilter = cat;
          this.renderGuideModal();
        });
        pillsEl.appendChild(b);
      });

      const q = (searchEl.value || '').trim().toLowerCase();
      const filtered = catalog.filter((item) => {
        if (this.guideFilter !== 'all' && item.category !== this.guideFilter) return false;
        if (!q) return true;
        return item.title.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
      });

      listEl.innerHTML = '';
      filtered.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'guide-card';
        card.innerHTML = `
          <div class="guide-card-top">
            <h3>${item.title}</h3>
            <span class="guide-cat">${item.category}</span>
          </div>
          <p>${item.desc}</p>
        `;
        const jump = document.createElement('button');
        jump.type = 'button';
        jump.className = 'guide-jump';
        jump.textContent = 'Перейти к инструменту →';
        jump.addEventListener('click', () => {
          document.getElementById('guideModal').classList.add('hidden');
          if (item.mode === 'video' && this.state.mode !== 'video') {
            this.actions.setMode('video');
          } else if (item.mode === 'photo' && this.state.mode !== 'photo') {
            this.actions.setMode('photo');
          }
          this.actions.switchTab(item.tab);
          if (item.id === 'cropTool') this.actions.setTool('crop');
          if (item.id === 'brushTool') this.actions.setTool('brush');
          if (item.id === 'blurBrushTool') this.actions.setTool('blurbrush');
          if (item.id === 'healTool') this.actions.setTool('heal');
          if (item.id === 'textTool') this.actions.setTool('text');
          if (item.id === 'shapeTool') this.actions.setTool('shape');
          if (item.id === 'eyedropperTool') this.actions.setTool('eyedropper');
        });
        card.appendChild(jump);
        listEl.appendChild(card);
      });
    }

    _escapeHtml(str) {
      return str.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
  }

  global.VibeUI = EditorUI;
})(window);
