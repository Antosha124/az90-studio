(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const state = new global.VibeState.EditorState();
    const mainCanvas = document.getElementById('mainCanvas');
    const overlayCanvas = document.getElementById('overlayCanvas');
    const histCanvas = document.getElementById('histogramCanvas');
    const viewport = document.getElementById('viewport');
    const stageWrap = document.getElementById('stageWrap');
    const stageTransform = document.getElementById('stageTransform');
    const emptyState = document.getElementById('emptyState');
    const statusHud = document.getElementById('statusHud');
    const videoTimelineDock = document.getElementById('videoTimelineDock');

    const hiddenVideoEl = document.getElementById('hiddenVideoEl');
    const customAudioEl = document.getElementById('customAudioEl');

    const engine = new global.VibeCanvasEngine(state, mainCanvas, overlayCanvas, histCanvas);
    const videoEngine = new global.VibeVideoEngine(state, engine, hiddenVideoEl, customAudioEl);

    engine.videoRenderHook = () => {
      if (state.video.hasVideo) videoEngine.renderCurrentFrame(false);
    };

    const actions = {
      commitAdjustment(label) {
        state.pushHistory(label, false);
        updateHistoryButtons();
      },
      switchTab(tab) {
        state.activeTab = tab;
        ui.renderInspector();
      },
      setMode(mode) {
        if (state.mode === mode) return;
        if (mode === 'photo') videoEngine.pause();
        state.mode = mode;

        document.getElementById('modePhotoBtn').classList.toggle('active', mode === 'photo');
        document.getElementById('modeVideoBtn').classList.toggle('active', mode === 'video');
        document.getElementById('openPhotoLabel').classList.toggle('hidden', mode !== 'photo');
        document.getElementById('openVideoLabel').classList.toggle('hidden', mode !== 'video');

        const hasActiveMedia = state.hasMedia();
        emptyState.classList.toggle('hidden', hasActiveMedia);
        stageWrap.classList.toggle('hidden', !hasActiveMedia);
        statusHud.classList.toggle('hidden', !hasActiveMedia);
        videoTimelineDock.classList.toggle('hidden', !(mode === 'video' && state.video.hasVideo));

        if (mode === 'video') {
          state.activeTab = 'vid_timeline';
          if (state.video.hasVideo) {
            videoEngine.renderCurrentFrame(false);
            fitZoomToViewport();
            syncTimelineUI();
          }
        } else {
          state.activeTab = 'light';
          if (state.hasImage) {
            engine.renderNow(false);
            fitZoomToViewport();
          }
        }
        updateHistoryButtons();
        ui.renderInspector();
        ui.renderToolContextBar();
      },
      setTool(tool) {
        state.activeTool = tool;
        document.querySelectorAll('.tool-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.tool === tool);
        });
        tools._updateCursor();
        ui.renderToolContextBar();
        engine.renderOverlay();
      },
      fitZoom() {
        fitZoomToViewport();
      },
      syncTimelineUI() {
        syncTimelineUI();
      },
      runAutoEnhance() {
        if (!state.hasMedia()) return;
        let imgData;
        if (state.mode === 'video') {
          const tmp = document.createElement('canvas');
          const dim = engine.getPreviewDimensions(state.video.width, state.video.height, 640);
          tmp.width = dim.w; tmp.height = dim.h;
          const ctx = tmp.getContext('2d');
          videoEngine._drawRawSourceTo(ctx, dim.w, dim.h, state.video.currentTime);
          imgData = ctx.getImageData(0, 0, dim.w, dim.h);
        } else {
          engine.ensureGeometryCache();
          const dim = engine.getPreviewDimensions(state.geomCanvas.width, state.geomCanvas.height);
          const tmp = document.createElement('canvas');
          tmp.width = dim.w; tmp.height = dim.h;
          tmp.getContext('2d').drawImage(state.geomCanvas, 0, 0, dim.w, dim.h);
          imgData = tmp.getContext('2d').getImageData(0, 0, dim.w, dim.h);
        }
        const autoVals = global.VibeFilters.computeAutoEnhance(imgData);
        Object.assign(state.adj, autoVals);
        engine.scheduleRender();
        state.pushHistory('Автокоррекция', false);
        updateHistoryButtons();
        ui.renderInspector();
      },
      applyPreset(preset) {
        const keepGeom = {
          straighten: state.adj.straighten,
          perspectiveH: state.adj.perspectiveH,
          perspectiveV: state.adj.perspectiveV
        };
        state.resetAdjustments(true);
        Object.assign(state.adj, keepGeom, preset.values);
        state.adj.activePreset = preset.id;
        engine.scheduleRender();
        state.pushHistory(`Пресет: ${preset.name}`, false);
        updateHistoryButtons();
        ui.renderInspector();
      },
      rotate90(dir) {
        if (!state.hasImage || state.mode !== 'photo') return;
        state.baseCanvas = global.VibeGeometry.rotate90(state.baseCanvas, dir);
        state.paintCanvas = global.VibeGeometry.rotate90(state.paintCanvas, dir);
        state.geomDirty = true;
        fitZoomToViewport();
        engine.renderNow(false);
        state.pushHistory(dir > 0 ? 'Поворот +90°' : 'Поворот -90°', true);
        updateHistoryButtons();
        ui.renderInspector();
      },
      flip(axis) {
        if (!state.hasImage || state.mode !== 'photo') return;
        state.baseCanvas = global.VibeGeometry.flipCanvas(state.baseCanvas, axis);
        state.paintCanvas = global.VibeGeometry.flipCanvas(state.paintCanvas, axis);
        state.geomDirty = true;
        engine.renderNow(false);
        state.pushHistory(axis === 'h' ? 'Отражение по горизонтали' : 'Отражение по вертикали', true);
        updateHistoryButtons();
      },
      applyCrop() {
        if (!state.hasImage || state.mode !== 'photo') return;
        state.baseCanvas = global.VibeGeometry.cropCanvas(state.baseCanvas, state.cropRect);
        state.paintCanvas = global.VibeGeometry.cropCanvas(state.paintCanvas, state.cropRect);
        state.cropRect = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
        state.geomDirty = true;
        actions.setTool('pan');
        fitZoomToViewport();
        engine.renderNow(false);
        state.pushHistory('Кадрирование', true);
        updateHistoryButtons();
        ui.renderInspector();
      },
      resizeImage(newW, newH) {
        if (!state.hasImage || state.mode !== 'photo') return;
        state.baseCanvas = global.VibeGeometry.resizeCanvas(state.baseCanvas, newW, newH);
        state.paintCanvas = global.VibeGeometry.resizeCanvas(state.paintCanvas, newW, newH);
        state.geomDirty = true;
        fitZoomToViewport();
        engine.renderNow(false);
        state.pushHistory(`Размер ${newW}×${newH}`, true);
        updateHistoryButtons();
        ui.renderInspector();
      },
      clearPaintLayer() {
        if (!state.hasMedia()) return;
        const ctx = state.paintCanvas.getContext('2d');
        ctx.clearRect(0, 0, state.paintCanvas.width, state.paintCanvas.height);
        engine.scheduleRender();
        state.pushHistory('Очистка слоя кисти', true);
        updateHistoryButtons();
      }
    };

    const ui = new global.VibeUI(state, engine, videoEngine, actions);
    const tools = new global.VibeTools(state, engine, {
      onPanZoom: () => applyStageTransform(),
      onHistoryChange: () => {
        updateHistoryButtons();
        if (state.activeTab === 'layers' || state.activeTab === 'vid_social') ui.renderInspector();
      },
      onOverlaySelect: () => {
        ui.renderToolContextBar();
        if (state.activeTab === 'layers' || state.activeTab === 'vid_social') ui.renderInspector();
      },
      onPixelHover: (info) => {
        document.getElementById('hudPixelInfo').textContent =
          `X:${info.x} Y:${info.y} • RGB(${info.r},${info.g},${info.b}) • ${info.hex.toUpperCase()}`;
      },
      onColorPicked: (hex) => {
        document.getElementById('hudPixelInfo').textContent = `Взят цвет: ${hex.toUpperCase()}`;
        ui.renderToolContextBar();
      },
      onAdjustChange: () => {
        engine.scheduleRender();
        updateHistoryButtons();
        ui.renderInspector();
      }
    });

    engine.onAfterRender = (ms) => {
      if (state.mode === 'video') {
        document.getElementById('hudDimensions').textContent =
          `${mainCanvas.width} × ${mainCanvas.height} px • Видео`;
      } else {
        document.getElementById('hudDimensions').textContent =
          `${state.baseCanvas.width} × ${state.baseCanvas.height} px`;
      }
      document.getElementById('hudRenderTime').textContent = `${ms} мс`;
      applyStageTransform();
    };

    videoEngine.onTimeUpdate = () => syncTimelineUI();
    videoEngine.onPlayStateChange = (playing) => {
      document.getElementById('vidPlayBtn').textContent = playing ? '⏸ Пауза' : '▶ Старт';
    };

    function syncTimelineUI() {
      const v = state.video;
      if (!v.hasVideo) return;
      const dur = Math.max(0.1, v.duration);
      const pct = Math.max(0, Math.min(100, (v.currentTime / dur) * 100));
      document.getElementById('timelinePlayhead').style.left = `${pct}%`;

      const inPct = Math.max(0, Math.min(100, (v.trimIn / dur) * 100));
      const outPct = Math.max(0, Math.min(100, (1 - v.trimOut / dur) * 100));
      const trimBox = document.getElementById('timelineTrimBox');
      trimBox.style.left = `${inPct}%`;
      trimBox.style.right = `${outPct}%`;

      const skipBox = document.getElementById('timelineSkipBox');
      if (v.skipEnabled && v.skipEnd > v.skipStart) {
        skipBox.classList.remove('hidden');
        skipBox.style.left = `${(v.skipStart / dur) * 100}%`;
        skipBox.style.right = `${(1 - v.skipEnd / dur) * 100}%`;
      } else {
        skipBox.classList.add('hidden');
      }

      document.getElementById('vidTimeDisplay').textContent =
        `${videoEngine.formatTime(v.currentTime)} / ${videoEngine.formatTime(dur)}`;
      document.getElementById('vidSpeedBadge').textContent = `${v.speed.toFixed(2).replace(/\.00$/, '.0')}×`;
      document.getElementById('vidMuteBtn').textContent = v.muted ? '🔇 Без звука' : '🔊 Звук';
    }

    function applyStageTransform() {
      if (!state.hasMedia()) return;
      stageTransform.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
      document.getElementById('zoomLabel').textContent = `${Math.round(state.zoom * 100)}%`;
    }

    function fitZoomToViewport() {
      if (!state.hasMedia()) return;
      const vw = Math.max(200, viewport.clientWidth - 48);
      const vh = Math.max(180, viewport.clientHeight - 72);
      const cw = mainCanvas.width || (state.mode === 'video' ? state.video.width : state.baseCanvas.width);
      const ch = mainCanvas.height || (state.mode === 'video' ? state.video.height : state.baseCanvas.height);
      const scale = Math.min(vw / Math.max(1, cw), vh / Math.max(1, ch), 1.5);
      state.zoom = Math.max(0.1, Number(scale.toFixed(2)));
      state.panX = 0;
      state.panY = 0;
      applyStageTransform();
    }

    function updateHistoryButtons() {
      document.getElementById('undoBtn').disabled = !state.canUndo();
      document.getElementById('redoBtn').disabled = !state.canRedo();
      document.getElementById('exportBtn').disabled = !state.hasMedia();
    }

    function loadCanvasIntoEditor(srcCanvas, name) {
      actions.setMode('photo');
      state.hasImage = true;
      state.fileName = (name || 'az90-photo').replace(/\.[^.]+$/, '');
      state.baseCanvas.width = srcCanvas.width;
      state.baseCanvas.height = srcCanvas.height;
      state.baseCanvas.getContext('2d').drawImage(srcCanvas, 0, 0);

      state.paintCanvas.width = srcCanvas.width;
      state.paintCanvas.height = srcCanvas.height;
      state.paintCanvas.getContext('2d').clearRect(0, 0, srcCanvas.width, srcCanvas.height);

      state.texts = [];
      state.shapes = [];
      state.selectedOverlayId = null;
      state.resetAdjustments(false);
      state.history = [];
      state.historyIndex = -1;
      state.geomDirty = true;

      emptyState.classList.add('hidden');
      stageWrap.classList.remove('hidden');
      statusHud.classList.remove('hidden');
      videoTimelineDock.classList.add('hidden');

      engine.renderNow(false);
      fitZoomToViewport();

      state.pushHistory('Открыто фото', true);
      updateHistoryButtons();
      ui.renderInspector();
      ui.renderToolContextBar();
    }

    function onVideoReadyUI() {
      emptyState.classList.add('hidden');
      stageWrap.classList.remove('hidden');
      statusHud.classList.remove('hidden');
      videoTimelineDock.classList.remove('hidden');
      fitZoomToViewport();
      syncTimelineUI();
      state.history = [];
      state.historyIndex = -1;
      state.pushHistory('Открыто видео', false);
      updateHistoryButtons();
      ui.renderInspector();
      ui.renderToolContextBar();
    }

    function loadPhotoFile(file) {
      if (!file || !file.type.startsWith('image/')) return;
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        const maxSide = 3600;
        const scale = Math.max(img.width, img.height) > maxSide
          ? maxSide / Math.max(img.width, img.height) : 1;
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        loadCanvasIntoEditor(c, file.name);
      };
      img.src = url;
    }

    function loadVideoFileEntry(file) {
      if (!file || !file.type.startsWith('video/')) return;
      state.resetAdjustments(false);
      state.resetVideoSettings();
      state.texts = [];
      state.shapes = [];
      actions.setMode('video');
      videoEngine.loadVideoFile(file, onVideoReadyUI);
    }

    // Mode Switcher Buttons
    document.getElementById('modePhotoBtn').addEventListener('click', () => actions.setMode('photo'));
    document.getElementById('modeVideoBtn').addEventListener('click', () => actions.setMode('video'));

    // File Inputs, Drag & Drop, Paste
    document.getElementById('fileInput').addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        loadPhotoFile(e.target.files[0]);
        e.target.value = '';
      }
    });
    document.getElementById('videoFileInput').addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        loadVideoFileEntry(e.target.files[0]);
        e.target.value = '';
      }
    });

    viewport.addEventListener('dragover', (e) => {
      e.preventDefault();
      viewport.classList.add('drag-over');
    });
    viewport.addEventListener('dragleave', () => viewport.classList.remove('drag-over'));
    viewport.addEventListener('drop', (e) => {
      e.preventDefault();
      viewport.classList.remove('drag-over');
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      if (f.type.startsWith('video/')) loadVideoFileEntry(f);
      else if (f.type.startsWith('image/')) loadPhotoFile(f);
    });

    window.addEventListener('paste', (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          loadPhotoFile(item.getAsFile());
          break;
        }
      }
    });

    // Demo Menu (Photos + Videos)
    const demoMenuBtn = document.getElementById('demoMenuBtn');
    const demoMenu = document.getElementById('demoMenu');
    demoMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      demoMenu.classList.toggle('hidden');
    });
    document.addEventListener('click', () => demoMenu.classList.add('hidden'));

    document.querySelectorAll('[data-demo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        demoMenu.classList.add('hidden');
        const type = btn.dataset.demo;
        const canvas = global.VibeDemos.generateDemoCanvas(type);
        loadCanvasIntoEditor(canvas, `az90-demo-${type}`);
      });
    });

    document.querySelectorAll('[data-demo-video]').forEach((btn) => {
      btn.addEventListener('click', () => {
        demoMenu.classList.add('hidden');
        const type = btn.dataset.demoVideo;
        state.resetAdjustments(false);
        state.resetVideoSettings();
        state.texts = [];
        state.shapes = [];
        actions.setMode('video');
        videoEngine.loadProceduralDemo(type);
        onVideoReadyUI();
      });
    });

    // Timeline Controls & Scrubbing
    document.getElementById('vidPlayBtn').addEventListener('click', () => videoEngine.togglePlay());
    document.getElementById('vidStepBackBtn').addEventListener('click', () => {
      videoEngine.pause();
      videoEngine.seek(state.video.currentTime - 1 / 30);
    });
    document.getElementById('vidStepFwdBtn').addEventListener('click', () => {
      videoEngine.pause();
      videoEngine.seek(state.video.currentTime + 1 / 30);
    });
    document.getElementById('vidSetInBtn').addEventListener('click', () => {
      state.video.trimIn = Math.min(state.video.currentTime, state.video.trimOut - 0.1);
      syncTimelineUI();
      if (state.activeTab === 'vid_timeline') ui.renderInspector();
    });
    document.getElementById('vidSetOutBtn').addEventListener('click', () => {
      state.video.trimOut = Math.max(state.video.currentTime, state.video.trimIn + 0.1);
      syncTimelineUI();
      if (state.activeTab === 'vid_timeline') ui.renderInspector();
    });
    document.getElementById('vidMuteBtn').addEventListener('click', () => {
      state.video.muted = !state.video.muted;
      videoEngine.syncAudioParams();
      syncTimelineUI();
      if (state.activeTab === 'vid_audio') ui.renderInspector();
    });
    document.getElementById('vidSnapBtn').addEventListener('click', () => {
      if (!state.video.hasVideo) return;
      videoEngine.pause();
      const snap = videoEngine.captureSnapshotCanvas();
      loadCanvasIntoEditor(snap, `${state.video.fileName}-frame`);
    });

    // Timeline track click & drag scrubbing
    const trackWrap = document.getElementById('timelineTrackWrap');
    let scrubbing = false;
    const scrubFromPointer = (e) => {
      const rect = trackWrap.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      videoEngine.seek(frac * state.video.duration);
    };
    trackWrap.addEventListener('pointerdown', (e) => {
      if (!state.video.hasVideo) return;
      scrubbing = true;
      videoEngine.pause();
      scrubFromPointer(e);
      trackWrap.setPointerCapture(e.pointerId);
    });
    trackWrap.addEventListener('pointermove', (e) => {
      if (scrubbing) scrubFromPointer(e);
    });
    window.addEventListener('pointerup', () => { scrubbing = false; });

    // Tool Rail
    document.querySelectorAll('.tool-btn').forEach((btn) => {
      btn.addEventListener('click', () => actions.setTool(btn.dataset.tool));
    });

    // Topbar Undo / Redo / Compare / Reset / Zoom
    document.getElementById('undoBtn').addEventListener('click', () => {
      if (state.undo()) {
        fitZoomToViewport();
        engine.scheduleRender();
        updateHistoryButtons();
        ui.renderInspector();
        if (state.mode === 'video') syncTimelineUI();
      }
    });
    document.getElementById('redoBtn').addEventListener('click', () => {
      if (state.redo()) {
        fitZoomToViewport();
        engine.scheduleRender();
        updateHistoryButtons();
        ui.renderInspector();
        if (state.mode === 'video') syncTimelineUI();
      }
    });

    const splitBtn = document.getElementById('splitToggleBtn');
    splitBtn.addEventListener('click', () => {
      state.splitCompare = !state.splitCompare;
      splitBtn.classList.toggle('active-toggle', state.splitCompare);
      engine.scheduleRender();
    });

    const holdBtn = document.getElementById('holdCompareBtn');
    holdBtn.addEventListener('pointerdown', () => {
      if (!state.hasMedia()) return;
      state.holdOriginal = true;
      holdBtn.classList.add('active-toggle');
      engine.scheduleRender();
    });
    const endHold = () => {
      if (!state.holdOriginal) return;
      state.holdOriginal = false;
      holdBtn.classList.remove('active-toggle');
      engine.scheduleRender();
    };
    window.addEventListener('pointerup', endHold);
    window.addEventListener('pointercancel', endHold);

    document.getElementById('resetAllBtn').addEventListener('click', () => {
      if (!state.hasMedia()) return;
      state.resetAdjustments(false);
      if (state.mode === 'video') state.resetVideoSettings();
      state.texts = [];
      state.shapes = [];
      state.paintCanvas.getContext('2d').clearRect(0, 0, state.paintCanvas.width, state.paintCanvas.height);
      engine.scheduleRender();
      state.pushHistory('Полный сброс', true);
      updateHistoryButtons();
      ui.renderInspector();
      if (state.mode === 'video') syncTimelineUI();
    });

    document.getElementById('zoomInBtn').addEventListener('click', () => {
      state.zoom = Math.min(4, Number((state.zoom * 1.2).toFixed(2)));
      applyStageTransform();
    });
    document.getElementById('zoomOutBtn').addEventListener('click', () => {
      state.zoom = Math.max(0.1, Number((state.zoom / 1.2).toFixed(2)));
      applyStageTransform();
    });
    document.getElementById('zoomFitBtn').addEventListener('click', () => fitZoomToViewport());

    viewport.addEventListener('wheel', (e) => {
      if (!state.hasMedia()) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      state.zoom = Math.max(0.1, Math.min(4, Number((state.zoom * factor).toFixed(2))));
      applyStageTransform();
    }, { passive: false });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      if (state.mode === 'video' && state.video.hasVideo) {
        if (e.code === 'ArrowLeft') {
          e.preventDefault();
          videoEngine.pause();
          videoEngine.seek(state.video.currentTime - 1 / 30);
          return;
        }
        if (e.code === 'ArrowRight') {
          e.preventDefault();
          videoEngine.pause();
          videoEngine.seek(state.video.currentTime + 1 / 30);
          return;
        }
        if (e.code === 'KeyK') {
          e.preventDefault();
          videoEngine.togglePlay();
          return;
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) document.getElementById('redoBtn').click();
        else document.getElementById('undoBtn').click();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        document.getElementById('redoBtn').click();
      }
    });

    // Guide Modal
    const guideModal = document.getElementById('guideModal');
    const openGuide = () => {
      guideModal.classList.remove('hidden');
      ui.renderGuideModal();
    };
    document.getElementById('guideBtn').addEventListener('click', openGuide);
    document.getElementById('emptyGuideBtn').addEventListener('click', openGuide);
    document.getElementById('closeGuideBtn').addEventListener('click', () => guideModal.classList.add('hidden'));
    document.getElementById('guideSearch').addEventListener('input', () => ui.renderGuideModal());
    guideModal.addEventListener('click', (e) => {
      if (e.target === guideModal) guideModal.classList.add('hidden');
    });

    // Photo & Video Export Modals
    const exportModal = document.getElementById('exportModal');
    const exportFormat = document.getElementById('exportFormat');
    const exportQuality = document.getElementById('exportQuality');
    const exportQualityRow = document.getElementById('exportQualityRow');
    let fullExportCanvas = null;

    const vidExportModal = document.getElementById('videoExportModal');
    const vidExportProgressWrap = document.getElementById('vidExportProgressWrap');
    const vidExportProgressFill = document.getElementById('vidExportProgressFill');
    const vidExportPct = document.getElementById('vidExportPct');
    const confirmVidExportBtn = document.getElementById('confirmVidExportBtn');

    function updateExportPreviewStats() {
      if (!fullExportCanvas) return;
      const mime = exportFormat.value;
      exportQualityRow.classList.toggle('hidden', mime === 'image/png');
      document.getElementById('exportQualityVal').textContent = `${exportQuality.value}%`;
      document.getElementById('exportResVal').textContent = `${fullExportCanvas.width} × ${fullExportCanvas.height} px`;
      const q = parseInt(exportQuality.value, 10) / 100;
      fullExportCanvas.toBlob((blob) => {
        if (!blob) return;
        const kb = blob.size / 1024;
        document.getElementById('exportSizeVal').textContent =
          kb > 1024 ? `${(kb / 1024).toFixed(2)} МБ` : `${Math.round(kb)} КБ`;
      }, mime, q);
    }

    document.getElementById('exportBtn').addEventListener('click', () => {
      if (!state.hasMedia()) return;
      if (state.mode === 'video') {
        const v = state.video;
        const trimLen = Math.max(0.1, v.trimOut - v.trimIn);
        const skipLen = (v.skipEnabled && v.skipEnd > v.skipStart) ? Math.min(trimLen * 0.8, v.skipEnd - v.skipStart) : 0;
        const estDur = ((trimLen - skipLen) * (v.boomerang ? 2 : 1)) / Math.max(0.25, v.speed);
        document.getElementById('vidExportFilename').value = `${v.fileName}-az90`;
        document.getElementById('vidExportDurVal').textContent = `${estDur.toFixed(1)} сек`;
        vidExportProgressWrap.classList.add('hidden');
        vidExportProgressFill.style.width = '0%';
        confirmVidExportBtn.disabled = false;
        vidExportModal.classList.remove('hidden');
        return;
      }

      fullExportCanvas = document.createElement('canvas');
      engine.renderPipelineTo(fullExportCanvas, true);
      document.getElementById('exportFilename').value = `${state.fileName}-az90`;
      exportModal.classList.remove('hidden');
      updateExportPreviewStats();
    });

    exportFormat.addEventListener('change', updateExportPreviewStats);
    exportQuality.addEventListener('input', updateExportPreviewStats);

    const closeExport = () => exportModal.classList.add('hidden');
    document.getElementById('closeExportBtn').addEventListener('click', closeExport);
    document.getElementById('cancelExportBtn').addEventListener('click', closeExport);

    document.getElementById('confirmExportBtn').addEventListener('click', () => {
      if (!fullExportCanvas) return;
      const mime = exportFormat.value;
      const ext = mime === 'image/png' ? 'png' : (mime === 'image/webp' ? 'webp' : 'jpg');
      const q = parseInt(exportQuality.value, 10) / 100;
      const name = (document.getElementById('exportFilename').value || 'az90-edited').trim();

      fullExportCanvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${name}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        closeExport();
      }, mime, q);
    });

    const closeVidExport = () => {
      if (videoEngine.exporting) videoEngine.cancelExport();
      vidExportModal.classList.add('hidden');
    };
    document.getElementById('closeVidExportBtn').addEventListener('click', closeVidExport);
    document.getElementById('cancelVidExportBtn').addEventListener('click', closeVidExport);

    confirmVidExportBtn.addEventListener('click', async () => {
      const resVal = document.getElementById('vidExportRes').value;
      const heightLimit = resVal === 'native' ? null : parseInt(resVal, 10);
      const bitrate = parseInt(document.getElementById('vidExportBitrate').value, 10);
      const name = (document.getElementById('vidExportFilename').value || 'az90-video').trim();

      confirmVidExportBtn.disabled = true;
      vidExportProgressWrap.classList.remove('hidden');
      document.getElementById('vidExportStatusText').textContent = 'Идёт рендеринг кадров...';

      try {
        const blob = await videoEngine.exportVideoWebM(heightLimit, bitrate, (pct) => {
          vidExportProgressFill.style.width = `${pct}%`;
          vidExportPct.textContent = `${pct}%`;
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${name}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        vidExportModal.classList.add('hidden');
      } catch (err) {
        document.getElementById('vidExportStatusText').textContent = err && err.message ? err.message : 'Ошибка экспорта';
        confirmVidExportBtn.disabled = false;
      }
    });

    window.addEventListener('resize', () => {
      if (state.hasMedia()) applyStageTransform();
    });

    ui.renderInspector();
  });
})(window);
